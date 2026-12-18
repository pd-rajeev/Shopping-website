import asyncio
import logging
import smtplib
import ssl
from datetime import UTC, datetime, timedelta
from email.message import EmailMessage
from urllib.parse import quote

from bson import ObjectId
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError, PyMongoError
from starlette.concurrency import run_in_threadpool

from .auth import digest, rate_limit, require_origin, session_user
from .management import Customer, Owner, get_document

router = APIRouter(prefix="/api/v1", tags=["restock notifications"])
LOGGER = logging.getLogger(__name__)


class Watch(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    email: str | None = Field(default=None, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    sku: str | None = Field(default=None, max_length=64)


@router.post("/products/{slug}/restock", status_code=201)
async def watch_product(slug: str, data: Watch, request: Request):
    require_origin(request)
    db = request.app.state.db
    if db is None:
        raise HTTPException(status_code=503, detail="Restock alerts require the live database.")
    customer = None
    try:
        account = await session_user(request)
        if account["role"] == "customer":
            customer = account
    except HTTPException as error:
        if error.status_code != 401:
            raise
    email = (data.email or (customer or {}).get("email") or "").strip().lower() or None
    if not customer and not email:
        raise HTTPException(status_code=422, detail="Enter an email or sign in to request an alert.")
    now = datetime.now(UTC)
    address = request.client.host if request.client else "unknown"
    await rate_limit(db, f"restock:source:{address}", 100, now)
    if email:
        await rate_limit(db, f"restock:email:{email}", 15, now)
    product = await get_document(
        db.products, {"slug": slug, "active": True, "published_at": {"$lte": now}}, "Product"
    )
    variants = [row for row in product["variants"] if not data.sku or row["sku"] == data.sku]
    if not variants:
        raise HTTPException(status_code=404, detail="Variant not found.")
    if any(row["stock"] > 0 for row in variants):
        raise HTTPException(status_code=409, detail="This item is currently in stock.")
    chosen = variants[0] if data.sku else {}
    customer_id = str(customer["_id"]) if customer else None
    identity = customer_id or email
    key = digest(f"{slug}:{data.sku or ''}:{identity}")
    row = {
        "key": key, "slug": slug, "name": product["name"], "sku": data.sku,
        "size": chosen.get("size"), "color": chosen.get("color"), "email": email,
        "customer_id": customer_id, "created_at": now, "attempts": 0,
        "expires_at": now + timedelta(days=180),
    }
    try:
        changes = {"$setOnInsert": row}
        if email:
            changes = {"$setOnInsert": {k: v for k, v in row.items() if k != "email"}, "$set": {"email": email}}
        await db.restock_watches.update_one({"key": key, "ready_at": {"$exists": False}}, changes, upsert=True)
    except DuplicateKeyError:
        await db.restock_watches.update_one(
            {"key": key, "ready_at": {"$exists": True}},
            {"$set": row, "$unset": {"ready_at": "", "sent_at": "", "next_attempt_at": "", "lease_until": ""}},
        )
    config = request.app.state.settings
    return {"in_app": customer is not None, "email_delivery": bool(email and config.smtp_host and config.smtp_from)}


def watch_summary(row):
    return {
        "id": str(row["_id"]), "slug": row["slug"], "name": row["name"], "sku": row.get("sku"),
        "size": row.get("size"), "color": row.get("color"), "ready": "ready_at" in row,
    }


@router.get("/account/restock")
async def customer_alerts(request: Request, customer: Customer):
    rows = request.app.state.db.restock_watches.find({"customer_id": str(customer["_id"])}).sort("created_at", -1).limit(100)
    return [watch_summary(row) async for row in rows]


@router.delete("/account/restock/{watch_id}", status_code=204)
async def remove_alert(watch_id: str, request: Request, customer: Customer):
    if not ObjectId.is_valid(watch_id):
        raise HTTPException(status_code=404, detail="Alert not found.")
    removed = await request.app.state.db.restock_watches.delete_one(
        {"_id": ObjectId(watch_id), "customer_id": str(customer["_id"])}
    )
    if not removed.deleted_count:
        raise HTTPException(status_code=404, detail="Alert not found.")


@router.get("/owner/restock")
async def owner_alerts(request: Request, owner: Owner, page: int = Query(default=1, ge=1, le=1000)):
    collection = request.app.state.db.restock_watches
    rows = collection.find().sort("created_at", -1).skip((page - 1) * 20).limit(20)
    return {
        "items": [
            {**watch_summary(row), "email": row.get("email"), "sent": "sent_at" in row, "created_at": row["created_at"]}
            async for row in rows
        ],
        "total": await collection.count_documents({}), "page": page, "page_size": 20,
    }


async def mark_available(db, product):
    now = datetime.now(UTC)
    if not product.get("active") or product["published_at"] > now:
        return
    available = [row["sku"] for row in product["variants"] if row["stock"] > 0]
    if not available:
        return
    await db.restock_watches.update_many(
        {"slug": product["slug"], "sku": {"$in": [None, *available]}, "ready_at": {"$exists": False}},
        {"$set": {"ready_at": now}},
    )


async def queue_restock(db, product):
    try:
        await mark_available(db, product)
    except PyMongoError:
        LOGGER.warning("Immediate restock check failed. The background worker will retry.")


def send_alert(config, row):
    message = EmailMessage()
    message["From"] = config.smtp_from
    message["To"] = row["email"]
    message["Subject"] = "Back in stock at Soundarya Readymades"
    url = f"{config.site_origin}/products/{quote(row['slug'], safe='')}"
    variant = " · ".join(value for value in (row.get("color"), row.get("size")) if value)
    message.set_content(f"{row['name']}{f' ({variant})' if variant else ''} is back in stock.\n\nView the product: {url}")
    with smtplib.SMTP(config.smtp_host, config.smtp_port, timeout=12) as smtp:
        smtp.starttls(context=ssl.create_default_context())
        if config.smtp_username:
            smtp.login(config.smtp_username, config.smtp_password.get_secret_value())
        smtp.send_message(message)


async def deliver_ready(db, config):
    if not (config.smtp_host and config.smtp_from):
        return
    for _ in range(10):
        now = datetime.now(UTC)
        row = await db.restock_watches.find_one_and_update(
            {
                "ready_at": {"$exists": True}, "sent_at": {"$exists": False}, "email": {"$type": "string"},
                "attempts": {"$lt": 5},
                "$and": [
                    {"$or": [{"lease_until": {"$exists": False}}, {"lease_until": {"$lt": now}}]},
                    {"$or": [{"next_attempt_at": {"$exists": False}}, {"next_attempt_at": {"$lte": now}}]},
                ],
            },
            {"$set": {"lease_until": now + timedelta(minutes=2)}, "$inc": {"attempts": 1}},
            return_document=ReturnDocument.AFTER,
        )
        if row is None:
            return
        try:
            await run_in_threadpool(send_alert, config, row)
        except (OSError, smtplib.SMTPException, ValueError):
            LOGGER.warning("Restock email delivery failed for a queued alert.")
            await db.restock_watches.update_one(
                {"_id": row["_id"], "lease_until": row["lease_until"]},
                {"$set": {"next_attempt_at": now + timedelta(minutes=2 ** row["attempts"])}, "$unset": {"lease_until": ""}},
            )
        else:
            await db.restock_watches.update_one(
                {"_id": row["_id"], "lease_until": row["lease_until"]},
                {"$set": {"sent_at": datetime.now(UTC)}, "$unset": {"lease_until": ""}},
            )


async def restock_worker(db, config):
    after = None
    while True:
        try:
            filters = {"ready_at": {"$exists": False}, **({"_id": {"$gt": after}} if after else {})}
            waiting = [row async for row in db.restock_watches.find(filters, {"slug": 1}).sort("_id", 1).limit(100)]
            after = waiting[-1]["_id"] if len(waiting) == 100 else None
            if waiting:
                products = db.products.find({"slug": {"$in": list({row["slug"] for row in waiting})}})
                async for product in products:
                    await mark_available(db, product)
            await deliver_ready(db, config)
        except Exception:
            LOGGER.exception("Could not process the restock queue.")
        await asyncio.sleep(15)
