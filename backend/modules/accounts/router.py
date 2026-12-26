from typing import Literal

from fastapi import APIRouter, Request, Response

from backend.core.db import Db
from backend.core.validation import Address, Email, Form, Name, Password, Phone

from . import service
from .identity import LOGIN, Who, require_user, set_cookie

router = APIRouter(prefix="/account", tags=["Аккаунт"])


class Registration(Form):
    name: Name
    email: Email
    password: Password


class Credentials(Form):
    email: Email
    password: str


class Profile(Form):
    name: Name
    phone: Phone | Literal[""] = ""
    address: Address | Literal[""] = ""


@router.get("", summary="Кто вошёл. null, если это гость")
def me(who: Who):
    return who.user


@router.post("/register", status_code=201, summary="Регистрация")
def register(form: Registration, who: Who, db: Db, request: Request, response: Response):
    key, user = service.register(db, who.visitor, form.name, form.email, form.password)
    set_cookie(request, response, LOGIN, key, service.LOGIN_DAYS)
    return user


@router.post("/login", summary="Вход")
def login(form: Credentials, who: Who, db: Db, request: Request, response: Response):
    key, user = service.login(db, who.visitor, form.email, form.password)
    set_cookie(request, response, LOGIN, key, service.LOGIN_DAYS)
    return user


@router.post("/logout", status_code=204, summary="Выход")
def logout(db: Db, request: Request, response: Response):
    if key := request.cookies.get(LOGIN):
        with db.write() as tx:
            service.logout(tx, key)
    response.delete_cookie(LOGIN)


@router.put("", summary="Данные для доставки")
def save(form: Profile, who: Who, db: Db):
    user = require_user(who)
    with db.write() as tx:
        return service.save(tx, user["id"], form.model_dump())
