"""База SQLite и границы транзакций.

`read()` видит неизменный снимок данных. `write()` начинается с BEGIN IMMEDIATE: пишущая
транзакция всегда одна, поэтому между проверкой и изменением никто не вклинится.
"""
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Annotated

from fastapi import Depends, Request
from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, Session


class Base(DeclarativeBase):
    pass


class Database:
    def __init__(self, path):
        path.parent.mkdir(parents=True, exist_ok=True)
        self._engine = create_engine(f"sqlite:///{path}", connect_args={"timeout": 15}, pool_size=50)
        self._writer = self._engine.execution_options(write=True)

        @event.listens_for(self._engine, "connect")
        def connect(raw, _):
            raw.isolation_level = None  # BEGIN отправляем сами, ниже
            raw.execute("PRAGMA journal_mode = WAL")
            raw.execute("PRAGMA foreign_keys = ON")

        @event.listens_for(self._engine, "begin")
        def begin(connection):
            write = connection.get_execution_options().get("write")
            connection.exec_driver_sql("BEGIN IMMEDIATE" if write else "BEGIN")

    def create_tables(self):
        Base.metadata.create_all(self._writer)

    @contextmanager
    def read(self):
        with Session(self._engine) as tx:
            yield tx

    @contextmanager
    def write(self):
        """Всё внутри либо сохранится целиком, либо при ошибке не сохранится совсем."""
        with Session(self._writer) as tx, tx.begin():
            yield tx

    def close(self):
        self._engine.dispose()


def now():
    return datetime.now(timezone.utc).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _database(request: Request) -> Database:
    return request.app.state.db


Db = Annotated[Database, Depends(_database)]
