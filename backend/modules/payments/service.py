"""Оплата в три шага: занять заказ и товар, спросить банк, записать ответ.

Банк отвечает долго, поэтому транзакция на время ожидания закрыта. Чтобы за это время
заказ не оплатили второй раз, он заранее переведён в состояние `processing`.
"""
from sqlalchemy import select

from backend.core.db import now
from backend.core.errors import ShopError
from backend.modules import catalog, orders

from .models import Payment


def start(db, who, order_id, last4):
    with db.write() as tx:
        order = orders.get(tx, who, order_id)
        if order["status"] == "paid":
            raise ShopError("Этот заказ уже оплачен.", 409)
        if not orders.move(tx, order_id, "new", "processing"):
            raise ShopError("Оплата этого заказа уже идёт.", 409)
        catalog.take(tx, order["items"])
        payment = Payment(order_id=order_id, amount=order["total"], last4=last4, date=now())
        tx.add(payment)
        tx.flush()
        return payment.id


def _finish(tx, payment, reason):
    payment.status = "declined" if reason else "paid"
    payment.reason = reason or ""
    orders.move(tx, payment.order_id, "processing", "new" if reason else "paid")
    if reason:
        catalog.give_back(tx, orders.lines(tx, payment.order_id))


def finish(db, payment_id, reason):
    with db.write() as tx:
        _finish(tx, tx.get(Payment, payment_id), reason)


def recover(tx):
    """Сервер остановили во время оплаты: ответа банка уже не будет, товар возвращаем."""
    for payment in tx.scalars(select(Payment).where(Payment.status == "processing")).all():
        _finish(tx, payment, "Оплата прервалась.")


def view(tx, who, order_id=None):
    """Платежи одного заказа или всех своих. Чужие не показываем."""
    own = [orders.get(tx, who, order_id)] if order_id is not None else orders.view(tx, who)
    words = {"processing": "Банк проверяет карту", "paid": "Оплачено"}
    rows = tx.scalars(select(Payment).where(Payment.order_id.in_([order["id"] for order in own])).order_by(Payment.id))
    return [{"order": row.order_id, "last4": row.last4, "status": row.status, "result": row.reason or words[row.status], "date": row.date}
            for row in rows]
