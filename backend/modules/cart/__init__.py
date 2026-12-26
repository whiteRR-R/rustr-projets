"""Корзина, промокод и расчёт суммы. Корзина привязана к браузеру."""
from .router import router
from .service import take_all

__all__ = ["router", "take_all"]
