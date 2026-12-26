from sqlalchemy import UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.core.db import Base


class Review(Base):
    __tablename__ = "reviews"
    __table_args__ = (UniqueConstraint("product_id", "user_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    product_id: Mapped[str]
    user_id: Mapped[int]
    name: Mapped[str]
    rating: Mapped[int]
    text: Mapped[str]
    date: Mapped[str]
