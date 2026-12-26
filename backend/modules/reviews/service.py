from sqlalchemy import select

from backend.core.db import now
from backend.core.errors import ShopError
from backend.modules import catalog

from .models import Review


def view(tx, product_id, user_id):
    catalog.get(tx, product_id)
    rows = tx.scalars(select(Review).where(Review.product_id == product_id).order_by(Review.id.desc()))
    return [{"name": row.name, "rating": row.rating, "text": row.text, "date": row.date,
             "mine": row.user_id == user_id} for row in rows]


def add(tx, product_id, user, rating, text):
    catalog.get(tx, product_id)
    if tx.scalar(select(Review.id).where(Review.product_id == product_id, Review.user_id == user["id"])):
        raise ShopError("Вы уже написали отзыв об этом товаре.", 409)
    tx.add(Review(product_id=product_id, user_id=user["id"], name=user["name"], rating=rating, text=text, date=now()))
    tx.flush()
    return view(tx, product_id, user["id"])
