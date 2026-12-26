// Доставка и контакты.
import { COLORS } from "./data.js";
import { CITIES, DELIVERY, PROMO, TEST_CARDS } from "./rules.js";
import { addMessage, cart, messages, user } from "./store.js";
import { mountViewer } from "./viewer.js";
import { arrival, bindForm, field, html, icon, money, toast } from "./ui.js";

const TOPICS = ["Заказ", "Доставка", "Возврат", "Другое"];
const ask = (title, answer) => html`<details><summary>${title}${icon("down")}</summary><p>${answer}</p></details>`;
const scene = (root, name, label) => mountViewer(root.querySelector(".scene"), { near: 0.92, sway: true })?.show(name, COLORS.red.paint, label);

function drawCost() {
  const { count, subtotal, delivery, toFree } = cart();
  if (!count) return html`<p><b>${money(DELIVERY.price)}</b>, а от ${money(DELIVERY.freeFrom)} бесплатно</p>
    <a class="button wide" href="/catalog">Выбрать товары</a>`;
  return html`<p>${delivery ? html`Ваша корзина: доставка <b>${money(delivery)}</b>. До бесплатной не хватает ${money(toFree)}.` : html`Ваша корзина: доставка <b>бесплатно</b>.`}</p>
    <progress max="${DELIVERY.freeFrom}" value="${DELIVERY.freeFrom - toFree}" aria-label="До бесплатной доставки"></progress>
    <a class="button wide" href="/cart">Открыть корзину, ${money(subtotal)}</a>`;
}

export const delivery = () => ({
  title: "Доставка",
  back: COLORS.green.back,
  view: html`
    <section class="product info">
      <div class="look"><h1>Доставка</h1><div class="scene"></div></div>
      <div class="panel">
        <fieldset class="picks"><legend>Куда везём?</legend>
          ${CITIES.map(({ name, days }, i) => html`<input type="radio" name="city" id="city-${i}" value="${days}" ${i === 0 && "checked"}><label for="city-${i}">${name}</label>`)}
        </fieldset>
        <div role="status"><p>Закажите сегодня, привезём</p><p class="cost" data-arrival></p></div>
        <div class="cost-box" data-cost>${drawCost()}</div>
      </div>
    </section>
    <div class="sheet">
      <section class="block"><h2>Путь заказа</h2>
        <ol class="route">
          <li><small>Сегодня</small><h3>Вы оплатили</h3><p>Заказ сразу появится в разделе <a href="/orders">«Мои заказы»</a>.</p></li>
          <li><small>Сегодня</small><h3>Мы собрали</h3><p>Проверили товар и цвет, положили всё в коробку.</p></li>
          <li><small data-arrival></small><h3>Курьер позвонил</h3><p>За час до приезда, чтобы вы успели домой.</p></li>
          <li><small data-arrival></small><h3>Вы открыли коробку</h3><p>Осмотрите товар при курьере, он подождёт.</p></li>
        </ol></section>
      <section class="block return" id="return" style="--tile:${COLORS.yellow.back}">
        <div><h2>Не подошло? Вернём деньги</h2><p>На возврат есть 14 дней. Деньги придут на карту, которой вы платили.</p>
          <a class="button" href="/contacts?topic=Возврат">Оформить возврат</a></div>
        <div><h3>Примем</h3><ul class="facts"><li>${icon("check")} Товар без следов использования</li><li>${icon("check")} Всё, что лежало в коробке</li><li>${icon("check")} Брак, даже если вы им пользовались</li></ul></div>
        <div><h3>Не примем</h3><ul class="facts"><li>${icon("close")} Товар с царапинами и сколами</li><li>${icon("close")} Неполный комплект</li></ul></div>
      </section>
      <section class="block asks"><h2>Частые вопросы</h2><div>
        ${ask("Скидка влияет на бесплатную доставку?", `Да. Мы считаем сумму после скидки: она должна быть не меньше ${money(DELIVERY.freeFrom)}.`)}
        ${ask("Можно заказать несколько товаров сразу?", "Да, доставка оплачивается один раз за весь заказ. Одного товара можно взять до 10 штук.")}
        ${ask("А если меня не будет дома?", "Скажите об этом курьеру, когда он позвонит. Он привезёт заказ в другой день.")}
      </div></section>
    </div>`,
  mount(root) {
    scene(root, "parcel", "Посылка с товарами");
    const paint = () => {
      const date = arrival(+root.querySelector("[name=city]:checked").value);
      for (const node of root.querySelectorAll("[data-arrival]")) node.textContent = date;
    };
    root.querySelector(".picks").addEventListener("change", paint);
    paint();
    return { store() { root.querySelector("[data-cost]").innerHTML = drawCost(); } };
  },
});

function drawMessages() {
  const list = messages();
  return list.length > 0 && html`<section class="block"><h2>Ваши обращения</h2><ul class="reviews-list">
    ${list.map(({ id, topic, text, date }) => html`<li><div><b>№ ${id}. ${topic}</b><small>${new Date(date).toLocaleDateString("ru-RU", { dateStyle: "long" })}</small></div><p>${text}</p></li>`)}</ul></section>`;
}

export function contacts(_, query) {
  const person = user();
  const topic = TOPICS.includes(query.get("topic")) ? query.get("topic") : TOPICS[0];
  return {
    title: "Контакты",
    back: COLORS.blue.back,
    view: html`
      <section class="product info">
        <div class="look"><h1>Контакты</h1><div class="scene"></div></div>
        <form class="panel">
          <h2>Напишите нам</h2>
          <fieldset class="picks"><legend>О чём вопрос?</legend>
            ${TOPICS.map((name, i) => html`<input type="radio" name="topic" id="topic-${i}" value="${name}" ${name === topic && "checked"}><label for="topic-${i}">${name}</label>`)}
          </fieldset>
          ${field("name", "Имя", { value: person?.name ?? "", autocomplete: "name", maxlength: 50 })}
          ${field("email", "Email", { value: person?.email ?? "", type: "email", autocomplete: "email" })}
          <div class="field"><label for="message">Сообщение</label>
            <textarea id="message" name="message" rows="3" maxlength="500" aria-describedby="message-error"></textarea>
            <span class="error" id="message-error"></span></div>
          <p class="error" role="alert"></p>
          <button type="submit" class="button wide">Отправить</button>
        </form>
      </section>
      <div class="sheet">
        <div data-messages>${drawMessages()}</div>
        <section class="block"><h2>Можно решить самому</h2>
          <ul class="ways">
            ${[["/orders", "Где мой заказ", "Все заказы и их оплата", "red"], ["/delivery#return", "Вернуть товар", "Что примем и за сколько дней", "yellow"], ["/reset", "Забыли пароль", "Зададим новый по email", "green"], ["/delivery", "Когда привезут", "Срок для вашего города", "cream"]]
              .map(([href, title, text, color]) => html`<li style="--tile:${COLORS[color].back}"><h3><a href="${href}">${title}</a></h3><p>${text}</p>${icon("right")}</li>`)}
          </ul></section>
        <section class="block asks"><h2>Частые вопросы</h2><div>
          ${ask("Почему не проходит оплата?", `Работают только тестовые карты. Например, ${TEST_CARDS[0].number.replace(/(\d{4})(?=\d)/g, "$1 ")} оплатит заказ. Остальные есть на странице оплаты.`)}
          ${ask("Банк отказал. Заказ пропал?", "Нет, он остался в разделе «Мои заказы». Оплатите его другой картой.")}
          ${ask("Где ввести промокод?", `В корзине. ${PROMO.code} даёт скидку ${PROMO.percent}% на заказ от ${money(PROMO.from)}.`)}
        </div></section>
        <section class="block facts-grid">
          <div><h2>О магазине</h2><p class="lead">«Растр» — учебный интернет-магазин студентов Astana International University. Его сделали для проекта по тестированию программного обеспечения.</p></div>
          <div class="box"><h2>Что здесь не настоящее</h2><ul><li>Товары придуманы</li><li>Деньги не списываются</li><li>Обращения хранятся на учебном сервере</li></ul></div>
        </section>
      </div>`,
    mount(root) {
      scene(root, "chat", "Два сообщения");
      const form = root.querySelector("form");
      bindForm(form, async ({ topic: about, name, email, message }) => {
        const id = await addMessage({ topic: about, name, email, text: message });
        form.elements.message.value = "";
        toast(html`Обращение № ${id} сохранено`);
      });
      return { store() { root.querySelector("[data-messages]").innerHTML = drawMessages() || ""; } };
    },
  };
}
