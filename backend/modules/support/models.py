from sqlalchemy.orm import Mapped, mapped_column

from backend.core.db import Base


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[int] = mapped_column(primary_key=True)
    owner: Mapped[str]
    topic: Mapped[str]
    name: Mapped[str]
    email: Mapped[str]
    text: Mapped[str]
    date: Mapped[str]
