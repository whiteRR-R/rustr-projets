from sqlalchemy import CheckConstraint, Index, text
from sqlalchemy.orm import Mapped, mapped_column

from backend.core.db import Base


class Payment(Base):
    __tablename__ = "payments"
    __table_args__ = (
        CheckConstraint("status IN ('processing', 'paid', 'declined')", name="known_payment_status"),
        # Даже при ошибке в коде база не примет второй живой платёж за тот же заказ
        Index("one_live_payment", "order_id", unique=True, sqlite_where=text("status != 'declined'")),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int]
    amount: Mapped[int]
    last4: Mapped[str]  # полный номер карты не сохраняется нигде
    status: Mapped[str] = mapped_column(default="processing")
    reason: Mapped[str] = mapped_column(default="")
    date: Mapped[str]
