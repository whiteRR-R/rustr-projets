import hashlib
import hmac
import secrets
import time

from sqlalchemy import delete, select

from backend.core import events
from backend.core.errors import ShopError

from .models import Admin, Login, User

LOGIN_DAYS = 30


def _view(tx, user):
    return {"id": user.id, "name": user.name, "email": user.email, "phone": user.phone, "address": user.address,
            "admin": tx.get(Admin, user.id) is not None}


def _hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)


def _short(key):
    return hashlib.sha256(key.encode()).hexdigest()


def _enter(tx, user, visitor):
    key = secrets.token_urlsafe(32)
    tx.execute(delete(Login).where(Login.until < time.time()))
    tx.add(Login(key=_short(key), user_id=user.id, until=time.time() + LOGIN_DAYS * 86400))
    events.emit("entered", tx, user_id=user.id, visitor=visitor)
    return key, _view(tx, user)


def _secret(password):
    """Соль и хеш. Расчёт долгий, поэтому делается до транзакции."""
    salt = secrets.token_bytes(16)
    return {"salt": salt, "password": _hash(password, salt)}


def _create(tx, name, email, secret):
    if tx.scalar(select(User.id).where(User.email == email)):
        raise ShopError("Проверьте отмеченные поля.", 409,
                        {"email": "Аккаунт с таким email уже есть. Войдите в него."})
    user = User(name=name, email=email, **secret)
    tx.add(user)
    tx.flush()
    return user


def register(db, visitor, name, email, password):
    secret = _secret(password)
    with db.write() as tx:
        return _enter(tx, _create(tx, name, email, secret), visitor)


def create_admin(db, name, email, password):
    secret = _secret(password)
    with db.write() as tx:
        tx.add(Admin(user_id=_create(tx, name, email, secret).id))


def make_admin(db, email):
    """Даёт роль существующему аккаунту. Возвращает имя или None, если аккаунта нет."""
    with db.write() as tx:
        user = tx.scalar(select(User).where(User.email == email))
        if user:
            tx.merge(Admin(user_id=user.id))
        return user and user.name


def login(db, visitor, email, password):
    with db.read() as tx:
        found = tx.execute(select(User.id, User.salt, User.password).where(User.email == email)).first()
    # Для незнакомого email считаем столько же, чтобы время ответа не выдавало аккаунты
    code = _hash(password, found.salt if found else bytes(16))
    if not found or not hmac.compare_digest(code, found.password):
        raise ShopError("Неверный email или пароль.", 401)
    with db.write() as tx:
        return _enter(tx, tx.get(User, found.id), visitor)


def logout(tx, key):
    tx.execute(delete(Login).where(Login.key == _short(key)))


def by_key(tx, key):
    user = tx.scalar(select(User).join(Login, Login.user_id == User.id)
                     .where(Login.key == _short(key), Login.until > time.time()))
    return user and _view(tx, user)


def save(tx, user_id, fields):
    user = tx.get(User, user_id)
    for key, value in fields.items():
        setattr(user, key, value)
    return _view(tx, user)
