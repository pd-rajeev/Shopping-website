import re
from datetime import UTC, datetime
from typing import Literal

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, Field, field_validator, model_validator

router = APIRouter(prefix="/api/v1", tags=["catalog"])
Sort = Literal["newest", "price-asc", "price-desc"]


class Image(BaseModel):
    src: str = Field(max_length=2048)
    alt: str = Field(max_length=250)

    @field_validator("src")
    @classmethod
    def validate_source(cls, value: str) -> str:
        if not re.fullmatch(r"(/[a-zA-Z0-9][a-zA-Z0-9/_.-]*|https://[^\s]+)", value):
            raise ValueError("Image must use an HTTPS URL or a local asset path")
        return value


class Category(BaseModel):
    slug: str
    label: str
    description: str = ""
    parent_slug: str | None = None
    sort_order: int = 0
    image: Image | None = None


class Variant(BaseModel):
    sku: str
    size: str
    color: str
    stock: int = Field(ge=0)
    price_minor: int | None = Field(default=None, ge=0)


class Product(BaseModel):
    slug: str
    name: str
    category_slug: str
    description: str
    fabric: str = ""
    care: str = ""
    featured: bool = False
    price_minor: int = Field(ge=0)
    mrp_minor: int | None = Field(default=None, ge=0)
    option_label: str = Field(default="Size", min_length=1, max_length=30)
    color_label: str = Field(default="Colour", min_length=1, max_length=30)
    images: list[Image] = Field(min_length=1, max_length=16)
    variants: list[Variant] = Field(min_length=1, max_length=100)
    published_at: datetime

    @model_validator(mode="after")
    def validate_variants(self):
        if len({v.sku for v in self.variants}) != len(self.variants):
            raise ValueError("Variant SKUs must be distinct")
        if len({(v.size, v.color) for v in self.variants}) != len(self.variants):
            raise ValueError("Size and colour combinations must be distinct")
        return self


class ProductPage(BaseModel):
    items: list[Product]
    total: int
    page: int
    page_size: int
    demo: bool
    options: list[str] = Field(default_factory=list)


async def get_categories(request: Request) -> list[Category]:
    if request.app.state.settings.demo_catalog:
        from .fixtures import CATEGORIES

        return CATEGORIES
    items = request.app.state.db.categories.find({"active": {"$ne": False}}).sort([("sort_order", 1), ("slug", 1)])
    return [Category.model_validate(item) async for item in items]


def category_tree(categories: list[Category], root: str) -> set[str]:
    result = {root}
    pending = [root]
    children: dict[str, list[str]] = {}
    for category in categories:
        if category.parent_slug:
            children.setdefault(category.parent_slug, []).append(category.slug)
    while pending:
        for slug in children.get(pending.pop(), []):
            if slug not in result:
                result.add(slug)
                pending.append(slug)
    return result


@router.get("/categories", response_model=list[Category])
async def list_categories(request: Request):
    return await get_categories(request)


@router.get("/products", response_model=ProductPage)
async def list_products(
    request: Request,
    q: str = Query(default="", max_length=100),
    category: str = Query(default="", max_length=100),
    size: str = Query(default="", max_length=24),
    available: bool = False,
    featured: bool = False,
    sort: Sort = "newest",
    facets: bool = False,
    page: int = Query(default=1, ge=1, le=1000),
    page_size: int = Query(default=24, ge=1, le=48),
):
    demo = request.app.state.settings.demo_catalog
    categories = category_tree(await get_categories(request), category) if category else set()
    search = q.strip()
    offset = (page - 1) * page_size
    field = "published_at" if sort == "newest" else "price_minor"
    direction = 1 if sort == "price-asc" else -1
    options: set[str] = set()

    if demo:
        from .fixtures import PRODUCTS

        items = []
        for product in PRODUCTS:
            if categories and product.category_slug not in categories:
                continue
            if featured and not product.featured:
                continue
            searchable = [product.name, product.description, product.category_slug]
            searchable.extend(variant.sku for variant in product.variants)
            if search and not any(search.casefold() in value.casefold() for value in searchable):
                continue
            matching_variants = [variant for variant in product.variants if not available or variant.stock > 0]
            if facets:
                options.update(variant.size for variant in matching_variants if variant.size != "Standard")
            if not any(not size or variant.size == size for variant in matching_variants):
                continue
            items.append(product)
        items.sort(key=lambda product: product.slug)
        items.sort(key=lambda product: getattr(product, field), reverse=direction == -1)
        total = len(items)
        items = items[offset : offset + page_size]
    else:
        conditions = {"published_at": {"$lte": datetime.now(UTC)}, "active": True}
        if categories:
            conditions["category_slug"] = {"$in": list(categories)}
        if featured:
            conditions["featured"] = True
        if search:
            conditions["$or"] = [
                {key: {"$regex": re.escape(search), "$options": "i"}}
                for key in ("name", "description", "category_slug", "variants.sku")
            ]
        collection = request.app.state.db.products
        if facets:
            option_match = {"variants.size": {"$ne": "Standard"}}
            if available:
                option_match["variants.stock"] = {"$gt": 0}
            values = await collection.aggregate([
                {"$match": conditions}, {"$unwind": "$variants"}, {"$match": option_match},
                {"$group": {"_id": "$variants.size"}}, {"$sort": {"_id": 1}}, {"$limit": 100},
            ])
            options.update({row["_id"] async for row in values})
        variant_conditions = {}
        if size:
            variant_conditions["size"] = size
        if available:
            variant_conditions["stock"] = {"$gt": 0}
        if variant_conditions:
            conditions["variants"] = {"$elemMatch": variant_conditions}
        cursor = collection.find(conditions).sort([(field, direction), ("slug", 1)])
        items = [Product.model_validate(item) async for item in cursor.skip(offset).limit(page_size)]
        total = await collection.count_documents(conditions)

    standard_sizes = ["XS", "S", "M", "L", "XL", "XXL", "XXXL"]
    ordered_options = [value for value in standard_sizes if value in options]
    ordered_options.extend(sorted(options.difference(standard_sizes), key=str.casefold))
    return ProductPage(items=items, total=total, page=page, page_size=page_size, demo=demo, options=ordered_options)


@router.get("/products/{slug}", response_model=Product)
async def product_detail(slug: str, request: Request):
    if request.app.state.settings.demo_catalog:
        from .fixtures import PRODUCTS

        item = next((product for product in PRODUCTS if product.slug == slug), None)
    else:
        item = await request.app.state.db.products.find_one(
            {"slug": slug, "active": True, "published_at": {"$lte": datetime.now(UTC)}}
        )
    if item is None:
        raise HTTPException(status_code=404, detail="Product not found")
    return item
