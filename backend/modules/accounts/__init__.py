"""Аккаунты: регистрация, вход, профиль и ответ на вопрос «кто это».

При входе сообщает событие `entered`, чтобы другие модули перенесли данные гостя.
"""
from .identity import Identity, Who, require_user
from .router import router

__all__ = ["router", "Identity", "Who", "require_user"]
