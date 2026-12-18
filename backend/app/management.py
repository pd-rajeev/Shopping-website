from datetime import UTC, datetime
from typing import Annotated

from fastapi import Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field
from pymongo import ReturnDocument

from .auth import require_origin, require_owner, session_user


async def owner_access(request: Request, response: Response, user: dict = Depends(require_owner)):
    if request.method not in {"GET", "HEAD"}:
        require_origin(request)
    response.headers["Cache-Control"] = "no-store"
    return user


async def customer_access(request: Request, response: Response, user: dict = Depends(session_user)):
    if user["role"] != "customer":
        raise HTTPException(status_code=403, detail="Customer access required.")
    if request.method not in {"GET", "HEAD"}:
        require_origin(request)
    response.headers["Cache-Control"] = "no-store"
    return user


Owner = Annotated[dict, Depends(owner_access)]
Customer = Annotated[dict, Depends(customer_access)]


class AddressDetails(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    recipient: str = Field(min_length=1, max_length=100)
    phone: str = Field(pattern=r"^(?:\+91)?[6-9][0-9]{9}$")
    building: str = Field(default="", max_length=100)
    line1: str = Field(min_length=1, max_length=160)
    line2: str = Field(default="", max_length=160)
    area: str = Field(default="", max_length=100)
    city: str = Field(min_length=1, max_length=80)
    district: str = Field(default="", max_length=80)
    state: str = Field(min_length=1, max_length=80)
    postal_code: str = Field(pattern=r"^[1-9][0-9]{5}$")


def public_document(document: dict):
    return {key: value for key, value in document.items() if key != "_id"}


def revision_match(revision: int, field: str = "revision"):
    if revision:
        return {field: revision}
    return {"$or": [{field: 0}, {field: {"$exists": False}}]}


async def get_document(collection, query: dict, label: str):
    document = await collection.find_one(query)
    if document is None:
        raise HTTPException(status_code=404, detail=f"{label} not found.")
    return document


async def update_document(collection, document, revision, fields, pushes=None, revision_field="revision"):
    changes = {"$set": fields, "$inc": {revision_field: 1}}
    if pushes:
        changes["$push"] = pushes
    result = await collection.find_one_and_update(
        {"_id": document["_id"], **revision_match(revision, revision_field)},
        changes,
        return_document=ReturnDocument.AFTER,
    )
    if result is None:
        raise HTTPException(status_code=409, detail="This record changed. Reopen it and try again.")
    return result


def event(user, **details):
    return {"at": datetime.now(UTC), "actor": user["name"], "actor_id": str(user["_id"]), **details}
