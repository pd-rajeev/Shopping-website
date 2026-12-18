import re
from datetime import UTC, datetime
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator
from pymongo.errors import DuplicateKeyError

from .catalog import Category, Product, Variant, category_tree
from .management import Owner, event, get_document, public_document, update_document
from .restock import queue_restock

router = APIRouter(prefix="/api/v1/owner", tags=["owner catalog"])
Slug = Annotated[str, Field(pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$", max_length=100)]


class StockVariant(Variant):
    sku: str = Field(min_length=1, max_length=64, pattern=r"^[A-Z0-9][A-Z0-9_.-]*$")
    size: str = Field(default="Standard", min_length=1, max_length=24)
    color: str = Field(default="Standard", min_length=1, max_length=40)
    stock: int = Field(ge=0, le=1_000_000)
    price_minor: int | None = Field(default=None, ge=0, le=100_000_000)
    model_config = ConfigDict(str_strip_whitespace=True)

    @field_validator("sku", mode="before")
    @classmethod
    def uppercase_sku(cls, value):
        return value.strip().upper() if isinstance(value, str) else value


class ProductWrite(Product):
    model_config = ConfigDict(str_strip_whitespace=True)
    slug: Slug
    category_slug: Slug
    name: str = Field(min_length=1, max_length=140)
    description: str = Field(min_length=1, max_length=5000)
    fabric: str = Field(default="", max_length=200)
    care: str = Field(default="", max_length=1000)
    price_minor: int = Field(ge=0, le=100_000_000)
    mrp_minor: int | None = Field(default=None, ge=0, le=100_000_000)
    variants: list[StockVariant] = Field(min_length=1, max_length=100)
    active: bool = True
    revision: int = Field(default=0, ge=0)

    @model_validator(mode="after")
    def validate_listing(self):
        if self.mrp_minor is not None and self.mrp_minor < self.price_minor:
            raise ValueError("MRP must be at least the selling price.")
        if self.published_at.utcoffset() is None:
            raise ValueError("Publication time must include a timezone.")
        variants = {(item.size.casefold(), item.color.casefold()) for item in self.variants}
        if len(variants) != len(self.variants):
            raise ValueError("Each size and colour combination must be unique.")
        return self


class CategoryWrite(Category):
    model_config = ConfigDict(str_strip_whitespace=True)
    slug: Slug
    parent_slug: Slug | None = None
    label: str = Field(min_length=1, max_length=100)
    description: str = Field(default="", max_length=500)
    sort_order: int = Field(default=0, ge=0, le=9999)
    active: bool = True
    revision: int = Field(default=0, ge=0)


class StockChange(BaseModel):
    revision: int = Field(ge=0)
    sku: str = Field(min_length=1, max_length=64)
    delta: int = Field(ge=-1_000_000, le=1_000_000)
    reason: str = Field(min_length=1, max_length=250)
    model_config = ConfigDict(str_strip_whitespace=True)


def listing(row):
    return {
        **Product.model_validate(row).model_dump(),
        "active": row.get("active", False),
        "revision": row.get("revision", 0),
        "stock_history": row.get("stock_history", [])[-30:][::-1],
    }


@router.get("/products")
async def list_owner_products(
    request: Request, owner: Owner, q: str = Query(default="", max_length=100),
    state: Literal["all", "active", "archived", "low", "out"] = "all",
    page: int = Query(default=1, ge=1, le=1000),
):
    conditions = {}
    if q.strip():
        conditions["$or"] = [
            {field: {"$regex": re.escape(q.strip()), "$options": "i"}}
            for field in ("name", "slug", "variants.sku")
        ]
    if state == "archived":
        conditions["active"] = {"$ne": True}
    if state in {"active", "low", "out"}:
        conditions["active"] = True
    if state == "low":
        conditions["variants"] = {"$elemMatch": {"stock": {"$gte": 1, "$lte": 3}}}
    if state == "out":
        conditions["variants"] = {"$elemMatch": {"stock": 0}}
    collection = request.app.state.db.products
    items = collection.find(conditions, {"stock_history": 0}).sort([("name", 1), ("slug", 1)])
    return {
        "items": [listing(row) async for row in items.skip((page - 1) * 20).limit(20)],
        "total": await collection.count_documents(conditions), "page": page, "page_size": 20,
    }


@router.get("/products/{slug}")
async def read_product(slug: Slug, request: Request, owner: Owner):
    return listing(await get_document(request.app.state.db.products, {"slug": slug}, "Product"))


async def check_product_category(db, data: ProductWrite):
    category = await db.categories.find_one({"slug": data.category_slug})
    if category is None or (data.active and category.get("active") is False):
        raise HTTPException(status_code=422, detail="Choose an available category.")


def stock_events(owner, before, after, reason):
    stock = {variant["sku"]: variant["stock"] for variant in before}
    updated = {variant["sku"]: variant["stock"] for variant in after}
    return [
        event(owner, sku=sku, before=stock.get(sku, 0), after=updated.get(sku, 0), reason=reason)
        for sku in sorted(stock.keys() | updated.keys()) if stock.get(sku, 0) != updated.get(sku, 0)
    ]


@router.post("/products", status_code=201)
async def create_product(data: ProductWrite, request: Request, owner: Owner, tasks: BackgroundTasks):
    db = request.app.state.db
    await check_product_category(db, data)
    row = data.model_dump(exclude={"revision"})
    now = datetime.now(UTC)
    row.update(
        revision=0, created_at=now, updated_at=now,
        stock_history=stock_events(owner, [], row["variants"], "Opening stock"),
    )
    try:
        await db.products.insert_one(row)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="A product URL or SKU already exists.") from None
    tasks.add_task(queue_restock, db, row)
    return listing(row)


@router.put("/products/{slug}")
async def edit_product(slug: Slug, data: ProductWrite, request: Request, owner: Owner, tasks: BackgroundTasks):
    if data.slug != slug:
        raise HTTPException(status_code=422, detail="The product URL stays the same after creation.")
    db = request.app.state.db
    original = await get_document(db.products, {"slug": slug}, "Product")
    await check_product_category(db, data)
    fields = data.model_dump(exclude={"revision"})
    fields["updated_at"] = datetime.now(UTC)
    history = stock_events(owner, original["variants"], fields["variants"], "Product edit")
    pushes = {"stock_history": {"$each": history, "$slice": -300}} if history else None
    try:
        row = await update_document(db.products, original, data.revision, fields, pushes)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="A SKU is already used by another product.") from None
    tasks.add_task(queue_restock, db, row)
    return listing(row)


@router.post("/products/{slug}/stock")
async def adjust_stock(slug: Slug, data: StockChange, request: Request, owner: Owner, tasks: BackgroundTasks):
    collection = request.app.state.db.products
    original = await get_document(collection, {"slug": slug}, "Product")
    variant = next((item for item in original["variants"] if item["sku"] == data.sku), None)
    if variant is None:
        raise HTTPException(status_code=404, detail="Variant not found.")
    before = variant["stock"]
    after = before + data.delta
    if not data.delta or not 0 <= after <= 1_000_000:
        raise HTTPException(status_code=422, detail="Enter a change that leaves a valid stock quantity.")
    variant["stock"] = after
    change = event(owner, sku=data.sku, before=before, after=after, reason=data.reason)
    updated = await update_document(
        collection, original, data.revision, {"variants": original["variants"], "updated_at": change["at"]},
        {"stock_history": {"$each": [change], "$slice": -300}},
    )
    if data.delta > 0:
        tasks.add_task(queue_restock, request.app.state.db, updated)
    return listing(updated)


@router.get("/categories")
async def owner_categories(request: Request, owner: Owner):
    rows = request.app.state.db.categories.find().sort([("sort_order", 1), ("label", 1)])
    return [
        {**Category.model_validate(row).model_dump(), "active": row.get("active", True), "revision": row.get("revision", 0)}
        async for row in rows
    ]


async def validate_category(db, data: CategoryWrite):
    if data.parent_slug:
        all_categories = [Category.model_validate(row) async for row in db.categories.find()]
        parent = await db.categories.find_one({"slug": data.parent_slug})
        if not parent or (data.active and parent.get("active") is False):
            raise HTTPException(status_code=422, detail="Choose an available parent category.")
        if data.parent_slug in category_tree(all_categories, data.slug):
            raise HTTPException(status_code=422, detail="A category cannot be its own ancestor.")
    if not data.active:
        if await db.products.find_one({"category_slug": data.slug, "active": True}):
            raise HTTPException(status_code=409, detail="Move or archive this category’s active products first.")
        if await db.categories.find_one({"parent_slug": data.slug, "active": {"$ne": False}}):
            raise HTTPException(status_code=409, detail="Move or archive its active subcategories first.")


@router.post("/categories", status_code=201)
async def create_category(data: CategoryWrite, request: Request, owner: Owner):
    db = request.app.state.db
    await validate_category(db, data)
    row = data.model_dump()
    row["revision"] = 0
    try:
        await db.categories.insert_one(row)
    except DuplicateKeyError:
        raise HTTPException(status_code=409, detail="That category URL already exists.") from None
    return public_document(row)


@router.put("/categories/{slug}")
async def edit_category(slug: Slug, data: CategoryWrite, request: Request, owner: Owner):
    if slug != data.slug:
        raise HTTPException(status_code=422, detail="The category URL stays the same after creation.")
    db = request.app.state.db
    original = await get_document(db.categories, {"slug": slug}, "Category")
    await validate_category(db, data)
    row = await update_document(db.categories, original, data.revision, data.model_dump(exclude={"revision"}))
    return public_document(row)
