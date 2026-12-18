from typing import Literal
from uuid import uuid4

from fastapi import APIRouter, HTTPException, Query, Request
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool

from .auth import password_hasher, verify_password
from .management import AddressDetails, Customer, get_document, update_document
from .owner_orders import COMPLETED

router = APIRouter(prefix="/api/v1/account", tags=["customer account"])


class ProfilePatch(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    name: str = Field(min_length=1, max_length=100)
    email: str | None = Field(default=None, max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")


class AddressWrite(AddressDetails):
    label: Literal["Home", "Work", "Other"] = "Home"
    revision: int = Field(ge=0)
    make_default: bool = False


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=256)
    new_password: str = Field(min_length=15, max_length=256)


def profile(user):
    return {"name": user["name"], "email": user.get("email"), "login": user["login"]}


def address_book(user):
    return {
        "items": user.get("addresses", []), "default_id": user.get("default_address_id"),
        "revision": user.get("address_revision", 0),
    }


def customer_order(order):
    fields = (
        "number", "created_at", "fulfilment_status", "payment_status", "return_status",
        "items", "subtotal_minor", "discount_minor", "shipping_minor", "tax_minor",
        "total_minor", "refunded_minor", "tracking", "delivery_address",
        "source", "charges_confirmed", "address_type", "delivery_instructions",
        "quoted_delivery_fee_minor",
    )
    history = [
        {key: item[key] for key in ("at", "kind", "status", "note")}
        for item in order.get("history", [])
    ]
    return {key: order.get(key) for key in fields} | {"history": history}


@router.get("/profile")
async def read_profile(customer: Customer):
    return profile(customer)


@router.patch("/profile")
async def edit_profile(data: ProfilePatch, request: Request, customer: Customer):
    fields = data.model_dump()
    await request.app.state.db.users.update_one({"_id": customer["_id"]}, {"$set": fields})
    return profile(customer | fields)


@router.post("/password", status_code=204)
async def change_password(data: PasswordChange, request: Request, customer: Customer):
    if not await run_in_threadpool(verify_password, customer["password_hash"], data.current_password):
        raise HTTPException(status_code=400, detail="The current password is incorrect.")
    if data.current_password == data.new_password:
        raise HTTPException(status_code=422, detail="Choose a different password.")
    encoded = await run_in_threadpool(password_hasher.hash, data.new_password)
    updated = await request.app.state.db.users.update_one(
        {"_id": customer["_id"], "password_hash": customer["password_hash"]},
        {"$set": {"password_hash": encoded}, "$inc": {"password_version": 1}},
    )
    if not updated.modified_count:
        raise HTTPException(status_code=409, detail="Your password changed. Sign in again.")


@router.get("/addresses")
async def read_addresses(customer: Customer):
    return address_book(customer)


async def save_addresses(request, customer, revision, items, default_id):
    updated = await update_document(
        request.app.state.db.users, customer, revision,
        {"addresses": items, "default_address_id": default_id}, revision_field="address_revision",
    )
    return address_book(updated)


@router.post("/addresses", status_code=201)
async def create_address(data: AddressWrite, request: Request, customer: Customer):
    items = customer.get("addresses", [])
    if len(items) >= 12:
        raise HTTPException(status_code=409, detail="Your address book is limited to 12 addresses.")
    address_id = uuid4().hex
    address = data.model_dump(exclude={"revision", "make_default"}) | {"id": address_id}
    default = address_id if data.make_default or not items else customer.get("default_address_id")
    return await save_addresses(request, customer, data.revision, [*items, address], default)


@router.put("/addresses/{address_id}")
async def edit_address(address_id: str, data: AddressWrite, request: Request, customer: Customer):
    items = customer.get("addresses", [])
    if not any(item["id"] == address_id for item in items):
        raise HTTPException(status_code=404, detail="Address not found.")
    address = data.model_dump(exclude={"revision", "make_default"}) | {"id": address_id}
    updated = [address if item["id"] == address_id else item for item in items]
    default = address_id if data.make_default else customer.get("default_address_id")
    return await save_addresses(request, customer, data.revision, updated, default)


@router.delete("/addresses/{address_id}")
async def delete_address(address_id: str, request: Request, customer: Customer, revision: int = Query(ge=0)):
    items = customer.get("addresses", [])
    remaining = [item for item in items if item["id"] != address_id]
    if len(remaining) == len(items):
        raise HTTPException(status_code=404, detail="Address not found.")
    default = customer.get("default_address_id")
    if default == address_id:
        default = remaining[0]["id"] if remaining else None
    return await save_addresses(request, customer, revision, remaining, default)


@router.get("/orders")
async def read_orders(
    request: Request, customer: Customer, view: Literal["current", "past"] = "current",
    page: int = Query(default=1, ge=1, le=1000),
):
    status = "$in" if view == "past" else "$nin"
    filters = {"customer_id": str(customer["_id"]), "fulfilment_status": {status: COMPLETED}}
    orders = request.app.state.db.orders
    rows = orders.find(filters).sort("created_at", -1).skip((page - 1) * 10).limit(10)
    return {
        "items": [customer_order(row) async for row in rows],
        "total": await orders.count_documents(filters), "page": page, "page_size": 10,
    }


@router.get("/orders/{number}")
async def order_details(number: str, request: Request, customer: Customer):
    order = await get_document(
        request.app.state.db.orders, {"number": number, "customer_id": str(customer["_id"])}, "Order"
    )
    return customer_order(order)
