from sqlalchemy import delete, select

from backend.core.errors import ShopError
from backend.modules import catalog

from .models import CartLine, CartPromo
from .rules import PROMO_CODE, PROMO_FROM, totals


def _lines(tx, visitor):
    return tx.scalars(select(CartLine).where(CartLine.visitor == visitor).order_by(CartLine.id)).all()


def view(tx, visitor):
    lines = _lines(tx, visitor)
    goods = catalog.find(tx, {line.product_id for line in lines})
    items = [{"id": line.product_id, "color": line.color, "quantity": line.quantity,
              "name": goods[line.product_id]["name"], "price": goods[line.product_id]["price"],
              "sum": goods[line.product_id]["price"] * line.quantity} for line in lines]
    promo = tx.get(CartPromo, visitor) is not None
    return {"items": items, "count": sum(item["quantity"] for item in items), "promo": promo,
            **totals(sum(item["sum"] for item in items), promo)}


def put(tx, visitor, product_id, color, quantity, plus):
    """Добавляет штуки (plus) или задаёт точное количество."""
    product = catalog.get(tx, product_id)
    if color not in product["colors"]:
        raise ShopError("Такого цвета нет.", 404)
    same = [line for line in _lines(tx, visitor) if line.product_id == product_id]
    line = next((entry for entry in same if entry.color == color), None)
    if not plus and not line:
        raise ShopError("Этого товара нет в корзине.", 404)
    catalog.check_quantity(quantity, product["stock"])
    others = sum(entry.quantity for entry in same if entry is not line)
    wanted = quantity + (line.quantity if plus and line else 0)
    catalog.check_quantity(wanted + others, product["stock"])
    if line:
        line.quantity = wanted
    else:
        tx.add(CartLine(visitor=visitor, product_id=product_id, color=color, quantity=wanted))
    tx.flush()
    return view(tx, visitor)


def remove(tx, visitor, product_id, color):
    tx.execute(delete(CartLine).where(CartLine.visitor == visitor, CartLine.product_id == product_id,
                                      CartLine.color == color))
    return view(tx, visitor)


def apply_promo(tx, visitor, code):
    if code.strip().upper() != PROMO_CODE:
        raise ShopError("Такого промокода нет. Проверьте написание.")
    if view(tx, visitor)["subtotal"] < PROMO_FROM:
        raise ShopError("Промокод действует от 100\u00a0000\u00a0₸.")
    tx.merge(CartPromo(visitor=visitor))
    tx.flush()
    return view(tx, visitor)


def take_all(tx, visitor):
    """Забирает корзину для заказа. Второй такой же запрос увидит её уже пустой."""
    cart = view(tx, visitor)
    if not cart["items"]:
        raise ShopError("Корзина пуста.", 409)
    for table in (CartLine, CartPromo):
        tx.execute(delete(table).where(table.visitor == visitor))
    return cart
