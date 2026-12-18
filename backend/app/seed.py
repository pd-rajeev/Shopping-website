"""Load the fictional catalog into a development MongoDB database."""

import asyncio
from datetime import UTC, datetime

from .config import Settings
from .db import connect, ensure_indexes
from .fixtures import CATEGORIES, PRODUCTS


async def main():
    settings = Settings()
    if settings.production or settings.demo_catalog:
        raise SystemExit("Select a development MongoDB database before seeding.")

    now = datetime.now(UTC)
    categories_added = 0
    products_added = 0
    client = connect(settings)
    try:
        db = client[settings.mongo_database]
        await ensure_indexes(db)
        for category in CATEGORIES:
            row = category.model_dump(exclude={"slug"})
            row.update(active=True, revision=0)
            result = await db.categories.update_one(
                {"slug": category.slug}, {"$setOnInsert": row}, upsert=True
            )
            categories_added += result.upserted_id is not None

        active_categories = await db.categories.distinct(
            "slug",
            {"slug": {"$in": [category.slug for category in CATEGORIES]}, "active": {"$ne": False}},
        )
        for product in PRODUCTS:
            if product.category_slug not in active_categories:
                continue
            row = product.model_dump(exclude={"slug"})
            row.update(
                active=True,
                revision=0,
                created_at=now,
                updated_at=now,
                published_at=min(product.published_at, now),
                stock_history=[],
            )
            result = await db.products.update_one(
                {"slug": product.slug}, {"$setOnInsert": row}, upsert=True
            )
            products_added += result.upserted_id is not None
    finally:
        await client.close()

    print(f"Added {categories_added} categories and {products_added} products to {settings.mongo_database}.")


if __name__ == "__main__":
    asyncio.run(main())
