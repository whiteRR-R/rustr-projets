from fastapi import APIRouter

from backend.core.db import Db
from backend.core.validation import Address, Comment, Email, Form, Name, Phone, Short
from backend.modules.accounts import Who

from . import service

router = APIRouter(prefix="/orders", tags=["Заказы"])


class Customer(Form):
    name: Name
    phone: Phone
    email: Email
    address: Address
    when: Short
    comment: Comment = ""


@router.post("", status_code=201, summary="Оформить заказ из корзины")
def create(form: Customer, who: Who, db: Db):
    with db.write() as tx:
        return service.create(tx, who, form.model_dump())


@router.get("", summary="Мои заказы")
def view(who: Who, db: Db):
    with db.read() as tx:
        return service.view(tx, who)


@router.get("/{order_id}", summary="Один заказ")
def one(order_id: int, who: Who, db: Db):
    with db.read() as tx:
        return service.get(tx, who, order_id)
