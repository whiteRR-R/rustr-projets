"""Учебный банк: отвечает с задержкой и принимает только тестовые карты."""
import re
import time
from datetime import date

from .rules import ShopError

# Номера из открытой документации платёжных систем. Денег за ними нет.
TEST_CARDS = {
    "4242424242424242": ("Оплата пройдёт", None),
    "4000000000000002": ("Банк откажет", "Банк отклонил платёж. Попробуйте другую карту."),
    "4000000000009995": ("Не хватит денег", "На карте недостаточно средств."),
}


def _luhn(number):
    digits = [int(digit) for digit in reversed(number)]
    return sum(digits[0::2] + [sum(divmod(digit * 2, 10)) for digit in digits[1::2]]) % 10 == 0


def check_card(data, today=None):
    """Возвращает номер карты или ShopError с ошибками по полям."""
    today = today or date.today()
    values = {key: data[key].strip() if isinstance(data.get(key), str) else ""
              for key in ("number", "expiry", "cvc")}
    number = values["number"].replace(" ", "")
    errors = {}
    if not re.fullmatch(r"[0-9]{16}", number) or not _luhn(number):
        errors["number"] = "Проверьте номер: в нём 16 цифр."
    elif number not in TEST_CARDS:
        errors["number"] = "Здесь работают только тестовые карты из списка."
    expiry = re.fullmatch(r"(0[1-9]|1[0-2])/([0-9]{2})", values["expiry"])
    if not expiry:
        errors["expiry"] = "Введите срок в формате ММ/ГГ."
    elif (2000 + int(expiry[2]), int(expiry[1])) < (today.year, today.month):
        errors["expiry"] = "Срок действия карты истёк."
    if not re.fullmatch(r"[0-9]{3}", values["cvc"]):
        errors["cvc"] = "Введите 3 цифры."
    if errors:
        raise ShopError("Проверьте отмеченные поля.", 400, errors)
    return number


def charge(number, delay):
    """Списывает деньги. Возвращает None или причину отказа."""
    time.sleep(delay)
    return TEST_CARDS[number][1]
