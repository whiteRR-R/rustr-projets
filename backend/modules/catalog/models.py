from sqlalchemy import JSON, CheckConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.core.db import Base


class Product(Base):
    __tablename__ = "products"
    __table_args__ = (CheckConstraint("stock >= 0", name="stock_not_negative"),)

    id: Mapped[str] = mapped_column(primary_key=True)
    place: Mapped[int]  # порядок на витрине
    name: Mapped[str]
    category: Mapped[str]
    price: Mapped[int]
    stock: Mapped[int]
    colors: Mapped[list] = mapped_column(JSON)
    note: Mapped[str]
    text: Mapped[str]
    specs: Mapped[dict] = mapped_column(JSON)
