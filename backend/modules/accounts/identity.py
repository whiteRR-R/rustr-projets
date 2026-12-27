"""Кто прислал запрос: гость с номером браузера или вошедший покупатель."""
import secrets
from dataclasses import dataclass
from typing import Annotated

from fastapi import Depends, Request, Response

from backend.core.db import Db
from backend.core.errors import ShopError

from . import service

VISITOR, LOGIN = "rastr_visitor", "rastr_login"


@dataclass(frozen=True)
class Identity:
    visitor: str
    user: dict | None

    @property
    def user_id(self):
        return self.user and self.user["id"]

    @property
    def owner(self):
        """Ключ для личных данных: у аккаунта свои, у гостя свои."""
        return f"user:{self.user_id}" if self.user else f"visitor:{self.visitor}"


def set_cookie(request: Request, response: Response, name, value, days):
    response.set_cookie(name, value, max_age=days * 86400, httponly=True, samesite="lax",
                        secure=request.url.scheme == "https")


def _who(request: Request, response: Response, db: Db) -> Identity:
    visitor = request.cookies.get(VISITOR, "")
    if len(visitor) != 32:
        visitor = secrets.token_hex(16)
        set_cookie(request, response, VISITOR, visitor, 365)
    key, user = request.cookies.get(LOGIN), None
    if key:
        with db.read() as tx:
            user = service.by_key(tx, key)
    return Identity(visitor, user)


Who = Annotated[Identity, Depends(_who)]


def require_user(who: Identity, message="Войдите в аккаунт."):
    if not who.user:
        raise ShopError(message, 401)
    return who.user


def require_admin(who: Who):
    if not require_user(who)["admin"]:
        raise ShopError("Эта страница только для администратора.", 403)
