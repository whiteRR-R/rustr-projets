"""Настройки из переменных окружения."""
import os
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]


@dataclass(frozen=True)
class Settings:
    database: Path = field(default_factory=lambda: Path(
        os.environ.get("RASTR_DB") or ROOT / "instance" / "rastr.db"))
    # Сколько секунд думает банк. Это окно, в которое попадает гонка.
    bank_delay: float = field(default_factory=lambda: float(os.environ.get("RASTR_BANK_DELAY", "1.8")))
