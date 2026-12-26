"""Бизнес-правила магазина. Не зависят от Flask и базы данных."""
import re

MIN_QUANTITY = 1
MAX_QUANTITY = 10
PROMO_CODE = "SWISS10"
PROMO_PERCENT = 10
PROMO_MIN_SUBTOTAL = 10_000
DELIVERY_PRICE = 2_000
FREE_DELIVERY_FROM = 30_000

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")


class ShopError(Exception):
    """Ошибка, текст которой можно показать покупателю."""

    def __init__(self, message, status=400, fields=None):
        super().__init__(message)
        self.message = message
        self.status = status
        self.fields = fields or {}


def check_quantity(quantity, stock):
    if type(quantity) is not int or quantity < MIN_QUANTITY:
        raise ShopError("Укажите целое количество от 1 до 10.")
    if quantity > MAX_QUANTITY:
        raise ShopError("В одном заказе можно купить до 10 штук одного товара.")
    if stock == 0:
        raise ShopError("Этот товар закончился.", 409)
    if quantity > stock:
        raise ShopError(f"На складе осталось {stock} шт.", 409)


def is_promo(code):
    return isinstance(code, str) and code.strip().upper() == PROMO_CODE


def totals(subtotal, promo=False):
    """Скидка считается от суммы товаров, доставка — от суммы после скидки."""
    discount = 0
    if promo and subtotal >= PROMO_MIN_SUBTOTAL:
        discount = subtotal * PROMO_PERCENT // 100
    goods = subtotal - discount
    delivery = 0 if goods == 0 or goods >= FREE_DELIVERY_FROM else DELIVERY_PRICE
    return {
        "subtotal": subtotal,
        "discount": discount,
        "delivery": delivery,
        "total": goods + delivery,
        "to_free_delivery": max(FREE_DELIVERY_FROM - goods, 0),
    }


def check_customer(data):
    """Возвращает очищенные данные покупателя или ShopError с ошибками по полям."""
    clean = {
        key: data[key].strip() if isinstance(data.get(key), str) else ""
        for key in ("name", "phone", "email", "address")
    }
    clean["phone"] = re.sub(r"[\s()-]", "", clean["phone"])
    errors = {}
    if not 2 <= len(clean["name"]) <= 50:
        errors["name"] = "Введите имя: от 2 до 50 символов."
    if not re.fullmatch(r"\+7[0-9]{10}", clean["phone"]):
        errors["phone"] = "Введите телефон в формате +7 700 123 45 67."
    if len(clean["email"]) > 254 or not EMAIL.fullmatch(clean["email"]):
        errors["email"] = "Введите email в формате name@example.com."
    if not 10 <= len(clean["address"]) <= 200:
        errors["address"] = "Введите адрес: от 10 до 200 символов."
    if errors:
        raise ShopError("Проверьте отмеченные поля.", 400, errors)
    return clean
