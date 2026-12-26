// Список заказов и страница одного заказа.
import { COLORS, PRODUCTS } from "./data.js";
import { deal, firstBack, inBox, lines, openBox, takePaid } from "./checkout.js";
import { addToCart, order, orders, stockOf, user } from "./store.js";
import { empty, go, grid, html, icon, money, sums, thumb, toast } from "./ui.js";

export const menu = (active) => html`<nav class="menu" aria-label="Аккаунт">
  ${[["/account", "Профиль"], ["/orders", "Заказы"], ["/favorites", "Избранное"]].map(([href, name]) => html`<a href="${href}" ${href === active && html`aria-current="page"`}>${name}</a>`)}</nav>`;
export function count(number) {
  const tens = number % 100, ones = number % 10;
  return `${number} ${tens > 10 && tens < 20 || ones === 0 || ones > 4 ? "заказов" : ones === 1 ? "заказ" : "заказа"}`;
}
export const paidSum = (list) => list.reduce((sum, entry) => sum + (entry.status === "paid" ? entry.total : 0), 0);
const status = ({ status }) => html`<span class="status ${status}">${status === "paid" ? "Собираем" : "Ждёт оплаты"}</span>`;

/** Кладёт те же товары в корзину и открывает её. */
async function repeat({ items }) {
  const missed = [];
  for (const { id, color, quantity, name } of items) {
    try { await addToCart(id, color, quantity); } catch (error) { missed.push(`${name}: ${error.message}`); }
  }
  if (missed.length < items.length) go("/cart");
  if (missed.length) toast(html`${missed.join(" ")}`);
}

const suggest = () => html`<div class="sheet"><section class="block"><h2>С чего начать</h2>
  ${grid(PRODUCTS.filter((item) => stockOf(item.id)).slice(0, 3))}</section></div>`;

export function ordersPage() {
  const known = Boolean(user());
  const drawList = (list) => list.length ? html`${!known && html`<p class="panel guest">Войдите, и эти заказы сохранятся в вашем аккаунте. <a class="button light" href="/login?next=/orders">Войти</a></p>`}
    <ul class="orders">${list.map((entry) => html`<li class="panel" data-order="${entry.id}">
      <div class="order-top"><h2><a href="/order/${entry.id}">Заказ ${entry.id}</a></h2>${status(entry)}</div>
      <p>${entry.status !== "paid" ? "Товары закрепятся за вами после оплаты." : entry.customer.when ? html`Привезём <b>${entry.customer.when}</b>` : "Курьер позвонит и уточнит время."}</p>
      <div class="order-goods">${entry.items.slice(0, 4).map((line) => thumb(line.id, line.color))}${entry.items.length > 4 && html`<span class="rest">+${entry.items.length - 4}</span>`}</div>
      <div class="order-end"><strong>${money(entry.total)}</strong><small>Оформлен ${new Date(entry.date).toLocaleDateString("ru-RU", { day: "numeric", month: "long" })}</small></div>
      ${entry.status === "paid" ? html`<button type="button" class="button light" data-repeat aria-label="Повторить заказ ${entry.id}">Повторить</button>`
        : html`<a class="button" href="/pay/${entry.id}" aria-label="Оплатить заказ ${entry.id}">Оплатить</a>`}</li>`)}</ul>`
    : html`<div class="panel">${known ? empty("Заказов пока нет", "Первый заказ появится здесь сразу после оформления.", "/catalog", "Открыть каталог")
      : empty("Заказов пока нет", "Если вы заказывали с аккаунтом, войдите в него.", "/login?next=/orders", "Войти")}</div>`;
  const drawBill = (list) => {
    const paid = paidSum(list), wait = list.reduce((sum, entry) => sum + entry.total, 0) - paid;
    return list.length > 0 && html`<div class="panel"><h2>${count(list.length)}</h2>
      <dl class="sums">${wait > 0 && html`<div><dt>Ждёт оплаты</dt><dd>${money(wait)}</dd></div>`}
        <div class="total"><dt>Оплачено</dt><dd>${money(paid)}</dd></div></dl>
      <p>Что-то не так с заказом? <a href="/contacts">Напишите нам</a></p></div>`;
  };
  let list = orders();
  return {
    title: "Заказы", back: COLORS.brown.back,
    view: html`${deal("Заказы", known && menu("/orders"), html`<div class="stack" data-list>${drawList(list)}</div>`, html`<div class="bill intro" data-bill>${drawBill(list)}</div>`)}
      ${!list.length && suggest()}`,
    mount(root) {
      const listBox = root.querySelector("[data-list]");
      const view = openBox(root, list[0]?.items ?? []);
      let packed = list[0]?.id;
      // В коробке лежат товары того заказа, на который смотрит человек
      const look = ({ target }) => {
        const id = +target.closest("[data-order]")?.dataset.order;
        if (!id || id === packed) return;
        packed = id;
        view?.refill(inBox(list.find((entry) => entry.id === id).items));
      };
      listBox.addEventListener("pointerover", look);
      listBox.addEventListener("focusin", look);
      listBox.addEventListener("click", ({ target }) => {
        if (target.closest("[data-repeat]")) repeat(order(+target.closest("[data-order]").dataset.order));
      });
      return { store() {
        // Заказ могли оплатить в другой вкладке
        list = orders();
        listBox.innerHTML = drawList(list);
        root.querySelector("[data-bill]").innerHTML = drawBill(list) || "";
      } };
    },
  };
}

const way = ({ customer }, paid) => {
  const steps = [[paid ? "Оплатили" : "Ждём оплату", paid ? "Деньги дошли" : "Товары ещё не закреплены"], ["Собираем", "Проверим товар и цвет"],
    ["Курьер позвонит", "За час до приезда"], ["Привезём", customer.when || "Время уточнит курьер"]];
  const active = paid ? 1 : 0;
  return html`<ol class="way" aria-label="Что с заказом">${steps.map(([name, text], i) => html`<li class="${i < active ? "done" : ""}" ${i === active && html`aria-current="step"`}>
    <span>${i < active && icon("check")}</span><div><b>${name}</b><small>${text}</small></div></li>`)}</ol>`;
};

export function orderPage([id]) {
  const entry = order(+id);
  if (!entry) return null;
  const paid = entry.status === "paid", fresh = paid && takePaid(+id);
  const { name, phone, email, address, comment } = entry.customer;
  const facts = { "Получатель": name, "Телефон": phone, "Email": email, "Адрес": address, ...(comment && { "Курьеру": comment }),
    "Оформлен": new Date(entry.date).toLocaleString("ru-RU", { dateStyle: "long", timeStyle: "short" }) };
  return {
    title: `Заказ ${id}`, back: paid ? COLORS.green.back : firstBack(entry.items),
    view: deal(fresh ? "Оплачено!" : `Заказ ${id}`, html`<nav class="menu"><a href="/orders">${icon("left")}Все заказы</a></nav>`, html`
      <section class="panel order-now">
        <h2>${!paid ? "Осталось оплатить" : fresh ? `Спасибо! Собираем заказ ${id}` : "Собираем ваш заказ"}</h2>
        ${way(entry, paid)}
        ${!paid && html`<a class="button wide" href="/pay/${id}">Оплатить ${money(entry.total)}</a>`}
      </section>
      <section class="panel order-now"><h2>Доставка</h2>
        <dl class="specs">${Object.entries(facts).map(([key, value]) => html`<div><dt>${key}</dt><dd>${value}</dd></div>`)}</dl>
        <p>Нужно что-то изменить? <a href="/contacts">Напишите нам</a></p></section>
      ${entry.payments.length > 0 && html`<section class="panel order-now"><h2>Платежи</h2>
        <ul class="payments">${entry.payments.map((item) => html`<li>Карта •• ${item.last4}<span>${item.result}</span></li>`)}</ul></section>`}`, html`
      <div class="bill intro"><div class="panel"><h2>Состав</h2>${lines(entry.items)}${sums(entry)}
        ${paid && html`<button type="button" class="button light wide" data-repeat>Повторить заказ</button>`}</div></div>`),
    mount(root) {
      const view = openBox(root, entry.items);
      if (fresh) view?.state("party");
      root.querySelector("[data-repeat]")?.addEventListener("click", () => repeat(entry));
      return { store() {
        if (!paid && order(+id)?.status === "paid") go(`/order/${id}`, true); // оплатили в другой вкладке
        if (!order(+id)) go("/orders", true); // вышли из аккаунта
      } };
    },
  };
}
