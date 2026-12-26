"""Оплата и учебный банк. Здесь стоит защита от гонки."""
from .router import router
from .service import recover

__all__ = ["router", "recover"]
