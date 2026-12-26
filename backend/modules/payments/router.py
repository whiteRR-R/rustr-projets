import re
from datetime import date

from fastapi import APIRouter, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import field_validator

from backend.core.db import Db
from backend.core.errors import ShopError
from backend.core.validation import Form
from backend.modules import orders
from backend.modules.accounts import Who

from . import bank, service

router = APIRouter(tags=["Оплата"])


class Card(Form):
    number: str
    expiry: str
    cvc: str

    @field_validator("number")
    @classmethod
    def known(cls, value):
        digits = re.sub(r"\s", "", value)
        if not re.fullmatch(r"[0-9]{16}", digits):
            raise ValueError("Введите 16 цифр.")
        if digits not in bank.CARDS:
            raise ValueError("Здесь работают только тестовые карты из списка.")
        return digits

    @field_validator("expiry")
    @classmethod
    def alive(cls, value):
        match = re.fullmatch(r"(0[1-9]|1[0-2])/([0-9]{2})", value)
        if not match:
            raise ValueError("Введите срок: ММ/ГГ.")
        today = date.today()
        if (2000 + int(match[2]), int(match[1])) < (today.year, today.month):
            raise ValueError("Срок карты истёк.")
        return value

    @field_validator("cvc")
    @classmethod
    def three(cls, value):
        if not re.fullmatch(r"[0-9]{3}", value):
            raise ValueError("Введите 3 цифры.")
        return value


@router.post("/orders/{order_id}/payments", summary="Оплатить заказ",
             responses={402: {"description": "Банк отказал"}, 409: {"description": "Заказ занят, уже оплачен или товара не хватает"}})
async def pay(order_id: int, card: Card, who: Who, db: Db, request: Request):
    payment = await run_in_threadpool(service.start, db, who, order_id, card.number[-4:])
    try:
        reason = await bank.charge(card.number, request.app.state.settings.bank_delay)
    except BaseException:
        service.finish(db, payment, "Оплата прервалась.")
        raise
    await run_in_threadpool(service.finish, db, payment, reason)
    if reason:
        raise ShopError(reason, 402)
    with db.read() as tx:
        return orders.get(tx, who, order_id)


@router.get("/payments", summary="Все мои попытки оплаты")
def view_all(who: Who, db: Db):
    with db.read() as tx:
        return service.view(tx, who)


@router.get("/orders/{order_id}/payments", summary="Попытки оплаты заказа")
def view(order_id: int, who: Who, db: Db):
    with db.read() as tx:
        return service.view(tx, who, order_id)
