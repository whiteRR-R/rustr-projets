"""Сборка приложения: подключает модули и ничего не решает сам."""
from contextlib import asynccontextmanager

from fastapi import FastAPI

from backend.core.config import Settings
from backend.core.db import Database
from backend.core.errors import add_handlers
from backend.modules import accounts, autotests, cart, catalog, favorites, orders, payments, reviews, support

MODULES = (catalog, accounts, cart, favorites, reviews, orders, payments, support, autotests)


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or Settings()

    @asynccontextmanager
    async def life(app: FastAPI):
        db = app.state.db = Database(settings.database)
        db.create_tables()
        with db.write() as tx:
            catalog.seed(tx)
            payments.recover(tx)
        yield
        db.close()

    app = FastAPI(title="Растр: API магазина", lifespan=life, docs_url="/api/docs", redoc_url=None,
                  openapi_url="/api/openapi.json")
    app.state.settings = settings
    add_handlers(app)
    for module in MODULES:
        app.include_router(module.router, prefix="/api")
    return app


app = create_app()
