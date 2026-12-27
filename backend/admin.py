"""Назначает администратора: python -m backend.admin

Пароль вводится здесь же, на экране не виден и хранится в базе только хешем.
"""
from getpass import getpass

from pydantic import TypeAdapter, ValidationError

from backend.core import validation
from backend.core.config import Settings
from backend.core.db import Database
from backend.main import create_app  # noqa: F401  подключает таблицы всех модулей
from backend.modules import accounts


def ask(kind, question, read=input):
    """Спрашивает, пока ответ не пройдёт ту же проверку, что и на сайте."""
    while True:
        try:
            return TypeAdapter(kind).validate_python(read(question))
        except ValidationError as error:
            print(error.errors()[0]["ctx"]["error"])


def ask_password():
    while True:
        password = ask(validation.Password, "Придумайте пароль, при вводе он не виден: ", getpass)
        if getpass("Повторите пароль: ") == password:
            return password
        print("Пароли не совпали, введите ещё раз.")


def main():
    db = Database(Settings().database)
    try:
        db.create_tables()
        email = ask(validation.Email, "Email администратора: ")
        if name := accounts.make_admin(db, email):
            print(f"Готово. {name} теперь администратор, пароль прежний.")
            return
        name = ask(validation.Name, "Имя: ")
        accounts.create_admin(db, name, email, ask_password())
        print("Готово. Аккаунт администратора создан.")
    finally:
        db.close()


if __name__ == "__main__":
    try:
        main()
    except (KeyboardInterrupt, EOFError):
        print("\nОтменено.")
