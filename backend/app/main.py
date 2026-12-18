import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, HTTPException, Request
from pymongo.errors import PyMongoError

from . import auth, catalog, checkout, customer_account, delivery, media, owner_analytics, owner_catalog, owner_orders, restock
from .config import Settings
from .db import connect, ensure_indexes


def create_app(settings: Settings | None = None) -> FastAPI:
    @asynccontextmanager
    async def lifespan(api: FastAPI):
        config = settings or Settings()
        api.state.settings = config
        api.state.db = None
        if config.demo_catalog:
            yield
            return

        client = connect(config)
        try:
            await client.admin.command("ping")
            api.state.db = client[config.mongo_database]
            await ensure_indexes(api.state.db)
            notifications = asyncio.create_task(restock.restock_worker(api.state.db, config))
            try:
                yield
            finally:
                notifications.cancel()
                with suppress(asyncio.CancelledError):
                    await notifications
        finally:
            await client.close()

    api = FastAPI(title="Soundarya Readymades API", version="0.1.0", lifespan=lifespan)
    api.include_router(catalog.router)
    api.include_router(checkout.router)
    api.include_router(delivery.router)
    api.include_router(auth.router)
    api.include_router(customer_account.router)
    api.include_router(media.router)
    api.include_router(owner_catalog.router)
    api.include_router(owner_orders.router)
    api.include_router(owner_analytics.router)
    api.include_router(restock.router)

    @api.get("/healthz")
    async def health(request: Request):
        if request.app.state.db is not None:
            try:
                await request.app.state.db.command("ping")
            except PyMongoError as error:
                raise HTTPException(status_code=503, detail="Database unavailable.") from error
        return {"status": "ok", "demo": request.app.state.settings.demo_catalog}

    return api


app = create_app()
