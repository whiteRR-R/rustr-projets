from collections import Counter

from sqlalchemy import func, select, update

from backend.core import events
from backend.core.db import now
from backend.core.errors import ShopError
from backend.modules import cart, catalog

from .models import Order, OrderItem

CUSTOMER = ("name", "phone", "email", "address", "when", "comment")
SUMS = ("subtotal", "discount", "delivery", "total")


def _items(order):
    return [{"id": item.product_id, "color": item.color, "name": item.name, "price": item.price,
             "quantity": item.quantity, "sum": item.price * item.quantity} for item in order.items]


def _view(order):
    return {"id": order.id, "status": order.status, "date": order.date, "items": _items(order),
            "customer": {key: getattr(order, key) for key in CUSTOMER}, **{key: getattr(order, key) for key in SUMS}}


def _own(who):
    """Гость видит заказы своего браузера, покупатель заказы своего аккаунта."""
    if who.user:
        return Order.user_id == who.user_id
    return (Order.visitor == who.visitor) & Order.user_id.is_(None)


def view(tx, who):
    return [_view(order) for order in tx.scalars(select(Order).where(_own(who)).order_by(Order.id.desc()))]


def get(tx, who, order_id):
    """Чужой заказ неотличим от несуществующего."""
    order = tx.scalar(select(Order).where(Order.id == order_id, _own(who)))
    if not order:
        raise ShopError("Такого заказа нет.", 404)
    return _view(order)


def create(tx, who, customer):
    """Превращает корзину в заказ. Товар закрепится только при оплате."""
    now_in = cart.take_all(tx, who.visitor)
    goods = catalog.find(tx, {item["id"] for item in now_in["items"]})
    wanted = Counter()
    for item in now_in["items"]:
        wanted[item["id"]] += item["quantity"]
    for product_id, quantity in wanted.items():
        try:
            catalog.check_quantity(quantity, goods[product_id]["stock"])
        except ShopError as error:
            raise ShopError(f"{goods[product_id]['name']}: {error.message}", error.status) from error
    order = Order(id=(tx.scalar(select(func.max(Order.id))) or 1000) + 1, visitor=who.visitor, user_id=who.user_id,
                  date=now(), **customer, **{key: now_in[key] for key in SUMS},
                  items=[OrderItem(product_id=item["id"], **{key: item[key] for key in ("color", "name", "price", "quantity")})
                         for item in now_in["items"]])
    tx.add(order)
    tx.flush()
    return _view(order)


def lines(tx, order_id):
    return _items(tx.get(Order, order_id))


def move(tx, order_id, before, after):
    """Меняет состояние, только если оно ещё `before`. False: заказ успел измениться."""
    done = tx.execute(update(Order).where(Order.id == order_id, Order.status == before).values(status=after))
    return done.rowcount == 1


@events.on("entered")
def adopt(tx, user_id, visitor):
    """Заказы, сделанные до входа, переходят в аккаунт."""
    tx.execute(update(Order).where(Order.visitor == visitor, Order.user_id.is_(None)).values(user_id=user_id))
