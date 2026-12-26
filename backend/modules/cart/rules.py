"""Скидка и доставка. Чистый расчёт без базы, удобно проверять границы."""
PROMO_CODE, PROMO_PERCENT, PROMO_FROM = "COLOR10", 10, 100_000
DELIVERY_PRICE, FREE_FROM = 3_000, 150_000


def totals(subtotal, promo):
    discount = subtotal * PROMO_PERCENT // 100 if promo and subtotal >= PROMO_FROM else 0
    goods = subtotal - discount
    delivery = 0 if goods == 0 or goods >= FREE_FROM else DELIVERY_PRICE
    return {"subtotal": subtotal, "discount": discount, "delivery": delivery,
            "total": goods + delivery, "toFree": max(FREE_FROM - goods, 0)}
