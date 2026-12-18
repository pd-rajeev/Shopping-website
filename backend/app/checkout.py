import hashlib
import json
from datetime import UTC, datetime
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from .auth import rate_limit, require_origin, session_user
from .delivery import REGIONS, delivery_estimate, region_code
from .management import AddressDetails
from .owner_orders import OrderItemRef, find_order_request, history_entry, insert_order, new_order, snapshot_order_items

router = APIRouter(prefix="/api/v1/checkout", tags=["checkout"])


class CheckoutItem(OrderItemRef):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    quantity: int = Field(strict=True, ge=1, le=1_000_000)


class Cart(BaseModel):
    model_config = ConfigDict(extra="forbid")
    items: list[CheckoutItem] = Field(min_length=1, max_length=30)

    @model_validator(mode="after")
    def unique_variants(self):
        if len({item.sku for item in self.items}) != len(self.items):
            raise ValueError("Combine matching variants into one bag item.")
        return self


class Contact(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=100)
    email: str = Field(max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    phone: str = Field(pattern=r"^(?:\+91)?[6-9][0-9]{9}$")


class QuoteRequest(Cart):
    state: str | None = Field(default=None, max_length=80)


class NewAddress(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)
    building: str = Field(min_length=1, max_length=100)
    line1: str = Field(min_length=1, max_length=160)
    line2: str = Field(default="", max_length=160)
    area: str = Field(min_length=1, max_length=100)
    city: str = Field(min_length=1, max_length=80)
    district: str = Field(default="", max_length=80)
    state: str = Field(min_length=1, max_length=80)
    postal_code: str = Field(pattern=r"^[1-9][0-9]{5}$")

    @field_validator("state")
    @classmethod
    def validate_state(cls, value):
        code = region_code(value)
        if code is None:
            raise ValueError("Choose an Indian state or union territory.")
        return REGIONS[code]


class Submission(Cart):
    request_id: UUID
    quote_key: str = Field(pattern=r"^[0-9a-f]{64}$")
    contact: Contact
    address: NewAddress | None = None
    saved_address_id: str | None = Field(default=None, pattern=r"^[0-9a-f]{32}$")
    address_type: Literal["Home", "Work", "Other"] = "Home"
    delivery_instructions: str = Field(default="", max_length=500)
    link_to_account: bool = False

    @model_validator(mode="after")
    def one_address(self):
        if (self.address is None) == (self.saved_address_id is None):
            raise ValueError("Enter a delivery address or select one from your account.")
        return self


def checkout_db(request: Request, response: Response):
    require_origin(request)
    response.headers["Cache-Control"] = "no-store"
    db = request.app.state.db
    if db is None:
        raise HTTPException(status_code=503, detail="Checkout requires the connected store database.")
    return db


async def get_quote(db, items, state=None):
    lines = await snapshot_order_items(db, items, storefront=True)
    prices = sorted((line["sku"], line["slug"], line["quantity"], line["unit_minor"]) for line in lines)
    fee = await delivery_estimate(db, state)
    rate = [region_code(state), fee] if fee is not None else None
    key = hashlib.sha256(json.dumps([prices, rate], separators=(",", ":")).encode()).hexdigest()
    subtotal = sum(line["line_minor"] for line in lines)
    return {
        "items": lines,
        "subtotal_minor": subtotal,
        "delivery_fee_minor": fee,
        "estimated_total_minor": subtotal + fee if fee is not None else None,
        "quote_key": key,
    }


@router.post("/quote")
async def quote(data: QuoteRequest, request: Request, response: Response):
    return await get_quote(checkout_db(request, response), data.items, data.state)


async def checkout_customer(request: Request):
    try:
        account = await session_user(request)
    except HTTPException as error:
        if error.status_code != 401:
            raise
        return None
    return account if account["role"] == "customer" else None


def order_receipt(row):
    return {
        "number": row["number"], "subtotal_minor": row["subtotal_minor"],
        "delivery_fee_minor": row.get("quoted_delivery_fee_minor"),
        "estimated_total_minor": row.get("quoted_total_minor"),
        "linked_to_account": row["customer_id"] is not None,
    }


@router.post("/orders", status_code=201)
async def submit_order(data: Submission, request: Request, response: Response):
    db = checkout_db(request, response)
    customer = await checkout_customer(request)
    if (data.link_to_account or data.saved_address_id) and not customer:
        raise HTTPException(status_code=401, detail="Your session ended. Sign in again to use your customer account.")
    customer_id = str(customer["_id"]) if customer else None
    request_id = str(data.request_id)
    fingerprint = hashlib.sha256(f"website:{customer_id}:{data.model_dump_json()}".encode()).hexdigest()
    existing = await find_order_request(db.orders, request_id, fingerprint)
    if existing:
        return order_receipt(existing)

    if data.saved_address_id:
        saved = next((item for item in customer.get("addresses", []) if item["id"] == data.saved_address_id), None)
        if not saved:
            raise HTTPException(status_code=404, detail="This saved address is no longer available.")
        address = AddressDetails.model_validate(saved)
        address_type = saved.get("label", "Home")
    else:
        assert data.address is not None
        address = AddressDetails(recipient=data.contact.name, phone=data.contact.phone, **data.address.model_dump())
        address_type = data.address_type

    now = datetime.now(UTC)
    ip = request.client.host if request.client else "unknown"
    await rate_limit(db, f"checkout:source:{ip}", 90, now)
    await rate_limit(db, f"checkout:email:{data.contact.email.casefold()}", 10, now)
    quoted = await get_quote(db, data.items, address.state)
    if quoted["quote_key"] != data.quote_key:
        raise HTTPException(status_code=409, detail="Prices or delivery fees changed. Review the updated order summary before submitting.")

    fields = {
        "customer_id": customer_id, "buyer_name": data.contact.name,
        "contact_email": data.contact.email, "contact_phone": data.contact.phone,
        "city": address.city, "delivery_address": address.model_dump(), "address_type": address_type,
        "delivery_instructions": data.delivery_instructions.strip(), "reference": "",
        "discount_minor": 0, "shipping_minor": quoted["delivery_fee_minor"] or 0,
        "quoted_delivery_fee_minor": quoted["delivery_fee_minor"], "quoted_total_minor": quoted["estimated_total_minor"],
        "tax_minor": 0, "charges_confirmed": False,
    }
    actor = customer or {"_id": "guest", "name": "Guest shopper"}
    first_event = history_entry(actor, "fulfilment", None, "placed", "Order request received.")
    order = new_order(request_id, fingerprint, "website", quoted["items"], fields, first_event)
    return order_receipt(await insert_order(db.orders, order))
