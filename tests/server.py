"""Магазин для тестов: настоящий сервер и собранный сайт на одном адресе, но со своей базой."""
import sys
from dataclasses import replace
from pathlib import Path

ROOT = Path(__file__).parent.parent
sys.path.insert(0, str(ROOT))

import uvicorn
from fastapi import HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from backend.core.config import Settings
from backend.main import create_app


def main(database, site, port, bank_delay):
    site = Path(site)
    app = create_app(Settings(Path(database), float(bank_delay)))
    app.mount("/src", StaticFiles(directory=ROOT / "frontend" / "src"))  # нужны тестам правил

    @app.put("/test/bank", include_in_schema=False)
    def bank(delay: float):
        """Тест может замедлить банк, чтобы успеть вмешаться в оплату."""
        app.state.settings = replace(app.state.settings, bank_delay=delay)

    @app.get("/{path:path}", include_in_schema=False)
    def page(path: str):
        if path.startswith("api/"):
            raise HTTPException(404)
        file = site / path
        return FileResponse(file if file.is_file() else site / "index.html")

    uvicorn.run(app, port=int(port), log_level="warning")


main(*sys.argv[1:])
