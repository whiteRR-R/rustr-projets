from typing import Annotated

from fastapi import APIRouter
from pydantic import Field

from backend.core.db import Db
from backend.core.validation import Form
from backend.modules.accounts import Who

from . import service

router = APIRouter(prefix="/cart", tags=["Корзина"])
Quantity = Annotated[int, Field(strict=True)]


class NewLine(Form):
    id: str
    color: str
    quantity: Quantity = 1


class Amount(Form):
    quantity: Quantity


class Promo(Form):
    code: Annotated[str, Field(max_length=20)]


@router.get("", summary="Корзина и суммы")
def view(who: Who, db: Db):
    with db.read() as tx:
        return service.view(tx, who.visitor)


@router.post("/items", summary="Добавить товар")
def add(form: NewLine, who: Who, db: Db):
    with db.write() as tx:
        return service.put(tx, who.visitor, form.id, form.color, form.quantity, plus=True)


@router.put("/items/{product_id}/{color}", summary="Изменить количество")
def change(product_id: str, color: str, form: Amount, who: Who, db: Db):
    with db.write() as tx:
        return service.put(tx, who.visitor, product_id, color, form.quantity, plus=False)


@router.delete("/items/{product_id}/{color}", summary="Убрать товар")
def remove(product_id: str, color: str, who: Who, db: Db):
    with db.write() as tx:
        return service.remove(tx, who.visitor, product_id, color)


@router.post("/promo", summary="Применить промокод")
def promo(form: Promo, who: Who, db: Db):
    with db.write() as tx:
        return service.apply_promo(tx, who.visitor, form.code)
