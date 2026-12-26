"""Снимает карточки товаров с 3D-моделей в public/photos.

Запускать после изменения моделей или цветов, при работающем `npm run dev`:
    ..\\.venv\\Scripts\\python tools\\photos.py
"""
import base64
from pathlib import Path

from playwright.sync_api import sync_playwright

folder = Path(__file__).parent.parent / "public" / "photos"
(folder / "details").mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", args=["--use-angle=d3d11", "--ignore-gpu-blocklist"])
    page = browser.new_page()
    page.goto("http://localhost:5174/tools/photos.html")
    page.wait_for_function("window.photos", timeout=40000)
    photos = page.evaluate("window.photos")
for name, data in photos.items():
    (folder / f"{name}.webp").write_bytes(base64.b64decode(data.split(",")[1]))
print(len(photos), "снимков")
