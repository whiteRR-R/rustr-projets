"""Запуск браузера и запись результатов для страницы мониторинга."""
import json
import os
import shutil
import socket
import sqlite3
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
from datetime import datetime
from pathlib import Path
from threading import Barrier

import httpx
import pytest
from playwright.sync_api import sync_playwright

from plan import DEFECTS, REQUIREMENTS

ROOT = Path(__file__).parent.parent
FRONT = ROOT / "frontend"
OUT = FRONT / "public" / "monitoring"
BANK_DELAY = 1  # секунд: за это время успевает случиться гонка
with socket.socket() as free:  # любой свободный порт, чтобы не мешать запущенному магазину
    free.bind(("127.0.0.1", 0))
    PORT = free.getsockname()[1]
URL = f"http://127.0.0.1:{PORT}"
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


# --- Магазин для тестов ------------------------------------------------------
class Store:
    """База тестового магазина: проверяем не надписи на странице, а то, что сохранилось."""

    def __init__(self, path):
        self.path = path
        self.full = dict(self.sql("SELECT id, stock FROM products"))

    def sql(self, query, *values):
        with closing(sqlite3.connect(self.path, timeout=15)) as base, base:
            return base.execute(query, values).fetchall()

    def reset(self):
        """Возвращает магазин к началу: полный склад, ни заказов, ни покупателей."""
        self.settle()
        self.bank(BANK_DELAY)
        with closing(sqlite3.connect(self.path, timeout=15)) as base, base:
            for (table,) in base.execute("SELECT name FROM sqlite_master WHERE type = 'table' AND name != 'products'").fetchall():
                base.execute(f"DELETE FROM {table}")
            base.executemany("UPDATE products SET stock = ? WHERE id = ?", [(stock, key) for key, stock in self.full.items()])

    @staticmethod
    def bank(delay):
        httpx.put(f"{URL}/test/bank", params={"delay": delay}, verify=False).raise_for_status()

    def settle(self):
        """Ждёт, пока банк ответит на все начатые платежи."""
        for _ in range(200):
            if not self.payments("processing"):
                return
            time.sleep(0.05)
        raise AssertionError("Банк не ответил за 10 секунд")

    def payments(self, status):
        return self.sql("SELECT count(*) FROM payments WHERE status = ?", status)[0][0]

    def stock(self, product):
        return self.sql("SELECT stock FROM products WHERE id = ?", product)[0][0]

    def set_stock(self, product, stock):
        self.sql("UPDATE products SET stock = ? WHERE id = ?", stock, product)

    def sold(self):
        """Сколько штук списано со склада: {товар: количество}."""
        return {key: self.full[key] - stock for key, stock in self.sql("SELECT id, stock FROM products") if stock != self.full[key]}


@pytest.fixture(scope="session")
def site(tmp_path_factory):
    """Собирает сайт и запускает его вместе с сервером. Ваш магазин и его база не участвуют."""
    folder = tmp_path_factory.mktemp("shop")
    subprocess.run(["node", "node_modules/vite/bin/vite.js", "build", "--outDir", str(folder / "site"), "--logLevel", "error"], cwd=FRONT, check=True)
    server = subprocess.Popen([sys.executable, str(Path(__file__).parent / "server.py"), str(folder / "test.db"), str(folder / "site"), str(PORT), str(BANK_DELAY)])
    for _ in range(100):
        if server.poll() is not None:
            raise RuntimeError("Тестовый сервер не запустился")
        try:
            httpx.get(f"{URL}/api/account")
            break
        except httpx.TransportError:
            time.sleep(0.2)
    yield folder / "test.db"
    server.terminate()
    server.wait()


@pytest.fixture(scope="session")
def base(site):
    return Store(site)


@pytest.fixture
def store(base):
    base.reset()
    return base


class Buyer:
    """Покупатель без браузера: отправляет запросы прямо на сервер."""

    def __init__(self):
        self.http = httpx.Client(base_url=f"{URL}/api", timeout=60, verify=False)  # адрес местный, без https
        self.http.get("/account")  # сервер выдаёт гостю свой номер

    def order(self, product, color, quantity=1):
        self.http.post("/cart/items", json={"id": product, "color": color, "quantity": quantity}).raise_for_status()
        answer = self.http.post("/orders", json={"name": "Айжан Тестова", "phone": "+77001234567", "email": "test@example.com",
                                                 "address": "Астана, улица Тестовая, 1", "when": "завтра, 9:00–13:00"})
        return answer.raise_for_status().json()["id"]

    def pay(self, order, number="4242424242424242", expiry="12/40"):
        return self.http.post(f"/orders/{order}/payments", json={"number": number, "expiry": expiry, "cvc": "123"})


@pytest.fixture
def buyer(store):
    """Создаёт сколько угодно покупателей и закрывает их после теста."""
    made = []

    def create():
        made.append(Buyer())
        return made[-1]
    yield create
    for one in made:
        one.http.close()


def at_once(actions):
    """Запускает действия одновременно: все потоки стартуют по общему сигналу."""
    start = Barrier(len(actions))

    def run(action):
        start.wait()
        return action()
    with ThreadPoolExecutor(len(actions)) as pool:
        return list(pool.map(run, actions))


# --- Браузер ---------------------------------------------------------------
@pytest.fixture(scope="session")
def browser(site):
    with sync_playwright() as play:
        browser = play.chromium.launch(channel="chrome", args=GPU)
        yield browser
        browser.close()


class Shop:
    """Действия покупателя. У каждого теста свой чистый браузер."""

    def __init__(self, context, page, store):
        self.context, self.page, self.store = context, page, store

    def open(self, path):
        self.page.goto(URL + path)
        return self.page

    def data(self):
        """Что магазин хранит об этом покупателе и сколько товара списано."""
        get = lambda path: self.context.request.get(f"{URL}/api{path}").json()
        payments = get("/payments")
        orders = [{**order, "payments": [item for item in payments if item["order"] == order["id"]]} for order in get("/orders")]
        return {"user": get("/account"), "cart": get("/cart")["items"], "orders": orders, "stock": self.store.sold(),
                "users": self.store.sql("SELECT email FROM users")}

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
def shop(browser, page, store):
    return Shop(page.context, page, store)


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
