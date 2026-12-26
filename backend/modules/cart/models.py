from sqlalchemy import UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.core.db import Base


class CartLine(Base):
    __tablename__ = "cart_lines"
    __table_args__ = (UniqueConstraint("visitor", "product_id", "color"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    visitor: Mapped[str]
    product_id: Mapped[str]
    color: Mapped[str]
    quantity: Mapped[int]


class CartPromo(Base):
    __tablename__ = "cart_promos"

    visitor: Mapped[str] = mapped_column(primary_key=True)
