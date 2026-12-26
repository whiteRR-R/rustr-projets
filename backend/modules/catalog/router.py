from typing import Annotated, Literal

from fastapi import APIRouter, Query

from backend.core.db import Db

from . import service

router = APIRouter(prefix="/catalog", tags=["Каталог"])


@router.get("/categories", summary="Разделы")
def categories():
    return [{"id": key, "name": name} for key, name in service.CATEGORIES.items()]


@router.get("/products", summary="Поиск и список товаров")
def products(db: Db, q: Annotated[str, Query(max_length=100)] = "",
             category: Literal["", "sound", "work", "carry", "home"] = "",
             sort: Literal["default", "price_asc", "price_desc"] = "default"):
    with db.read() as tx:
        return service.search(tx, q, category, sort)


@router.get("/products/{product_id}", summary="Один товар")
def product(product_id: str, db: Db):
    with db.read() as tx:
        return service.get(tx, product_id)
