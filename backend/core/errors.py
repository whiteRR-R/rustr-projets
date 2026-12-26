"""Ошибки. Клиент всегда получает {"message": текст, "fields": {поле: текст}}."""
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException


class ShopError(Exception):
    def __init__(self, message, status=400, fields=None):
        super().__init__(message)
        self.message, self.status, self.fields = message, status, fields or {}


def _answer(status, message, fields=None, headers=None):
    return JSONResponse({"message": message, "fields": fields or {}}, status, headers=headers)


def add_handlers(app: FastAPI):
    @app.exception_handler(ShopError)
    async def shop_error(_: Request, error: ShopError):
        return _answer(error.status, error.message, error.fields)

    @app.exception_handler(RequestValidationError)
    async def wrong_input(_: Request, error: RequestValidationError):
        fields = {}
        for item in error.errors():
            place = item["loc"][1:]
            if place and isinstance(place[0], str) and item["type"] != "json_invalid":
                own = item["type"] == "value_error"  # наш текст из validation.py
                fields.setdefault(place[0], str(item["ctx"]["error"]) if own else "Заполните это поле правильно.")
        return _answer(422, "Проверьте отмеченные поля." if fields else "Сервер не понял запрос.", fields)

    @app.exception_handler(HTTPException)
    async def http_error(_: Request, error: HTTPException):
        words = {404: "Такого адреса нет.", 405: "Так к этому адресу обратиться нельзя."}
        return _answer(error.status_code, words.get(error.status_code, str(error.detail)), headers=error.headers)
