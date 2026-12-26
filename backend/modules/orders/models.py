from sqlalchemy import CheckConstraint, ForeignKey
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.core.db import Base


class Order(Base):
    __tablename__ = "orders"
    __table_args__ = (CheckConstraint("status IN ('new', 'processing', 'paid')", name="known_status"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    visitor: Mapped[str]
    user_id: Mapped[int | None]
    status: Mapped[str] = mapped_column(default="new")
    date: Mapped[str]
    name: Mapped[str]
    phone: Mapped[str]
    email: Mapped[str]
    address: Mapped[str]
    when: Mapped[str]
    comment: Mapped[str]
    subtotal: Mapped[int]
    discount: Mapped[int]
    delivery: Mapped[int]
    total: Mapped[int]
    items: Mapped[list["OrderItem"]] = relationship(order_by="OrderItem.id", lazy="selectin")


class OrderItem(Base):
    """Название и цена копируются: заказ не изменится, если изменится каталог."""
    __tablename__ = "order_items"

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(ForeignKey("orders.id"))
    product_id: Mapped[str]
    color: Mapped[str]
    name: Mapped[str]
    price: Mapped[int]
    quantity: Mapped[int]
