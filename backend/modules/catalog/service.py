import json
from pathlib import Path

from sqlalchemy import func, select, update

from backend.core.errors import ShopError

from .models import Product

MAX_QUANTITY = 10
CATEGORIES = {"sound": "Звук", "work": "Работа", "carry": "С собой", "home": "Дом"}
SORTS = {"default": Product.place, "price_asc": Product.price, "price_desc": Product.price.desc()}
FIELDS = ("id", "name", "category", "price", "stock", "colors", "note", "text", "specs")


def _view(product):
    return {field: getattr(product, field) for field in FIELDS}


def seed(tx):
    """Заполняет пустой каталог."""
    if tx.scalar(select(func.count()).select_from(Product)):
        return
    goods = json.loads(Path(__file__).with_name("products.json").read_text(encoding="utf-8"))
    tx.add_all(Product(place=place, **item) for place, item in enumerate(goods))


def search(tx, query="", category="", sort="default"):
    rows = tx.scalars(select(Product).order_by(SORTS[sort], Product.place))
    needle = query.strip().casefold()  # LOWER() в SQLite не понимает кириллицу
    return [_view(row) for row in rows if needle in row.name.casefold() and category in ("", row.category)]


def get(tx, product_id):
    product = tx.get(Product, product_id)
    if not product:
        raise ShopError("Такого товара нет.", 404)
    return _view(product)


def find(tx, ids):
    return {row.id: _view(row) for row in tx.scalars(select(Product).where(Product.id.in_(ids)))}


def check_quantity(quantity, stock):
    """Лимит и остаток общие для всех цветов товара."""
    if quantity < 1:
        raise ShopError("Укажите целое количество от 1 до 10.")
    if quantity > MAX_QUANTITY:
        raise ShopError("В одном заказе можно купить до 10 штук одного товара.")
    if quantity > stock:
        raise ShopError(f"На складе осталось {stock} шт." if stock else "Этот товар закончился.", 409)


def take(tx, lines):
    """Списывает товар со склада. Проверка и списание идут одной командой UPDATE."""
    for line in lines:
        done = tx.execute(update(Product).where(Product.id == line["id"], Product.stock >= line["quantity"])
                          .values(stock=Product.stock - line["quantity"]))
        if not done.rowcount:
            raise ShopError(f"{line['name']}: товара уже не хватает на складе.", 409)


def give_back(tx, lines):
    for line in lines:
        tx.execute(update(Product).where(Product.id == line["id"]).values(stock=Product.stock + line["quantity"]))
