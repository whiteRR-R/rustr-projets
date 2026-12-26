from sqlalchemy import UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from backend.core.db import Base


class Favorite(Base):
    __tablename__ = "favorites"
    __table_args__ = (UniqueConstraint("owner", "product_id"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    owner: Mapped[str]
    product_id: Mapped[str]
