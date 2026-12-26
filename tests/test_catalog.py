"""Каталог, корзина, скидка и доставка."""
import pytest
from playwright.sync_api import expect

case = pytest.mark.case


@case(id="CAT-01", title="Поиск находит товар по названию", section="Каталог", req="R1", kind="Позитивный", method="Классы эквивалентности",
      steps=["Открыть каталог", "Ввести в поиск «камера» и нажать Enter"], expected="В списке один товар: Камера")
def test_search(shop):
    page = shop.open("/catalog")
    page.fill(".search input", "камера")
    page.press(".search input", "Enter")
    expect(page.locator(".card h3")).to_have_text(["Камера"])


@case(id="CAT-02", title="Поиск без результатов подсказывает, что делать", section="Каталог", req="R1", kind="Негативный", method="Классы эквивалентности",
      steps=["Открыть каталог", "Ввести в поиск «zzz» и нажать Enter"], expected="Сообщение «Ничего не нашлось», карточек нет")
def test_search_empty(shop):
    page = shop.open("/catalog")
    page.fill(".search input", "zzz")
    page.press(".search input", "Enter")
    expect(page.get_by_text("Ничего не нашлось")).to_be_visible()
    assert page.locator(".card").count() == 0


@case(id="CAT-03", title="Фильтр остаётся после обновления страницы", section="Каталог", req="R1", kind="Позитивный", method="Состояния и переходы",
      steps=["Открыть каталог", "Выбрать раздел «Звук»", "Обновить страницу"], expected="По-прежнему показаны 4 товара из 12")
def test_filter(shop):
    page = shop.open("/catalog")
    expect(page.locator(".card")).to_have_count(12)
    page.locator(".pills label").nth(1).click()
    expect(page.locator(".card")).to_have_count(4)
    page.reload()
    expect(page.locator(".card")).to_have_count(4)


@case(id="CART-01", title="Товар попадает в корзину с верной суммой", section="Корзина", req="R2", kind="Позитивный", method="Сценарий покупателя",
      steps=["Открыть колонку за 64 900 ₸", "Нажать «В корзину»", "Открыть корзину"], expected="Одна колонка, итог 67 900 ₸ с доставкой")
def test_add(shop):
    page = shop.open("/product/speaker")
    page.locator(".panel [data-buy]").click()
    shop.open("/cart")
    expect(page.locator("[data-line]")).to_have_count(1)
    expect(page.locator("[data-total]")).to_have_attribute("data-value", "67900")


@case(id="CART-02", title="Количество на границах: 0, 1, 10 и 11", section="Корзина", req="R2", kind="Негативный", method="Граничные значения",
      steps=["Добавить 0, 1, 10 и 11 мышей (на складе 30)"], expected="1 и 10 приняты, 0 и 11 отклонены")
def test_quantity(shop):
    page = shop.open("/cart")
    accepted = page.evaluate("""async () => {
        const store = await import("/src/store.js");
        await store.refresh();
        const accepted = [];
        for (const quantity of [0, 1, 10, 11]) {
            try {
                await store.addToCart("mouse", "yellow", quantity);
                accepted.push(quantity);
                await store.removeFromCart("mouse", "yellow");
            } catch {}
        }
        return accepted;
    }""")
    assert accepted == [1, 10], f"Приняты количества {accepted}"


@case(id="CART-03", title="Нельзя купить больше, чем есть на складе", section="Корзина", req="R2", kind="Негативный", method="Граничные значения",
      steps=["Открыть часы, на складе 2", "Добавить 2 штуки", "Добавить ещё 2"], expected="Ошибка «На складе осталось 2 шт.», в корзине 2")
def test_stock(shop):
    page = shop.open("/product/watch")
    page.locator("[data-more]").click()
    page.locator(".panel [data-buy]").click()
    page.locator(".panel [data-buy]").click()
    expect(page.locator("main [role=alert]:not(:empty)")).to_contain_text("осталось 2")
    assert shop.data()["cart"][0]["quantity"] == 2


@case(id="PROMO-01", title="Промокод даёт скидку 10%", section="Скидка и доставка", req="R3", kind="Позитивный", method="Классы эквивалентности",
      steps=["Добавить часы за 119 900 ₸", "Ввести промокод color10"], expected="Скидка 11 990 ₸, итог 110 910 ₸")
def test_promo(shop):
    page = shop.open("/product/watch")
    page.locator(".panel [data-buy]").click()
    shop.open("/cart")
    page.fill("#promo", "color10")
    page.locator(".promo button").click()
    expect(page.locator("[data-sum=discount]")).to_have_attribute("data-value", "-11990")
    expect(page.locator("[data-total]")).to_have_attribute("data-value", "110910")


@case(id="PROMO-02", title="Неизвестный промокод отклоняется", section="Скидка и доставка", req="R3", kind="Негативный", method="Классы эквивалентности",
      steps=["Добавить часы в корзину", "Ввести промокод BAD"], expected="Сообщение «Такого промокода нет», сумма прежняя")
def test_promo_bad(shop):
    page = shop.open("/product/watch")
    page.locator(".panel [data-buy]").click()
    shop.open("/cart")
    page.fill("#promo", "BAD")
    page.locator(".promo button").click()
    expect(page.locator("main [role=alert]:not(:empty)")).to_contain_text("Такого промокода нет")
    expect(page.locator("[data-total]")).to_have_attribute("data-value", "122900")


@case(id="PROMO-03", title="Скидка начинается ровно со 100 000 ₸", section="Скидка и доставка", req="R3", kind="Позитивный", method="Граничные значения",
      steps=["Посчитать скидку для 99 999 ₸ и 100 000 ₸"], expected="0 ₸ и 10 000 ₸")
def test_promo_border(rules):
    result = rules("return [99999, 100000].map((sum) => rules.totals(sum, true).discount)")
    assert result == [0, 10000], f"Скидки {result}"


@case(id="SHIP-01", title="Доставка бесплатна ровно со 150 000 ₸", section="Скидка и доставка", req="R4", kind="Позитивный", method="Граничные значения",
      steps=["Посчитать доставку для 149 999 ₸ и 150 000 ₸"], expected="3 000 ₸ и 0 ₸")
def test_delivery_border(rules):
    result = rules("return [149999, 150000].map((sum) => rules.totals(sum, false).delivery)")
    assert result == [3000, 0], f"Доставка {result}"


@case(id="SHIP-02", title="Бесплатная доставка считается после скидки", section="Скидка и доставка", req="R4", kind="Негативный", method="Граничные значения",
      steps=["Посчитать заказ на 160 000 ₸ с промокодом"], expected="После скидки 144 000 ₸, доставка платная, итог 147 000 ₸")
def test_delivery_after_promo(rules):
    total = rules("return rules.totals(160000, true).total")
    assert total == 147000, f"Итог {total}"
