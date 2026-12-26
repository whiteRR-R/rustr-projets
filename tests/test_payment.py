"""Оформление и оплата, в том числе гонка запросов."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from time import monotonic, sleep

import pytest
from conftest import at_once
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


@case(id="PAY-07", title="Гонка: двойной клик по «Оплатить»", section="Оплата", req="R6", kind="Негативный", method="Гонка запросов",
      steps=["Оформить заказ", "Дважды быстро нажать «Оплатить»"], expected="Одно списание, со склада ушла одна колонка")
def test_double_click(shop, store):
    number = shop.order()
    shop.card("4242")
    shop.page.locator("[data-pay]").dblclick()
    shop.page.wait_for_url(f"**/order/{number}")
    store.settle()
    assert store.payments("paid") == 1, f"Списаний: {store.payments('paid')}"
    assert store.sold() == {"speaker": 1}, f"Списано со склада {store.sold()}"


@case(id="PAY-08", title="Гонка: страницу обновили во время оплаты", section="Оплата", req="R6", kind="Негативный", method="Гонка запросов",
      steps=["Нажать «Оплатить»", "Пока банк думает, обновить страницу", "Оплатить ещё раз"], expected="Вторая оплата отклонена, списание одно")
def test_reload(shop, store):
    page, number = shop.page, shop.order()
    store.bank(4)  # страница должна успеть обновиться, пока банк думает
    shop.card("4242")
    with page.expect_request("**/orders/*/payments"):
        click_pay(page)
    for _ in range(50):  # платёж дошёл до банка
        if store.payments("processing"):
            break
        page.wait_for_timeout(10)
    page.reload()
    shop.card("4242")
    page.locator("[data-pay]").click()
    expect(page.locator("main form [role=alert]")).to_have_text("Оплата этого заказа уже идёт.")
    store.settle()
    shop.open(f"/order/{number}")
    expect(page.get_by_role("heading", name="Собираем ваш заказ")).to_be_visible()
    assert store.payments("paid") == 1, f"Списаний: {store.payments('paid')}"
    assert store.sold() == {"speaker": 1}, f"Списано со склада {store.sold()}"


@case(id="PAY-09", title="Гонка: в двух вкладках разные карты, одну банк отклоняет", section="Оплата", req="R7", kind="Негативный", method="Гонка запросов",
      steps=["Открыть оплату в двух вкладках", "Выбрать карты …0002 и …4242", "Оплатить одновременно", "Если первым пришёл отказ, оплатить ещё раз"],
      expected="Банк получил только один из двух платежей, в итоге списание одно")
def test_race_decline(shop, store):
    number = shop.order()
    other = shop.context.new_page()
    other.goto(shop.page.url)
    shop.card("0002")
    shop.card("4242", other)
    with shop.page.expect_response("**/orders/*/payments") as first, other.expect_response("**/orders/*/payments") as second:
        click_pay(shop.page)
        click_pay(other)
    statuses = [first.value.status, second.value.status]
    assert statuses in ([402, 409], [409, 200]), f"Ответы сервера {statuses}"
    if statuses[0] == 402:
        assert store.sold() == {}, f"После отказа списано {store.sold()}"
        other.locator("[data-pay]").click()
    other.wait_for_url(f"**/order/{number}")
    assert store.payments("paid") == 1, f"Списаний: {store.payments('paid')}"
    assert store.sold() == {"speaker": 1}, f"Списано со склада {store.sold()}"


@case(id="PAY-10", title="Гонка: 20 покупателей на последний товар", section="Оплата", req="R2", kind="Негативный", method="Гонка запросов",
      steps=["Оставить на складе одни часы", "20 покупателей оформляют заказ", "Все оплачивают одновременно"], expected="1 покупка, 19 отказов, остаток 0")
def test_last_item(buyer, store):
    store.set_stock("watch", 1)
    people = [buyer() for _ in range(20)]
    orders = [person.order("watch", "green") for person in people]
    answers = at_once([lambda person=person, order=order: person.pay(order) for person, order in zip(people, orders)])
    statuses = sorted(answer.status_code for answer in answers)
    assert statuses == [200] + [409] * 19, f"Ответы сервера {statuses}"
    assert store.stock("watch") == 0, f"Остаток {store.stock('watch')}"
    assert store.payments("paid") == 1, f"Списаний: {store.payments('paid')}"


@case(id="PAY-11", title="Гонка: один платёж отправлен 10 раз сразу", section="Оплата", req="R6", kind="Негативный", method="Гонка запросов",
      steps=["Оформить заказ на 3 мыши", "Отправить один и тот же платёж 10 раз одновременно"], expected="1 оплата, 9 отказов, списано 3 мыши")
def test_same_payment(buyer, store):
    person = buyer()
    order = person.order("mouse", "black", 3)
    statuses = sorted(answer.status_code for answer in at_once([lambda: person.pay(order)] * 10))
    assert statuses == [200] + [409] * 9, f"Ответы сервера {statuses}"
    assert store.payments("paid") == 1, f"Списаний: {store.payments('paid')}"
    assert store.sold() == {"mouse": 3}, f"Списано со склада {store.sold()}"


@case(id="PAY-12", title="Номер карты с ошибкой в одной цифре", section="Оплата", req="R5", kind="Негативный", method="Классы эквивалентности",
      steps=["Ввести 4242 4242 4242 4241 и оплатить", "Отправить тот же номер прямо на сервер"], expected="Ошибка у номера карты и на странице, и на сервере, оплаты нет")
def test_wrong_number(shop, store, buyer):
    text = "Здесь работают только тестовые карты из списка."
    shop.order()
    shop.card("4242")
    shop.page.fill("#number", "4242424242424241")
    shop.page.locator("[data-pay]").click()
    expect(shop.page.locator("#number-error")).to_have_text(text)
    person = buyer()
    answer = person.pay(person.order("speaker", "red"), number="4242424242424241")
    assert (answer.status_code, answer.json()["fields"]) == (422, {"number": text}), f"Сервер ответил {answer.status_code}: {answer.text}"
    assert store.sql("SELECT count(*) FROM payments") == [(0,)], "Платёж создан"


@case(id="PAY-13", title="Срок карты: прошлый и текущий месяц", section="Оплата", req="R5", kind="Негативный", method="Граничные значения",
      steps=["Оплатить картой, срок которой кончился в прошлом месяце", "Оплатить картой со сроком до текущего месяца"], expected="Прошлый месяц отклонён, текущий принят")
def test_expiry_border(shop, store, buyer):
    today = date.today()
    current = f"{today:%m/%y}"
    past = f"{(today.month - 2) % 12 + 1:02}/{(today.year - (today.month == 1)) % 100:02}"
    person = buyer()
    answer = person.pay(person.order("speaker", "red"), expiry=past)
    assert answer.status_code == 422, f"Сервер принял срок {past}"
    shop.order()
    shop.card("4242")
    shop.page.fill("#expiry", past)
    shop.page.locator("[data-pay]").click()
    expect(shop.page.locator("#expiry-error")).to_have_text("Срок карты истёк.")
    assert store.sql("SELECT count(*) FROM payments") == [(0,)], "Платёж создан"
    shop.page.fill("#expiry", current)
    shop.page.locator("[data-pay]").click()
    expect(shop.page.get_by_role("heading", name="Оплачено!")).to_be_visible()


@case(id="PAY-14", title="После отказа банка остаток на складе прежний", section="Оплата", req="R7", kind="Негативный", method="Состояния и переходы",
      steps=["Оформить заказ на 2 часов, на складе 2", "Оплатить картой …0002, затем …9995", "Посмотреть товар глазами другого покупателя"],
      expected="После каждого отказа на складе 2, другой покупатель может их купить")
def test_decline_stock(shop, store, buyer):
    shop.order("watch", 2)
    for end, reason in (("0002", "отклонил"), ("9995", "недостаточно средств")):
        shop.card(end)
        shop.page.locator("[data-pay]").click()
        expect(shop.page.locator("main form [role=alert]")).to_contain_text(reason)
        assert store.stock("watch") == 2, f"После карты …{end} остаток {store.stock('watch')}"
    person = buyer()
    answer = person.pay(person.order("watch", "green", 2))
    assert answer.status_code == 200, f"Другой покупатель получил {answer.status_code}: {answer.text}"


@case(id="PAY-15", title="Повтор оплаты при долгом ответе банка", section="Оплата", req="R6", kind="Негативный", method="Гонка запросов",
      steps=["Задержать ответ банка на 5 секунд", "Повторить платёж во время обработки"], expected="Повтор получает 409, одна оплата и одно списание")
def test_slow_bank_retry(buyer, store):
    store.bank(5)
    person = buyer()
    number = person.order("speaker", "red")
    with ThreadPoolExecutor(max_workers=1) as pool:
        first = pool.submit(person.pay, number)
        deadline = monotonic() + 4
        while not store.payments("processing"):
            if monotonic() >= deadline:
                pytest.fail("Первый платёж не перешёл в обработку")
            sleep(0.05)
        retry = person.pay(number)
        assert retry.status_code == 409
        assert store.payments("processing") == 1
        assert first.result().status_code == 200
    assert store.sql("SELECT status FROM payments") == [("paid",)]
    assert store.sold() == {"speaker": 1}
