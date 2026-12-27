from fastapi import APIRouter, Depends, Request

from backend.core.errors import ShopError
from backend.modules.accounts import require_admin

from . import service


def only_here(request: Request):
    """Кнопка запускает программу, поэтому чужие компьютеры и чужие сайты её нажать не могут."""
    local = request.client.host in ("127.0.0.1", "::1") and request.url.hostname in ("localhost", "127.0.0.1", "::1")
    if not local or request.headers.get("sec-fetch-site", "same-origin") not in ("same-origin", "none"):
        raise ShopError("Автотесты запускаются только на компьютере с проектом.", 403)


router = APIRouter(prefix="/autotests", tags=["Автотесты"], dependencies=[Depends(only_here), Depends(require_admin)])


@router.get("", summary="Идёт ли проверка")
def view():
    return service.state()


@router.post("", status_code=202, summary="Запустить все автотесты")
def start():
    return service.start()
