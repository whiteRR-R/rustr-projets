from fastapi import APIRouter
from sqlalchemy import select

from backend.core import validation
from backend.core.db import Db, now
from backend.modules.accounts import Who

from .models import Message

router = APIRouter(prefix="/messages", tags=["Обращения"])


class NewMessage(validation.Form):
    topic: validation.Short
    name: validation.Name
    email: validation.Email
    message: validation.Message


def _view(row):
    return {key: getattr(row, key) for key in ("id", "topic", "name", "email", "text", "date")}


@router.get("", summary="Мои обращения")
def view(who: Who, db: Db):
    with db.read() as tx:
        return [_view(row) for row in tx.scalars(select(Message).where(Message.owner == who.owner).order_by(Message.id.desc()))]


@router.post("", status_code=201, summary="Написать в магазин")
def add(form: NewMessage, who: Who, db: Db):
    with db.write() as tx:
        row = Message(owner=who.owner, topic=form.topic, name=form.name, email=form.email, text=form.message, date=now())
        tx.add(row)
        tx.flush()
        return _view(row)
