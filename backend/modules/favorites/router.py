from fastapi import APIRouter

from backend.core.db import Db
from backend.modules.accounts import Who

from . import service

router = APIRouter(prefix="/favorites", tags=["Избранное"])


@router.get("", summary="Номера избранных товаров")
def view(who: Who, db: Db):
    with db.read() as tx:
        return service.view(tx, who.owner)


@router.put("/{product_id}", summary="Добавить")
def add(product_id: str, who: Who, db: Db):
    with db.write() as tx:
        return service.add(tx, who.owner, product_id)


@router.delete("/{product_id}", summary="Убрать")
def remove(product_id: str, who: Who, db: Db):
    with db.write() as tx:
        return service.remove(tx, who.owner, product_id)
