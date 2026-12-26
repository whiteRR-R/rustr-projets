"""Запуск браузера и запись результатов для страницы мониторинга."""
import json
import os
import shutil
import socket
import subprocess
import time
from datetime import datetime
from pathlib import Path

import pytest
from playwright.sync_api import sync_playwright

from plan import DEFECTS, REQUIREMENTS

ROOT = Path(__file__).parent.parent
FRONT = ROOT / "frontend"
OUT = FRONT / "public" / "monitoring"
URL = "http://localhost:5174"
GPU = ["--use-angle=d3d11", "--enable-gpu", "--ignore-gpu-blocklist"]


# --- Отчёт -----------------------------------------------------------------
class Report:
    """Пишет results.json после каждого теста, поэтому страница показывает ход проверки."""

    def __init__(self, items, full):
        self.started, self.full = time.time(), full
        old = self.read()
        self.history = old.get("history", [])
        last = {test["id"]: test for test in old.get("tests", [])}
        self.tests = {}
        for item in items:
            info = dict(item.get_closest_marker("case").kwargs)
            info.update(file=f"tests/{item.path.name}", result="wait", seconds=0, actual="")
            self.tests[info["id"]] = info
        # Частичный запуск не стирает остальные результаты
        self.kept = {} if full else {key: test for key, test in last.items() if key not in self.tests}
        shutil.rmtree(OUT / "shots", ignore_errors=True)
        (OUT / "shots").mkdir(parents=True, exist_ok=True)
        self.save("running")

    @staticmethod
    def read():
        try:
            return json.loads((OUT / "results.json").read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}

    def save(self, status):
        tests = sorted([*self.kept.values(), *self.tests.values()], key=lambda test: test["id"])
        seconds = round(time.time() - self.started, 1)
        date = datetime.fromtimestamp(self.started).astimezone().isoformat(timespec="seconds")
        if status == "done" and self.full:
            count = lambda result: sum(test["result"] == result for test in tests)
            self.history = [*self.history, {"date": date, "passed": count("passed"), "failed": count("failed"), "seconds": seconds}][-20:]
        data = {"status": status, "date": date, "seconds": seconds, "tests": tests, "history": self.history,
                "requirements": [{"id": key, "text": text} for key, text in REQUIREMENTS.items()], "defects": DEFECTS}
        temp = Path(__file__).parent / "results.tmp"
        temp.write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")
        for _ in range(20):
            try:
                return os.replace(temp, OUT / "results.json")
            except PermissionError:  # страница как раз читает файл
                time.sleep(0.05)


report = None


def pytest_collection_finish(session):
    global report
    if session.config.option.collectonly or not session.items:
        return
    full = not (session.config.option.keyword or session.config.option.markexpr or any("::" in arg or arg.endswith(".py") for arg in session.config.args))
    report = Report(session.items, full)


@pytest.hookimpl(hookwrapper=True)
def pytest_runtest_makereport(item, call):
    result = (yield).get_result()
    test = report.tests[item.get_closest_marker("case").kwargs["id"]]
    test["seconds"] = round(test["seconds"] + call.duration, 2)
    if result.failed:
        crash = getattr(result.longrepr, "reprcrash", None)
        text = (crash.message if crash else str(result.longrepr)).split("\nassert")[0].replace("AssertionError: ", "")
        test.update(result="failed", actual=text[:400])
        page = item.funcargs.get("page")
        if page and call.when == "call":
            try:
                page.screenshot(path=OUT / "shots" / f"{test['id']}.png")
                test["shot"] = f"/monitoring/shots/{test['id']}.png"
            except Exception:
                pass
    elif call.when == "call":
        test.update(result="passed", actual="Совпал с ожидаемым")
    if call.when == "teardown":
        report.save("running")


def pytest_sessionfinish(session):
    if report:
        # Прерванный запуск в историю не попадает
        if any(test["result"] == "wait" for test in report.tests.values()):
            report.full = False
        report.save("done")


# --- Браузер ---------------------------------------------------------------
def is_up():
    try:
        socket.create_connection(("localhost", 5174), 1).close()
        return True
    except OSError:
        return False


@pytest.fixture(scope="session")
def site():
    """Берёт запущенный магазин или запускает его сам."""
    server = None
    if not is_up():
        server = subprocess.Popen(["node", "node_modules/vite/bin/vite.js", "--port", "5174", "--strictPort"], cwd=FRONT, stdout=subprocess.DEVNULL)
        for _ in range(60):
            if is_up():
                break
            time.sleep(0.5)
    yield URL
    if server:
        server.terminate()


@pytest.fixture(scope="session")
def browser(site):
    with sync_playwright() as play:
        browser = play.chromium.launch(channel="chrome", args=GPU)
        yield browser
        browser.close()


class Shop:
    """Действия покупателя. У каждого теста свой чистый браузер."""

    def __init__(self, context, page):
        self.context, self.page = context, page

    def open(self, path):
        self.page.goto(URL + path)
        return self.page

    def data(self):
        return self.page.evaluate("JSON.parse(localStorage.rastr)")

    def fill(self, **fields):
        for name, value in fields.items():
            self.page.fill(f"#{name}", value)

    def submit(self):
        self.page.locator("main [type=submit]").click()

    def order(self, product="speaker", quantity=1, name="Айжан Тестова"):
        """Покупает товар и доходит до страницы оплаты."""
        self.open(f"/product/{product}")
        for _ in range(quantity - 1):
            self.page.locator("[data-more]").click()
        self.page.locator(".panel [data-buy]").click()
        self.open("/checkout")
        self.fill(name=name, phone="+77001234567", email="test@example.com", address="улица Тестовая, 1")
        self.submit()
        self.page.wait_for_url("**/pay/*")
        return int(self.page.url.rsplit("/", 1)[1])

    def card(self, end, page=None):
        (page or self.page).locator(f"[data-card-number$='{end}']").click()

    def register(self, email="new@example.com", password="тест-пароль", name="Айжан Тестова"):
        self.open("/register")
        self.fill(name=name, email=email, password=password)
        self.submit()


@pytest.fixture
def shop(browser, page):
    return Shop(page.context, page)


@pytest.fixture
def page(browser):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce")
    context.set_default_timeout(6000)
    page = context.new_page()
    page.errors = []
    page.on("pageerror", lambda error: page.errors.append(str(error)))
    yield page
    context.close()


@pytest.fixture
def rules(site, page):
    """Функции правил магазина напрямую, без кликов по страницам."""
    page.goto(URL + "/icon.svg")
    return lambda code: page.evaluate(f"import('{URL}/src/rules.js').then((rules) => {{ {code} }})")
