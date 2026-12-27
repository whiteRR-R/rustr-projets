from sqlalchemy import ForeignKey
from sqlalchemy.orm import Mapped, mapped_column

from backend.core.db import Base


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(unique=True)
    name: Mapped[str]
    phone: Mapped[str] = mapped_column(default="")
    address: Mapped[str] = mapped_column(default="")
    salt: Mapped[bytes]
    password: Mapped[bytes]  # только хеш


class Admin(Base):
    """Кто может открыть мониторинг. Назначает только команда backend.admin, через сайт роль не получить."""
    __tablename__ = "admins"

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)


class Login(Base):
    """Открытый вход. Сам ключ лежит в cookie, в базе только его хеш."""
    __tablename__ = "logins"

    key: Mapped[str] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    until: Mapped[float]
