"""Запускает pytest отдельным процессом. Ход проверки тесты сами пишут в results.json."""
import json
import subprocess
import sys
import tempfile
import time
from pathlib import Path
from threading import Lock

from backend.core.errors import ShopError

ROOT = Path(__file__).resolve().parents[3]
RESULTS = ROOT / "frontend" / "public" / "monitoring" / "results.json"
LOG = Path(tempfile.gettempdir()) / "rastr-autotests.log"
QUIET = 120  # столько секунд без новых записей значит, что чужую проверку прервали

_lock = Lock()
_process = None


def _started_elsewhere():
    """Проверку могли запустить командой в терминале."""
    try:
        return (time.time() - RESULTS.stat().st_mtime < QUIET
                and json.loads(RESULTS.read_text(encoding="utf-8"))["status"] == "running")
    except (OSError, ValueError, KeyError):
        return False


def state():
    code = _process.poll() if _process else 0
    if code is None:
        return {"running": True, "error": ""}
    # 0: всё прошло, 1: часть тестов упала. Остальные коды: сама проверка не состоялась
    failed = code not in (0, 1)
    return {"running": not failed and _started_elsewhere(),
            "error": f"Проверка не завершилась. Подробности в файле {LOG}" if failed else ""}


def start():
    global _process
    with _lock:
        if state()["running"]:
            raise ShopError("Проверка уже идёт.", 409)
        with open(LOG, "wb") as log:
            _process = subprocess.Popen([sys.executable, "-m", "pytest"], cwd=ROOT, stdin=subprocess.DEVNULL, stdout=log,
                                        stderr=subprocess.STDOUT, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        return state()
