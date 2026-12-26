// Покупка: корзина, оформление, оплата.
import { COLORS, PRODUCTS, product } from "./data.js";
import { CITIES, DELIVERY, HOURS, PROMO, TEST_CARDS } from "./rules.js";
import { addToCart, applyPromo, cart, createOrder, limitOf, order, pay, removeFromCart, setQuantity, stockOf, user } from "./store.js";
import { calm, mountViewer } from "./viewer.js";
import { arrival, bindForm, empty, field, go, goods, grid, html, icon, money, readSums, recount, sums, thumb, toast } from "./ui.js";

export const firstBack = (items) => COLORS[items[0]?.color ?? "yellow"].back;
const byFour = (digits) => digits.replace(/(.{4})(?=.)/g, "$1 ");

const steps = (active) => html`<ol class="steps" aria-label="Шаги покупки">
  ${["Корзина", "Доставка", "Оплата"].map((name, i) => html`<li ${i === active && html`aria-current="step"`} class="${i < active && "done"}">
    ${i < active && icon("check")}${i === 0 && active === 1 ? html`<a href="/cart">${name}</a>` : name}</li>`)}</ol>`;
export const lines = (items) => html`<ul class="mini">${items.map((line) => html`<li>${thumb(line.id, line.color)}
  <span>${line.name}<small>${COLORS[line.color].name}, ${line.quantity} шт.</small></span><b>${money(line.sum)}</b></li>`)}</ul>`;

// Что лежит в 3D-коробке: каждая штука отдельно
export const inBox = (items) => items.flatMap(({ id, color, quantity }) => Array(quantity).fill([id, COLORS[color].paint])).slice(0, 5);
export const deal = (title, head, main, side) => html`
  <section class="deal">
    <div class="deal-main"><div class="deal-head"><h1>${title}</h1>${head}</div>${main}</div>
    <aside><div class="scene"></div>${side}</aside>
  </section>`;
export function openBox(root, items) {
  const view = mountViewer(root.querySelector(".scene"), { near: 0.74, lift: -0.04, sway: true });
  view?.show("parcel", "#fff", "Коробка для вашего заказа", 1, inBox(items));
  return view;
}

function drawLines({ items }) {
  if (!items.length) return html`<div class="panel">${empty("В корзине пусто", "Коробка готова, осталось её наполнить.", "/catalog", "Открыть каталог")}</div>`;
  return html`<ul class="panel lines">${items.map((line) => {
    const full = line.quantity >= limitOf(line.id);
    return html`<li data-line="${line.id}" data-color="${line.color}">
      ${thumb(line.id, line.color)}
      <div><a href="/product/${line.id}?color=${line.color}">${line.name}</a><small>${COLORS[line.color].name}, ${money(line.price)}</small>
        ${full && html`<small class="last">Больше добавить нельзя</small>`}</div>
      <div class="stepper"><button type="button" data-less aria-label="${line.name}: меньше" ${line.quantity === 1 && "disabled"}>−</button>
        <output>${line.quantity}</output><button type="button" data-more aria-label="${line.name}: больше" ${full && "disabled"}>+</button></div>
      <b>${money(line.sum)}</b>
      <button type="button" class="plain" data-remove aria-label="${line.name}: удалить">${icon("close")}</button>
    </li>`;
  })}</ul>`;
}
const drawSum = (now) => now.items.length > 0 && html`<div class="panel">
  <h2>${goods(now.count)}</h2>
  <div class="free ${!now.toFree && "done"}"><p>${now.toFree ? html`До бесплатной доставки <b>${money(now.toFree)}</b>` : "Доставим бесплатно"}</p>
    <div class="track" role="progressbar" aria-label="До бесплатной доставки" aria-valuemin="0" aria-valuemax="${DELIVERY.freeFrom}" aria-valuenow="${DELIVERY.freeFrom - now.toFree}"
      style="--part:${1 - now.toFree / DELIVERY.freeFrom}"><i></i><span>${icon(now.toFree ? "truck" : "check")}</span></div></div>
  ${now.discount ? html`<p class="applied">${icon("check")} Промокод ${PROMO.code} действует</p>`
    : html`<form class="promo"><label for="promo">Промокод</label><div><input id="promo" name="promo" autocomplete="off" maxlength="20"><button>Применить</button></div></form>`}
  <p class="error" role="alert"></p>
  ${sums(now)}
  <a class="button wide" href="/checkout">Оформить заказ${icon("right")}</a></div>`;
const part = (box) => box.querySelector(".track")?.style.getPropertyValue("--part") ?? "0";
/** Полоска доставки едет от прежнего места к новому. */
function ride(box, from) {
  const track = box.querySelector(".track");
  if (!track || calm) return;
  const to = part(box);
  track.style.setProperty("--part", from);
  track.getBoundingClientRect(); // браузер запоминает начало движения
  track.style.setProperty("--part", to);
  if (from !== to) track.classList.add("moving");
}
/** Перерисовывает итог: суммы пересчитываются на глазах, изменившиеся строки подсвечиваются. */
function redrawSum(box, now) {
  const old = readSums(box);
  const from = part(box);
  box.innerHTML = drawSum(now) || "";
  if (calm) return;
  ride(box, from);
  recount(box, old);
}
function drawMore({ items, toFree }) {
  const rest = PRODUCTS.filter((item) => stockOf(item.id) && !items.some((line) => line.id === item.id)).toSorted((a, b) => a.price - b.price);
  // С запасом на скидку по промокоду: обещание должно выполниться
  const enough = items.length && toFree ? rest.filter((item) => item.price * (1 - PROMO.percent / 100) >= toFree) : [];
  const list = enough.length >= 3 ? enough : rest;
  return list.length > 0 && html`<h2>${items.length ? "Добавьте к заказу" : "С чего начать"}</h2>
    ${list === enough && html`<p class="lead">С любым из этих товаров доставка станет бесплатной.</p>`}${grid(list.slice(0, 3))}`;
}

export function cartPage() {
  const now = cart();
  return {
    title: "Корзина",
    back: firstBack(now.items),
    view: html`${deal("Корзина", steps(0), html`<div data-lines>${drawLines(now)}</div>`, html`<div class="bill intro" data-bill>${drawSum(now)}</div>`)}
      <div class="sheet"><section class="block" data-more-goods>${drawMore(now)}</section></div>`,
    mount(root) {
      const one = (selector) => root.querySelector(selector);
      const box = one(".deal");
      const view = openBox(root, now.items);
      ride(one("[data-bill]"), "0");
      let packed = String(inBox(now.items));
      const say = (error) => { (one("[role=alert]") ?? {}).textContent = error.message; };
      const act = async ({ target }) => {
        const line = target.closest("[data-line]");
        const action = ["less", "more", "remove"].find((name) => target.closest(`[data-${name}]`));
        if (!line || !action) return;
        const { line: id, color } = line.dataset;
        // Пока ждали очереди, количество могло измениться
        const quantity = cart().items.find((entry) => entry.id === id && entry.color === color)?.quantity;
        if (!quantity || !root.isConnected) return;
        try {
          if (action === "remove") {
            await removeFromCart(id, color);
            toast(html`${product(id).name}: удалили из корзины <button type="button">Вернуть</button>`);
            document.querySelector("#toast button").onclick = async () => {
              document.getElementById("toast").classList.remove("on");
              try { await addToCart(id, color, quantity); } catch (error) { toast(html`${error.message}`); }
            };
          } else if (action === "more" || quantity > 1) await setQuantity(id, color, quantity + (action === "more" ? 1 : -1));
          // Разметка обновилась, возвращаем фокус на ту же кнопку
          one(`[data-line=${id}][data-color=${color}] [data-${action}]`)?.focus();
        } catch (error) { say(error); }
      };
      // Быстрые нажатия выполняются друг за другом, ни одно не теряется
      let turn = Promise.resolve();
      box.addEventListener("click", (event) => { turn = turn.then(() => act(event)); });
      box.addEventListener("submit", async (event) => {
        event.preventDefault();
        try { await applyPromo(event.target.elements.promo.value); } catch (error) { say(error); }
      });
      return { store() {
        const next = cart();
        one("[data-bill]").classList.remove("intro");
        one("[data-lines]").innerHTML = drawLines(next);
        redrawSum(one("[data-bill]"), next);
        one("[data-more-goods]").innerHTML = drawMore(next) || "";
        document.body.style.setProperty("--back", firstBack(next.items));
        const fill = String(inBox(next.items));
        if (fill !== packed) view?.refill(inBox(next.items));
        packed = fill;
      } };
    },
  };
}

export const picks = (name, title, options, active = 0) => html`<fieldset class="picks"><legend>${title}</legend>
  ${options.map((text, i) => html`<input type="radio" name="${name}" id="${name}-${i}" value="${text}" ${i === active && "checked"}><label for="${name}-${i}">${text}</label>`)}</fieldset>`;
/** Делит адрес на город из списка и остальное. */
export function splitAddress(text = "") {
  const city = CITIES.findIndex(({ name }) => text.toLowerCase().startsWith(`${name.toLowerCase()},`));
  return city < 0 ? { city: 0, street: text } : { city, street: text.slice(CITIES[city].name.length + 1).trim() };
}

export function checkout() {
  const now = cart();
  if (!now.items.length) return { redirect: "/cart" };
  const person = user() ?? {};
  const home = splitAddress(person.address);
  return {
    title: "Оформление", back: firstBack(now.items),
    view: deal("Оформление", steps(1), html`
      <form class="panel form">
        ${!person.email && html`<p class="tip">Есть аккаунт? <a href="/login?next=/checkout">Войдите</a>, и мы заполним поля за вас.</p>`}
        <h2>Куда привезти</h2>
        ${picks("city", "Город", CITIES.map(({ name }) => name), home.city)}
        ${field("address", "Улица, дом, квартира", { value: home.street, autocomplete: "street-address", maxlength: 200 })}
        <h2>Когда удобно</h2>
        <div data-days></div>
        ${picks("time", "Время", HOURS)}
        <h2>Кто получит</h2>
        ${field("name", "Имя и фамилия", { value: person.name, autocomplete: "name", maxlength: 50 })}
        <div class="pair">
          ${field("phone", "Телефон", { value: person.phone, type: "tel", autocomplete: "tel", placeholder: "+7 700 123 45 67", maxlength: 20 })}
          ${field("email", "Email", { value: person.email, type: "email", autocomplete: "email", placeholder: "name@example.com", maxlength: 254 })}
        </div>
        ${field("comment", "Комментарий курьеру", { hint: "Необязательно: домофон, этаж, где оставить машину.", maxlength: 200 })}
        <p class="error" role="alert"></p>
        <button type="submit" class="button wide">Перейти к оплате, ${money(now.total)}</button>
      </form>`, html`
      <div class="bill intro"><div class="panel"><div class="row"><h2>Ваш заказ</h2><a href="/cart">Изменить</a></div>${lines(now.items)}${sums(now)}
        <ul class="facts"><li>${icon("check")} <span>Привезём <b data-when></b></span></li><li>${icon("check")} Возврат 14 дней</li></ul></div></div>`),
    mount(root) {
      const form = root.querySelector("form"), days = root.querySelector("[data-days]");
      openBox(root, now.items);
      const when = () => `${form.elements.day.value}, ${form.elements.time.value}`;
      const drawDays = () => {
        const first = CITIES.find(({ name }) => name === form.elements.city.value).days;
        days.innerHTML = picks("day", "День", [0, 1, 2].map((shift) => arrival(first + shift)));
      };
      const paint = () => {
        const node = root.querySelector("[data-when]");
        node.textContent = when();
        if (!calm) node.animate([{ translate: "0 8px", opacity: 0 }, {}], { duration: 300, easing: "ease-out" });
      };
      form.addEventListener("change", ({ target }) => {
        if (target.name === "city") drawDays();
        paint();
      });
      drawDays();
      paint();
      bindForm(form, async ({ name, phone, email, city, address, comment }) => go(`/pay/${await createOrder({
        name, phone, email, address: `${city}, ${splitAddress(address).street}`, when: when(), comment })}`, true));
    },
  };
}

// После оплаты страница заказа один раз поздравляет покупателя
let justPaid = 0;
export function takePaid(id) {
  const fresh = justPaid === id;
  justPaid = 0;
  return fresh;
}
function toOrder(id) {
  justPaid = +id;
  go(`/order/${id}`, true);
}
const drawTries = ({ payments }) => payments.length > 0 && html`<h3>Попытки оплаты</h3>
  <ul class="payments">${payments.map((item) => html`<li>Карта •• ${item.last4}<span>${item.result}</span></li>`)}</ul>`;

export function payment([id]) {
  const entry = order(+id);
  if (!entry) return null;
  if (entry.status === "paid") return { redirect: `/order/${id}` };
  return {
    title: `Оплата заказа ${id}`, back: firstBack(entry.items),
    view: deal("Оплата", steps(2), html`
      <form class="panel form">
        <fieldset class="tests"><legend>Выберите тестовую карту или введите её номер</legend>
          ${TEST_CARDS.map((card) => html`<button type="button" data-card-number="${card.number}" aria-pressed="false"><b>${card.label}</b><small>${byFour(card.number)}</small></button>`)}</fieldset>
        <div class="pay">
          <div class="bank-card" aria-hidden="true">
            <div class="face"><span class="chip"></span><b>Тестовый банк</b>
              <p data-show="number"></p><p data-show="expiry"></p></div>
            <div class="face reverse"><i></i><p data-show="cvc"></p></div></div>
          <div class="form">
            ${field("number", "Номер карты", { inputmode: "numeric", autocomplete: "off", maxlength: 19, placeholder: "4242 4242 4242 4242" })}
            <div class="pair">${field("expiry", "Срок", { inputmode: "numeric", autocomplete: "off", maxlength: 5, placeholder: "ММ/ГГ" })}
              ${field("cvc", "CVC", { inputmode: "numeric", autocomplete: "off", maxlength: 3, placeholder: "123" })}</div>
          </div>
        </div>
        <p class="error" role="alert"></p>
        <button type="submit" class="button wide" data-pay><span>Оплатить ${money(entry.total)}</span></button>
        <small class="note-safe">Настоящую карту не вводите: магазин учебный, деньги не списываются.</small>
      </form>
      <section class="panel race">
        <div><h2>Проверка гонки</h2><p>Откройте этот заказ во второй вкладке и нажмите «Оплатить» в обеих сразу. Пройти должен только один платёж.</p>
          <a class="button light" href="/pay/${id}" target="_blank">Открыть вторую вкладку</a></div>
        <div data-tries>${drawTries(entry)}</div>
      </section>`, html`
      <div class="bill intro"><div class="panel"><h2>Заказ ${id}</h2>${lines(entry.items)}${sums(entry)}
        ${entry.customer.when && html`<ul class="facts"><li>${icon("check")} <span>Привезём <b>${entry.customer.when}</b></span></li></ul>`}</div></div>`),
    mount(root) {
      const form = root.querySelector("form"), card = root.querySelector(".bank-card"), button = root.querySelector("[data-pay]");
      const { number, expiry, cvc } = form.elements;
      const view = mountViewer(root.querySelector(".scene"), { near: 0.66, lift: -0.02, sway: true });
      view?.show("terminal", "#f7f6f3", "Терминал и банковская карта");
      let busy = false, shown = "";
      const show = () => {
        const digits = byFour(number.value.replace(/\s/g, "").padEnd(16, "•"));
        // Каждая новая цифра переворачивается на карте отдельно
        card.querySelector("[data-show=number]").replaceChildren(...[...digits].map((char, i) => {
          const node = document.createElement("span");
          node.textContent = char;
          if (shown && shown[i] !== char) node.className = "flip";
          node.style.animationDelay = `${i * 18}ms`;
          return node;
        }));
        shown = digits;
        card.querySelector("[data-show=expiry]").textContent = expiry.value || "ММ/ГГ";
        card.querySelector("[data-show=cvc]").textContent = cvc.value || "•••";
        for (const pick of form.querySelectorAll("[data-card-number]")) pick.setAttribute("aria-pressed", byFour(pick.dataset.cardNumber) === number.value);
      };
      show();
      form.addEventListener("input", ({ target }) => {
        const digits = target.value.replace(/\D/g, "");
        if (target === number) number.value = byFour(digits.slice(0, 16));
        if (target === expiry) expiry.value = digits.length > 2 ? `${digits.slice(0, 2)}/${digits.slice(2, 4)}` : digits;
        if (target === cvc) cvc.value = digits;
        card.classList.remove("no");
        view?.state("wait");
        show();
      });
      form.addEventListener("focusin", ({ target }) => card.classList.toggle("turned", target === cvc));
      form.querySelector(".tests").addEventListener("click", ({ target }) => {
        const pick = target.closest("[data-card-number]");
        if (!pick || busy) return;
        number.value = byFour(pick.dataset.cardNumber);
        expiry.value = `12/${(new Date().getFullYear() + 3) % 100}`;
        cvc.value = "123";
        for (const input of [number, expiry, cvc]) input.dispatchEvent(new Event("input", { bubbles: true }));
        form.querySelector("[role=alert]").textContent = "";
        button.focus();
      });
      const setBusy = (on) => {
        busy = on;
        button.firstElementChild.textContent = on ? "Банк проверяет карту…" : `Оплатить ${money(entry.total)}`;
        form.setAttribute("aria-busy", on);
        for (const input of [number, expiry, cvc]) input.readOnly = on;
        button.classList.toggle("paying", on);
        card.classList.toggle("busy", on);
      };
      bindForm(form, async (values) => {
        card.classList.remove("turned", "no");
        view?.state("busy");
        setBusy(true);
        try {
          await pay(+id, values);
          view?.state("paid");
          card.classList.remove("busy");
          card.classList.add("yes");
          button.classList.remove("paying");
          button.classList.add("paid");
          button.firstElementChild.textContent = "Оплачено";
          if (!calm) await new Promise((done) => setTimeout(done, 1300)); // показать чек
        } catch (error) {
          if (order(+id)?.status !== "paid") {
            if (root.isConnected) view?.state("declined");
            card.classList.add("no");
            setBusy(false);
            throw error;
          }
          toast(html`${error.message} Второй раз деньги не списали.`);
        }
        // Пока банк думал, человек мог уйти на другую страницу
        if (root.isConnected) toOrder(id);
      });
      return { store() {
        const now = order(+id);
        root.querySelector("[data-tries]").innerHTML = (now && drawTries(now)) || "";
        // Заказ оплатили в другой вкладке, пока эта просто открыта
        if (!busy && now?.status === "paid") toOrder(id);
      } };
    },
  };
}
