"""Аккаунт, безопасность и вид страниц."""
from urllib.parse import urlparse

import pytest
from conftest import URL
from playwright.sync_api import expect

case = pytest.mark.case


@case(id="ACC-01", title="Регистрация, выход и вход", section="Аккаунт", req="R8", kind="Позитивный", method="Состояния и переходы",
      steps=["Зарегистрироваться", "Выйти", "Войти с тем же паролем"], expected="После входа открыт профиль, в меню имя")
def test_account(shop):
    page = shop.page
    shop.register()
    page.wait_for_url("**/account")
    page.locator("[data-logout]").click()
    expect(page.locator("[data-tool=user] span")).to_have_text("Войти")
    shop.open("/login")
    shop.fill(email="new@example.com", password="тест-пароль")
    shop.submit()
    page.wait_for_url("**/account")
    expect(page.locator("[data-tool=user] span")).to_have_text("Айжан")


@case(id="ACC-02", title="Второй аккаунт на тот же email не создаётся", section="Аккаунт", req="R8", kind="Негативный", method="Предугадывание ошибок",
      steps=["Зарегистрироваться и выйти", "Зарегистрироваться с тем же email большими буквами"], expected="Ошибка «Аккаунт с таким email уже есть»")
def test_same_email(shop):
    shop.register()
    shop.page.wait_for_url("**/account")
    shop.page.locator("[data-logout]").click()
    expect(shop.page.locator("[data-tool=user] span")).to_have_text("Войти")
    shop.register(email="NEW@example.com")
    expect(shop.page.locator("#email-error")).to_contain_text("уже есть")
    assert len(shop.data()["users"]) == 1


@case(id="ACC-03", title="Вход с неверным паролем", section="Аккаунт", req="R8", kind="Негативный", method="Классы эквивалентности",
      steps=["Зарегистрироваться и выйти", "Войти с другим паролем"], expected="Ошибка «Неверный email или пароль.», входа нет")
def test_wrong_password(shop):
    shop.register()
    shop.page.wait_for_url("**/account")
    shop.page.locator("[data-logout]").click()
    expect(shop.page.locator("[data-tool=user] span")).to_have_text("Войти")
    shop.open("/login")
    shop.fill(email="new@example.com", password="другой-пароль")
    shop.submit()
    expect(shop.page.locator("main [role=alert]:not(:empty)")).to_have_text("Неверный email или пароль.")
    assert shop.data()["user"] is None


@case(id="ACC-04", title="При переходе к регистрации курсор встаёт в имя", section="Аккаунт", req="R5", kind="Позитивный", method="Регрессия дефекта BUG-02",
      steps=["Открыть вход и ввести email", "Нажать «Регистрация» и сразу печатать имя"], expected="Имя в поле имени, email не изменился")
def test_cursor(shop):
    page = shop.open("/login")
    page.fill("#email", "a@example.com")
    page.locator(".switch a").nth(1).click()
    expect(page.locator("#name")).to_be_focused()
    page.keyboard.type("Айжан")
    assert (page.input_value("#name"), page.input_value("#email")) == ("Айжан", "a@example.com")


@case(id="ACC-05", title="Клик по полю не переключает вход и регистрацию", section="Аккаунт", req="R5", kind="Позитивный", method="Регрессия дефекта BUG-01",
      steps=["Открыть регистрацию", "Нажать на каждое поле"], expected="Форма остаётся регистрацией")
def test_click_field(shop):
    page = shop.open("/register")
    for name in ("name", "email", "password"):
        page.locator(f"#{name}").click()
    assert page.url.endswith("/register")
    expect(page.locator("#name")).to_be_visible()


@case(id="ACC-06", title="Избранное и адрес профиля сохраняются", section="Аккаунт", req="R11", kind="Позитивный", method="Сценарий покупателя",
      steps=["Добавить лампу в избранное", "Зарегистрироваться и сохранить адрес", "Обновить страницы"], expected="Лампа в избранном, адрес в профиле")
def test_saved(shop):
    page = shop.open("/product/lamp")
    page.locator("[data-favorite=lamp]").first.click()
    shop.register()
    page.wait_for_url("**/account")
    shop.fill(phone="+77001112233", address="улица Достык, 5")
    shop.submit()
    expect(page.locator(".profile .ready")).to_be_visible()
    page.reload()
    expect(page.locator("#address")).to_have_value("улица Достык, 5")
    shop.open("/favorites")
    expect(page.locator("[data-like]")).to_have_count(1)


@case(id="SEC-01", title="Пароль и номер карты не хранятся открыто", section="Безопасность", req="R9", kind="Негативный", method="Предугадывание ошибок",
      steps=["Зарегистрироваться", "Оплатить заказ картой", "Посмотреть всё, что сохранил магазин"], expected="Нет ни пароля, ни полного номера карты")
def test_secrets(shop):
    shop.register()
    shop.page.wait_for_url("**/account")
    shop.order()
    shop.card("4242")
    shop.page.locator("[data-pay]").click()
    shop.page.wait_for_url("**/order/*")
    saved = shop.page.evaluate("JSON.stringify(localStorage)") + "\n".join(
        file.read_bytes().decode("utf-8", "ignore") for file in shop.store.path.parent.glob("test.db*"))
    assert "new@example.com" in saved, "Проверяем не ту базу"
    assert "тест-пароль" not in saved, "Пароль лежит открыто"
    assert "4242424242424242" not in saved, "Номер карты лежит открыто"


@case(id="SEC-02", title="Код в имени не выполняется на странице", section="Безопасность", req="R9", kind="Негативный", method="Предугадывание ошибок",
      steps=["Оформить заказ с именем <img src=x onerror=…>", "Открыть заказ"], expected="Имя показано как текст, код не сработал")
def test_script(shop):
    number = shop.order(name="<img src=x onerror=window.hacked=1>")
    page = shop.open(f"/order/{number}")
    expect(page.locator(".specs")).to_contain_text("<img src=x")
    assert page.evaluate("window.hacked") is None, "Код из имени выполнился"


@case(id="SEC-03", title="Чужой заказ не открывается", section="Безопасность", req="R10", kind="Негативный", method="Предугадывание ошибок",
      steps=["Оформить заказ в аккаунте", "Выйти", "Открыть заказ по адресу"], expected="«Такой страницы нет»")
def test_foreign_order(shop):
    shop.register()
    shop.page.wait_for_url("**/account")
    number = shop.order()
    shop.open("/account").locator("[data-logout]").click()
    expect(shop.page.locator("[data-tool=user] span")).to_have_text("Войти")
    shop.open(f"/order/{number}")
    expect(shop.page.get_by_text("Такой страницы нет")).to_be_visible()


@case(id="UI-01", title="Страницы не шире экрана: 320, 768 и 1440 px", section="Экраны", req="R12", kind="Позитивный", method="Граничные значения",
      steps=["Открыть 7 страниц на трёх ширинах"], expected="Нигде нет прокрутки вбок")
def test_width(shop):
    shop.order()
    pay, wide = urlparse(shop.page.url).path, []
    shop.open("/product/speaker").locator(".panel [data-buy]").click()
    for width in (320, 768, 1440):
        shop.page.set_viewport_size({"width": width, "height": 800})
        for path in ("/", "/catalog", "/product/lamp", "/cart", "/checkout", pay, "/login"):
            page = shop.open(path)
            page.locator("main h1").first.wait_for()
            if page.evaluate("document.documentElement.scrollWidth > innerWidth"):
                wide.append(f"{path} на {width}")
    assert not wide, f"Шире экрана: {wide}"


@case(id="UI-02", title="Страницы открываются без ошибок в коде", section="Экраны", req="R12", kind="Позитивный", method="Дымовой тест",
      steps=["Открыть 9 страниц подряд"], expected="У каждой есть заголовок, ошибок JavaScript нет")
def test_smoke(shop):
    for path in ("/", "/catalog", "/product/camera", "/favorites", "/delivery", "/contacts", "/cart", "/orders", "/login"):
        expect(shop.open(path).locator("main h1").first).to_be_visible()
    assert not shop.page.errors, f"Ошибки: {shop.page.errors}"


@case(id="ACC-07", title="Один email регистрируют в двух вкладках", section="Аккаунт", req="R8", kind="Негативный", method="Гонка запросов",
      steps=["Заполнить две формы с одним email", "Отправить оба запроса одновременно"], expected="Один аккаунт, во второй вкладке ошибка email")
def test_register_race(shop, store):
    pages = [shop.page, shop.context.new_page()]
    pending = []
    endpoint = "**/api/account/register"
    # Обе формы должны отправить запрос до того, как сервер ответит первой вкладке.
    for page in pages:
        page.goto(f"{URL}/register")
        page.fill("#name", "Айжан Тестова")
        page.fill("#email", "race@example.com")
        page.fill("#password", "test-pass")
        page.route(endpoint, lambda route: pending.append(route))
        with page.expect_request(endpoint):
            page.locator("main [type=submit]").click()
    with pages[0].expect_response(endpoint) as first, pages[1].expect_response(endpoint) as second:
        for route in pending:
            route.continue_()
    codes = [first.value.status, second.value.status]
    assert sorted(codes) == [201, 409]
    expect(pages[codes.index(409)].locator("#email-error")).to_contain_text("уже есть")
    assert store.sql("SELECT email FROM users") == [("race@example.com",)]


@case(id="ACC-08", title="Пароль из 7 и 8 символов", section="Аккаунт", req="R5", kind="Негативный", method="Граничные значения",
      steps=["Отправить форму с 7 символами", "Дополнить пароль до 8 и повторить"], expected="Ошибка при 7, успешная регистрация при 8")
def test_password_length(shop):
    shop.register(password="abcdef1")
    expect(shop.page.locator("#password-error")).to_contain_text("8 символов")
    assert not shop.data()["users"]
    shop.fill(password="abcdef12")
    shop.submit()
    shop.page.wait_for_url("**/account")
    assert len(shop.data()["users"]) == 1


@case(id="ACC-09", title="Профиль гостя ведёт на вход", section="Аккаунт", req="R8", kind="Негативный", method="Состояния и переходы",
      steps=["Открыть профиль без входа"], expected="Открыта форма входа с возвратом в профиль")
def test_guest_profile(shop):
    page = shop.open("/account")
    page.wait_for_url("**/login?next=/account")
    expect(page.locator("#email")).to_be_visible()


@case(id="ACC-10", title="После выхода заказы скрыты", section="Аккаунт", req="R10", kind="Негативный", method="Состояния и переходы",
      steps=["Создать заказ в аккаунте", "Выйти и открыть заказы"], expected="Список пуст, заказ по номеру недоступен")
def test_orders_after_logout(shop):
    shop.register()
    shop.page.wait_for_url("**/account")
    number = shop.order()
    page = shop.open("/orders")
    expect(page.locator("[data-order]")).to_have_count(1)
    shop.open("/account")
    page.locator("[data-logout]").click()
    expect(page.locator("[data-tool=user] span")).to_have_text("Войти")
    shop.open("/orders")
    expect(page.locator("[data-list]")).to_be_visible()
    expect(page.locator("[data-order]")).to_have_count(0)
    assert not shop.data()["orders"]
    assert shop.context.request.get(f"{URL}/api/orders/{number}").status == 404


@case(id="ACC-11", title="Повтор заказа сохраняет состав", section="Аккаунт", req="R2", kind="Позитивный", method="Сценарий покупателя",
      steps=["Оплатить лампу и две колонки", "Повторить заказ"], expected="В корзине совпадают товары, цвета и количество")
def test_repeat_order(shop):
    def lines(items):
        return sorted((item["id"], item["color"], item["quantity"]) for item in items)

    page = shop.open("/product/lamp")
    with page.expect_response("**/api/cart/items"):
        page.locator(".panel [data-buy]").click()
    number = shop.order(quantity=2)
    shop.card("4242")
    page.locator("[data-pay]").click()
    page.wait_for_url(f"**/order/{number}")
    before = shop.data()
    assert not before["cart"]
    original = lines(before["orders"][0]["items"])
    assert len(original) == 2
    page.locator("[data-repeat]").click()
    page.wait_for_url("**/cart")
    assert lines(shop.data()["cart"]) == original


@case(id="UI-03", title="Вход и покупка с клавиатуры", section="Экраны", req="R8", kind="Позитивный", method="Сценарий покупателя",
      steps=["Войти с клавиатуры", "Добавить товар, оформить и оплатить без мыши"], expected="Заказ оплачен")
def test_keyboard_purchase(shop):
    page = shop.page

    def tab_to(selector):
        for _ in range(80):
            if page.evaluate("(selector) => document.activeElement.matches(selector)", selector):
                return
            page.keyboard.press("Tab")
        pytest.fail(f"Клавиша Tab не привела к {selector}")

    def activate(selector):
        tab_to(selector)
        page.keyboard.press("Enter")

    shop.register(password="abcdef12")
    page.wait_for_url("**/account")
    page.locator("[data-logout]").click()
    expect(page.locator("[data-tool=user] span")).to_have_text("Войти")
    shop.open("/login")
    page.locator("#email").wait_for()
    tab_to("#email")
    page.keyboard.type("new@example.com")
    tab_to("#password")
    page.keyboard.type("abcdef12")
    page.keyboard.press("Enter")
    page.wait_for_url("**/account")
    activate(".cart-link")
    page.wait_for_url("**/cart")
    activate("main [data-add]")
    page.locator('[href="/checkout"]').wait_for()
    activate('[href="/checkout"]')
    tab_to("#address")
    page.keyboard.type("Test street 123")
    tab_to("#phone")
    page.keyboard.type("+77001234567")
    activate("main [type=submit]")
    page.wait_for_url("**/pay/*")
    activate('[data-card-number$="4242"]')
    activate("[data-pay]")
    page.wait_for_url("**/order/*")
    assert shop.data()["orders"][0]["status"] == "paid"
