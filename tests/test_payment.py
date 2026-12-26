"""Оформление и оплата, в том числе гонка запросов."""
import pytest
from playwright.sync_api import expect

case = pytest.mark.case


def click_pay(page):
    # Клик из скрипта не ждёт, поэтому обе вкладки платят почти одновременно
    page.locator("[data-pay]").evaluate("(button) => button.click()")


@case(id="FORM-01", title="Телефон и email: верные и неверные форматы", section="Формы", req="R5", kind="Негативный", method="Классы эквивалентности",
      steps=["Проверить телефоны +77001234567, 87001234567, +7700", "Проверить адреса a@b.kz, a@b, @b.kz"], expected="Принят только первый телефон и первый email")
def test_formats(rules):
    result = rules("""const good = (key, list) => list.filter((value) => !rules.validate({ [key]: value })[key]);
        return [good("phone", ["+77001234567", "87001234567", "+7700"]), good("email", ["a@b.kz", "a@b", "@b.kz"])]""")
    assert result == [["+77001234567"], ["a@b.kz"]], f"Приняты {result}"


@case(id="FORM-02", title="Длина имени на границах: 1, 2, 50 и 51", section="Формы", req="R5", kind="Негативный", method="Граничные значения",
      steps=["Проверить имена из 1, 2, 50 и 51 буквы"], expected="Приняты 2 и 50")
def test_name_length(rules):
    result = rules("return [1, 2, 50, 51].filter((size) => !rules.validate({ name: 'а'.repeat(size) }).name)")
    assert result == [2, 50], f"Приняты длины {result}"


@case(id="FORM-03", title="Пустое оформление показывает ошибки у полей", section="Формы", req="R5", kind="Негативный", method="Предугадывание ошибок",
      steps=["Положить товар в корзину", "Открыть оформление и сразу отправить форму"], expected="Ошибки у имени, телефона, email и адреса, заказ не создан")
def test_empty_checkout(shop):
    page = shop.open("/product/speaker")
    page.locator(".panel [data-buy]").click()
    shop.open("/checkout")
    shop.submit()
    for name in ("name", "phone", "email", "address"):
        expect(page.locator(f"#{name}-error")).not_to_be_empty()
    assert shop.data().get("orders", []) == []


@case(id="PAY-01", title="Покупка от товара до оплаты", section="Оплата", req="R6", kind="Позитивный", method="Сценарий покупателя",
      steps=["Купить колонку", "Заполнить доставку", "Оплатить картой …4242"], expected="«Оплачено!», со склада списана 1 колонка")
def test_pay(shop):
    shop.order()
    shop.card("4242")
    shop.page.locator("[data-pay]").click()
    expect(shop.page.get_by_role("heading", name="Оплачено!")).to_be_visible()
    assert shop.data()["stock"] == {"speaker": 1}


@case(id="PAY-02", title="После отказа банка можно оплатить другой картой", section="Оплата", req="R7", kind="Негативный", method="Состояния и переходы",
      steps=["Оформить заказ", "Оплатить картой …0002", "Оплатить картой …4242"], expected="Сначала отказ и склад не тронут, потом «Оплачено!»")
def test_decline(shop):
    page = shop.page
    shop.order()
    shop.card("0002")
    page.locator("[data-pay]").click()
    expect(page.locator("main form [role=alert]")).to_contain_text("отклонил")
    assert shop.data()["stock"] == {}
    shop.card("4242")
    page.locator("[data-pay]").click()
    expect(page.get_by_role("heading", name="Оплачено!")).to_be_visible()


@case(id="PAY-03", title="Гонка: один заказ оплачивают в двух вкладках", section="Оплата", req="R6", kind="Негативный", method="Гонка запросов",
      steps=["Открыть оплату заказа в двух вкладках", "Нажать «Оплатить» в обеих одновременно"], expected="Прошла одна оплата, товар списан один раз")
def test_race_pay(shop):
    number = shop.order()
    other = shop.context.new_page()
    other.goto(shop.page.url)
    for page in (shop.page, other):
        shop.card("4242", page)
    for page in (shop.page, other):
        click_pay(page)
    for page in (shop.page, other):
        page.wait_for_url(f"**/order/{number}")
    data = shop.data()
    paid = [payment for payment in data["orders"][0]["payments"] if payment["result"] == "Оплачено"]
    assert len(paid) == 1, f"Успешных оплат: {len(paid)}"
    assert data["stock"] == {"speaker": 1}, f"Списано {data['stock']}"


@case(id="PAY-04", title="Гонка: два заказа на последний товар", section="Оплата", req="R2", kind="Негативный", method="Гонка запросов",
      steps=["Оформить два заказа по 2 часов, на складе 2", "Оплатить оба одновременно"], expected="Оплачен один заказ, второй получил отказ, склад не ушёл в минус")
def test_race_stock(shop):
    shop.order("watch", 2)
    first = shop.page
    shop.page = shop.context.new_page()
    shop.order("watch", 2)
    for page in (first, shop.page):
        shop.card("4242", page)
    for page in (first, shop.page):
        click_pay(page)
    shop.page.wait_for_timeout(2600)
    data = shop.data()
    statuses = sorted(order["status"] for order in data["orders"])
    assert statuses == ["new", "paid"], f"Статусы заказов {statuses}"
    assert data["stock"] == {"watch": 2}, f"Списано {data['stock']}"


@case(id="PAY-05", title="Оплаченный заказ нельзя оплатить снова", section="Оплата", req="R6", kind="Негативный", method="Состояния и переходы",
      steps=["Оплатить заказ", "Снова открыть адрес его оплаты"], expected="Открывается страница заказа, а не оплата")
def test_pay_again(shop):
    number = shop.order()
    shop.card("4242")
    shop.page.locator("[data-pay]").click()
    shop.page.wait_for_url("**/order/*")
    shop.open(f"/pay/{number}")
    shop.page.wait_for_url(f"**/order/{number}")
    expect(shop.page.locator("[data-pay]")).to_have_count(0)


@case(id="PAY-06", title="Карта с истёкшим сроком не принимается", section="Оплата", req="R5", kind="Негативный", method="Граничные значения",
      steps=["Оформить заказ", "Указать срок карты 01/20"], expected="Ошибка «Срок карты истёк.», оплаты нет")
def test_expired(shop):
    shop.order()
    shop.card("4242")
    shop.page.fill("#expiry", "01/20")
    shop.page.locator("[data-pay]").click()
    expect(shop.page.locator("#expiry-error")).to_have_text("Срок карты истёк.")
    assert shop.data()["orders"][0]["payments"] == []
