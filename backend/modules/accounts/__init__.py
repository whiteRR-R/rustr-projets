"""Аккаунты: регистрация, вход, профиль и ответ на вопрос «кто это».

При входе сообщает событие `entered`, чтобы другие модули перенесли данные гостя.
"""
from .identity import Identity, Who, require_admin, require_user
from .router import router
from .service import create_admin, make_admin

__all__ = ["router", "Identity", "Who", "require_user", "require_admin", "make_admin", "create_admin"]
