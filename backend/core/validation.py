"""Типы полей. Правила и тексты те же, что во frontend/src/rules.js."""
import re
from typing import Annotated

from pydantic import AfterValidator, BaseModel, ConfigDict, StringConstraints

EMAIL = re.compile(r"[\w.%+-]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}", re.IGNORECASE | re.ASCII)


class Form(BaseModel):
    """Тело запроса. Лишние поля запрещены, чтобы опечатка не прошла молча."""
    model_config = ConfigDict(extra="forbid")


def _rule(check, message):
    def validate(value):
        if not check(value):
            raise ValueError(message)
        return value
    return AfterValidator(validate)


def _length(low, high, message):
    return Annotated[str, StringConstraints(strip_whitespace=True), _rule(lambda v: low <= len(v) <= high, message)]


Name = _length(2, 50, "Введите имя: от 2 до 50 символов.")
Address = _length(10, 200, "Введите адрес: от 10 до 200 символов.")
Comment = _length(0, 200, "Сократите комментарий до 200 символов.")
Review = _length(10, 500, "Напишите отзыв: от 10 до 500 символов.")
Message = _length(10, 500, "Опишите вопрос: от 10 до 500 символов.")
Short = _length(1, 60, "Выберите вариант из списка.")
Password = Annotated[str, _rule(lambda v: 8 <= len(v) <= 100, "Нужно от 8 до 100 символов.")]
Phone = Annotated[str, AfterValidator(lambda v: re.sub(r"[\s()-]", "", v)),
                  _rule(lambda v: re.fullmatch(r"\+7[0-9]{10}", v), "Введите телефон в формате +7 700 123 45 67.")]
Email = Annotated[str, StringConstraints(strip_whitespace=True, to_lower=True),
                  _rule(lambda v: len(v) <= 254 and EMAIL.fullmatch(v), "Введите email в формате name@example.com.")]
