import hashlib
import re
import secrets
from datetime import UTC, datetime, timedelta
from typing import Literal

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, Field
from pymongo import ReturnDocument

router = APIRouter(prefix="/api/v1", tags=["accounts"])
SESSION_COOKIE = "soundarya_session"
SESSION_DURATION = timedelta(hours=1)
LOGIN_WINDOW = timedelta(minutes=15)
password_hasher = PasswordHasher()
DUMMY_HASH = password_hasher.hash(secrets.token_urlsafe(32))


class Credentials(BaseModel):
    login: str = Field(min_length=3, max_length=254)
    password: str = Field(min_length=1, max_length=256)


class User(BaseModel):
    name: str
    role: Literal["owner", "customer"]


def normalize_login(value: str) -> str:
    login = value.strip().casefold()
    mobile = re.sub(r"[\s()-]", "", login)
    if re.fullmatch(r"(?:\+?91)?[6-9][0-9]{9}", mobile):
        return f"+91{mobile[-10:]}"
    return login


def digest(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def database(request: Request):
    if request.app.state.db is None:
        raise HTTPException(status_code=503, detail="Accounts are unavailable in catalog preview.")
    return request.app.state.db


def require_origin(request: Request):
    if request.headers.get("origin") != request.app.state.settings.site_origin:
        raise HTTPException(status_code=403, detail="Request origin is not allowed.")


def verify_password(encoded: str, password: str) -> bool:
    try:
        return password_hasher.verify(encoded, password)
    except (VerificationError, InvalidHashError):
        return False


async def rate_limit(db, subject: str, limit: int, now: datetime):
    window = int(now.timestamp() // LOGIN_WINDOW.total_seconds())
    attempt = await db.login_limits.find_one_and_update(
        {"_id": digest(f"{window}:{subject}")},
        {"$inc": {"attempts": 1}, "$setOnInsert": {"expires_at": now + LOGIN_WINDOW}},
        upsert=True,
        return_document=ReturnDocument.AFTER,
    )
    if attempt["attempts"] > limit:
        raise HTTPException(status_code=429, detail="Too many attempts. Try again in 15 minutes.")


async def session_user(request: Request):
    token = request.cookies.get(SESSION_COOKIE)
    if not token or len(token) > 128:
        raise HTTPException(status_code=401, detail="Sign in required.")
    db = database(request)
    session = await db.sessions.find_one(
        {"token_hash": digest(token), "expires_at": {"$gt": datetime.now(UTC)}}
    )
    if session is not None:
        user = await db.users.find_one({"_id": session["user_id"]})
        if user is not None and user.get("password_version", 0) == session.get("password_version", 0):
            return user
    raise HTTPException(status_code=401, detail="Sign in required.")


async def current_user(user: dict = Depends(session_user)):
    return User.model_validate(user)


async def require_owner(user: dict = Depends(session_user)):
    if user["role"] != "owner":
        raise HTTPException(status_code=403, detail="Owner access required.")
    return user


@router.post("/auth/login", response_model=User, dependencies=[Depends(require_origin)])
async def login(credentials: Credentials, request: Request, response: Response):
    from starlette.concurrency import run_in_threadpool

    db = database(request)
    login_id = normalize_login(credentials.login)
    now = datetime.now(UTC)
    source = request.client.host if request.client else "unknown"
    await rate_limit(db, f"source:{source}", 80, now)
    await rate_limit(db, f"login:{login_id}", 8, now)
    user = await db.users.find_one({"login": login_id})
    encoded = user["password_hash"] if user is not None else DUMMY_HASH
    verified = await run_in_threadpool(verify_password, encoded, credentials.password)
    if user is None or not verified:
        raise HTTPException(status_code=401, detail="Sign-in details are incorrect.")

    token = secrets.token_urlsafe(32)
    await db.sessions.insert_one(
        {
            "token_hash": digest(token), "user_id": user["_id"], "expires_at": now + SESSION_DURATION,
            "password_version": user.get("password_version", 0),
        }
    )
    previous = request.cookies.get(SESSION_COOKIE)
    if previous and len(previous) <= 128:
        await db.sessions.delete_one({"token_hash": digest(previous)})
    response.set_cookie(
        SESSION_COOKIE, token, max_age=int(SESSION_DURATION.total_seconds()),
        httponly=True, secure=request.app.state.settings.secure_cookies, samesite="lax",
    )
    response.headers["Cache-Control"] = "no-store"
    return user


@router.get("/auth/me", response_model=User)
async def me(response: Response, user: User = Depends(current_user)):
    response.headers["Cache-Control"] = "no-store"
    return user


@router.post("/auth/logout", status_code=204, dependencies=[Depends(require_origin)])
async def logout(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)
    if token and len(token) <= 128:
        await database(request).sessions.delete_one({"token_hash": digest(token)})
    response.delete_cookie(
        SESSION_COOKIE, httponly=True,
        secure=request.app.state.settings.secure_cookies, samesite="lax",
    )
    response.headers["Cache-Control"] = "no-store"


@router.get("/owner/overview", dependencies=[Depends(require_owner)])
async def owner_overview(request: Request, response: Response):
    db = database(request)
    response.headers["Cache-Control"] = "no-store"
    return {
        "products": await db.products.count_documents({}),
        "categories": await db.categories.count_documents({}),
        "customers": await db.users.count_documents({"role": "customer"}),
        "low_stock_products": await db.products.count_documents(
            {"variants": {"$elemMatch": {"stock": {"$gt": 0, "$lte": 3}}}}
        ),
        "out_of_stock_products": await db.products.count_documents(
            {"active": True, "variants": {"$not": {"$elemMatch": {"stock": {"$gt": 0}}}}}
        ),
    }
