from sqlalchemy import delete, select

from backend.core import events
from backend.modules import catalog

from .models import Favorite


def view(tx, owner):
    return list(tx.scalars(select(Favorite.product_id).where(Favorite.owner == owner).order_by(Favorite.id)))


def add(tx, owner, product_id):
    catalog.get(tx, product_id)
    if product_id not in view(tx, owner):
        tx.add(Favorite(owner=owner, product_id=product_id))
        tx.flush()
    return view(tx, owner)


def remove(tx, owner, product_id):
    tx.execute(delete(Favorite).where(Favorite.owner == owner, Favorite.product_id == product_id))
    return view(tx, owner)


@events.on("entered")
def move(tx, user_id, visitor):
    guest = f"visitor:{visitor}"
    for product_id in view(tx, guest):
        add(tx, f"user:{user_id}", product_id)
    tx.execute(delete(Favorite).where(Favorite.owner == guest))
