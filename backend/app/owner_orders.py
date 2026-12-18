import hashlib
import re
from datetime import UTC, date, datetime
from secrets import token_hex
from typing import Literal
from uuid import UUID

from bson import ObjectId
from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field, HttpUrl, field_validator
from pymongo.errors import DuplicateKeyError

from .management import AddressDetails, Owner, event, get_document, public_document, update_document

router = APIRouter(prefix="/api/v1/owner", tags=["owner orders"])

FULFILMENT = {
    "placed": ["confirmed", "cancelled"],
    "confirmed": ["packing", "cancelled"],
    "packing": ["ready_to_ship", "cancelled"],
    "ready_to_ship": ["shipped", "cancelled"],
    "shipped": ["out_for_delivery", "delivery_failed"],
    "out_for_delivery": ["delivered", "delivery_failed"],
    "delivery_failed": ["shipped", "out_for_delivery", "cancelled"],
    "delivered": [],
    "cancelled": [],
}
COMPLETED = ["delivered", "cancelled"]
RETURNS = {
    "none": ["requested"],
    "requested": ["approved", "rejected"],
    "approved": ["received", "exchange_processing"],
    "exchange_processing": ["exchanged"],
    "received": ["closed"],
    "rejected": [],
    "closed": [],
    "exchanged": [],
}


class Input(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class OrderItemRef(Input):
    slug: str = Field(min_length=1, max_length=100)
    sku: str = Field(min_length=1, max_length=64)
    quantity: int = Field(ge=1, le=1_000_000)


class OrderItem(OrderItemRef):
    quantity: int = Field(ge=1, le=100)
    unit_minor: int | None = Field(default=None, ge=0, le=100_000_000)


class OrderCreate(Input):
    request_id: UUID
    customer_id: str | None = Field(default=None, pattern=r"^[0-9a-f]{24}$")
    buyer_name: str = Field(min_length=1, max_length=100)
    reference: str = Field(default="", max_length=150)
    city: str = Field(default="", max_length=80)
    delivery_address: AddressDetails | None = None
    items: list[OrderItem] = Field(min_length=1, max_length=30)
    discount_minor: int = Field(default=0, ge=0, le=100_000_000)
    shipping_minor: int = Field(default=0, ge=0, le=100_000_000)
    tax_minor: int = Field(default=0, ge=0, le=100_000_000)


class Change(Input):
    revision: int = Field(ge=0)
    note: str = Field(default="", max_length=500)


class StatusChange(Change):
    status: str = Field(min_length=1, max_length=30)


class PaymentChange(Change):
    action: Literal["paid", "failed", "refund"]
    method: Literal["cash", "upi", "card", "bank_transfer", "other"] | None = None
    amount_minor: int | None = Field(default=None, ge=1, le=100_000_000_000)


class ChargesChange(Change):
    discount_minor: int = Field(ge=0, le=100_000_000)
    shipping_minor: int = Field(ge=0, le=100_000_000)
    tax_minor: int = Field(ge=0, le=100_000_000)


class TrackingChange(Change):
    courier: str = Field(default="", max_length=80)
    tracking_number: str = Field(default="", max_length=100)
    tracking_url: HttpUrl | None = None
    estimated_delivery: date | None = None

    @field_validator("tracking_url")
    @classmethod
    def https_tracking(cls, value):
        if value is not None and value.scheme != "https":
            raise ValueError("Use an HTTPS tracking URL.")
        return value


def order_record(row):
    order = public_document(row)
    order.pop("request_id", None)
    order.pop("request_fingerprint", None)
    order["next_statuses"] = FULFILMENT[row["fulfilment_status"]]
    order["next_return_statuses"] = RETURNS[row["return_status"]] if row["fulfilment_status"] == "delivered" else []
    return order


def history_entry(user, kind, before, after, note):
    return event(user, kind=kind, previous=before, status=after, note=note)


def append_history(entry):
    return {"$each": [entry], "$slice": -250}


@router.get("/orders")
async def list_orders(
    request: Request, owner: Owner, q: str = Query(default="", max_length=100),
    status: str = Query(default="", max_length=30), page: int = Query(default=1, ge=1, le=1000),
):
    filters = {}
    if q.strip():
        filters["$or"] = [
            {field: {"$regex": re.escape(q.strip()), "$options": "i"}}
            for field in ("number", "buyer_name", "contact_email", "contact_phone", "reference", "tracking.tracking_number")
        ]
    if status:
        if status not in FULFILMENT:
            raise HTTPException(status_code=422, detail="Unknown order status.")
        filters["fulfilment_status"] = status
    collection = request.app.state.db.orders
    rows = collection.find(filters, {"history": 0, "refunds": 0}).sort("created_at", -1)
    return {
        "items": [order_record(row) async for row in rows.skip((page - 1) * 20).limit(20)],
        "total": await collection.count_documents(filters), "page": page, "page_size": 20,
    }


@router.post("/orders", status_code=201)
async def create_order(data: OrderCreate, request: Request, owner: Owner):
    db = request.app.state.db
    request_id = str(data.request_id)
    fingerprint = hashlib.sha256(data.model_dump_json().encode()).hexdigest()
    existing = await find_order_request(db.orders, request_id, fingerprint)
    if existing:
        return order_record(existing)
    if data.customer_id:
        await get_document(db.users, {"_id": ObjectId(data.customer_id), "role": "customer"}, "Customer")
    lines = await snapshot_order_items(db, data.items)
    fields = data.model_dump(exclude={"items", "request_id"})
    row = new_order(request_id, fingerprint, "manual", lines, fields, history_entry(owner, "fulfilment", None, "placed", ""))
    return order_record(await insert_order(db.orders, row))


async def find_order_request(orders, request_id, fingerprint):
    existing = await orders.find_one({"request_id": request_id})
    if existing and existing.get("request_fingerprint") != fingerprint:
        raise HTTPException(status_code=409, detail="That order request was already used.")
    return existing


async def snapshot_order_items(db, items, *, storefront=False):
    product_query = {"slug": {"$in": [item.slug for item in items]}}
    if storefront:
        product_query.update(active=True, published_at={"$lte": datetime.now(UTC)})
    products = {
        row["slug"]: row async for row in db.products.find(product_query)
    }
    categories = {
        row["slug"]: row["label"] async for row in db.categories.find(
            {"slug": {"$in": [row["category_slug"] for row in products.values()]}}
        )
    }
    lines = []
    for item in items:
        product = products.get(item.slug)
        variant = next((row for row in product["variants"] if row["sku"] == item.sku), None) if product else None
        if not product or not variant:
            raise HTTPException(status_code=409 if storefront else 422, detail=f"Variant {item.sku} is no longer available.")
        if storefront and item.quantity > variant["stock"]:
            raise HTTPException(status_code=409, detail=f"Only {variant['stock']} available for {product['name']} ({item.sku}). Update your bag.")
        price = None if storefront else item.unit_minor
        if price is None:
            price = variant.get("price_minor")
        if price is None:
            price = product["price_minor"]
        lines.append({
            "slug": item.slug, "sku": item.sku, "name": product["name"], "size": variant["size"],
            "color": variant["color"], "category": categories.get(product["category_slug"], product["category_slug"]),
            "option_label": product.get("option_label", "Size"), "color_label": product.get("color_label", "Colour"),
            "quantity": item.quantity, "unit_minor": price, "line_minor": price * item.quantity,
        })
    return lines


def order_totals(subtotal, charges):
    if charges["discount_minor"] > subtotal:
        raise HTTPException(status_code=422, detail="The discount exceeds the product subtotal.")
    return {
        "subtotal_minor": subtotal,
        "total_minor": subtotal - charges["discount_minor"] + charges["tax_minor"] + charges["shipping_minor"],
    }


def new_order(request_id, fingerprint, source, lines, fields, first_event):
    totals = order_totals(sum(line["line_minor"] for line in lines), fields)
    created = first_event["at"]
    return {
        **fields, **totals,
        "request_id": request_id, "request_fingerprint": fingerprint,
        "number": f"SR-{token_hex(5).upper()}", "source": source, "items": lines,
        "fulfilment_status": "placed", "payment_status": "pending", "return_status": "none",
        "paid_at": None, "payment_method": None, "refunded_minor": 0, "refunds": [],
        "tracking": {"courier": "", "tracking_number": "", "tracking_url": None, "estimated_delivery": None},
        "history": [first_event],
        "revision": 0, "created_at": created, "updated_at": created,
    }


async def insert_order(orders, row):
    try:
        await orders.insert_one(row)
    except DuplicateKeyError:
        saved = await find_order_request(orders, row["request_id"], row["request_fingerprint"])
        if saved:
            return saved
        raise HTTPException(status_code=409, detail="Try saving the order again.") from None
    return row


@router.get("/orders/{number}")
async def read_order(number: str, request: Request, owner: Owner):
    return order_record(await get_document(request.app.state.db.orders, {"number": number}, "Order"))


async def update_order(collection, order, data, fields, change, pushes=None):
    return order_record(await update_document(
        collection, order, data.revision, {**fields, "updated_at": change["at"]},
        {"history": append_history(change), **(pushes or {})},
    ))


@router.patch("/orders/{number}/charges")
async def update_charges(number: str, data: ChargesChange, request: Request, owner: Owner):
    orders = request.app.state.db.orders
    original = await get_document(orders, {"number": number}, "Order")
    if original["payment_status"] not in {"pending", "failed"} or original["fulfilment_status"] == "cancelled":
        raise HTTPException(status_code=409, detail="Charges can only be updated before payment on an active order.")
    charges = data.model_dump(exclude={"revision", "note"})
    totals = order_totals(original["subtotal_minor"], charges)
    change = history_entry(owner, "charges", None, "charges_confirmed", data.note)
    return await update_order(orders, original, data, {**charges, **totals, "charges_confirmed": True}, change)


@router.patch("/orders/{number}/status")
async def update_status(number: str, data: StatusChange, request: Request, owner: Owner):
    orders = request.app.state.db.orders
    original = await get_document(orders, {"number": number}, "Order")
    current = original["fulfilment_status"]
    if data.status not in FULFILMENT[current]:
        raise HTTPException(status_code=409, detail="That fulfilment transition is unavailable.")
    if data.status in {"cancelled", "delivery_failed"} and not data.note:
        raise HTTPException(status_code=422, detail="Enter a reason for this status change.")
    change = history_entry(owner, "fulfilment", current, data.status, data.note)
    return await update_order(orders, original, data, {"fulfilment_status": data.status}, change)


@router.patch("/orders/{number}/returns")
async def update_return(number: str, data: StatusChange, request: Request, owner: Owner):
    orders = request.app.state.db.orders
    original = await get_document(orders, {"number": number}, "Order")
    current = original["return_status"]
    if original["fulfilment_status"] != "delivered" or data.status not in RETURNS[current]:
        raise HTTPException(status_code=409, detail="That return transition is unavailable.")
    if data.status in {"requested", "rejected"} and not data.note:
        raise HTTPException(status_code=422, detail="Enter the reason for this return update.")
    change = history_entry(owner, "return", current, data.status, data.note)
    return await update_order(orders, original, data, {"return_status": data.status}, change)


@router.patch("/orders/{number}/tracking")
async def update_tracking(number: str, data: TrackingChange, request: Request, owner: Owner):
    orders = request.app.state.db.orders
    original = await get_document(orders, {"number": number}, "Order")
    tracking = data.model_dump(mode="json", exclude={"revision", "note"})
    change = history_entry(owner, "tracking", None, "updated", data.note)
    return await update_order(orders, original, data, {"tracking": tracking}, change)


@router.patch("/orders/{number}/payment")
async def record_payment(number: str, data: PaymentChange, request: Request, owner: Owner):
    orders = request.app.state.db.orders
    original = await get_document(orders, {"number": number}, "Order")
    before = original["payment_status"]
    fields = {}
    pushes = None
    status = data.action
    if data.action == "refund":
        new_total = original["refunded_minor"] + (data.amount_minor or 0)
        if before not in {"paid", "partially_refunded"} or not data.amount_minor or new_total > original["total_minor"]:
            raise HTTPException(status_code=422, detail="Enter a refund within the remaining paid amount.")
        if not data.note:
            raise HTTPException(status_code=422, detail="Enter a reason for this refund record.")
        if len(original.get("refunds", [])) >= 250:
            raise HTTPException(status_code=409, detail="This order has reached its refund record limit.")
        status = "refunded" if new_total == original["total_minor"] else "partially_refunded"
        fields["refunded_minor"] = new_total
        pushes = {"refunds": {"at": datetime.now(UTC), "amount_minor": data.amount_minor}}
    elif before not in {"pending", "failed"} or before == data.action:
        raise HTTPException(status_code=409, detail="That payment transition is unavailable.")
    elif data.action == "paid":
        if not data.method:
            raise HTTPException(status_code=422, detail="Choose the payment method received.")
        if original["fulfilment_status"] == "cancelled":
            raise HTTPException(status_code=409, detail="A cancelled order cannot be marked paid.")
        fields.update(paid_at=datetime.now(UTC), payment_method=data.method, charges_confirmed=True)
    change = history_entry(owner, "payment", before, status, data.note)
    return await update_order(orders, original, data, {**fields, "payment_status": status}, change, pushes)
