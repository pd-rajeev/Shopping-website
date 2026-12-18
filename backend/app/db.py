from pymongo import ASCENDING, DESCENDING, AsyncMongoClient

from .config import Settings


def connect(settings: Settings):
    return AsyncMongoClient(settings.mongo_uri, serverSelectionTimeoutMS=5000, tz_aware=True)


async def ensure_indexes(db):
    await db.categories.create_index("slug", unique=True)
    await db.categories.create_index([("parent_slug", ASCENDING), ("sort_order", ASCENDING)])
    await db.products.create_index("slug", unique=True)
    await db.products.create_index("variants.sku", unique=True)
    await db.products.create_index(
        [("category_slug", ASCENDING), ("active", ASCENDING), ("published_at", DESCENDING)]
    )
    await db.users.create_index("login", unique=True)
    await db.sessions.create_index("token_hash", unique=True)
    await db.sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.login_limits.create_index("expires_at", expireAfterSeconds=0)
    await db.orders.create_index("number", unique=True)
    await db.orders.create_index("request_id", unique=True, sparse=True)
    await db.orders.create_index("created_at")
    await db.orders.create_index([("customer_id", ASCENDING), ("created_at", DESCENDING)])
    await db.orders.create_index("paid_at")
    await db.orders.create_index("refunds.at")
    await db.restock_watches.create_index("key", unique=True)
    await db.restock_watches.create_index([("slug", ASCENDING), ("ready_at", ASCENDING)])
    await db.restock_watches.create_index([("customer_id", ASCENDING), ("created_at", DESCENDING)])
    await db.restock_watches.create_index("expires_at", expireAfterSeconds=0)
