// Общие кирпичики страниц: безопасная разметка, иконки, карточка товара, формы.
import { COLORS, photo, product } from "./data.js";
import { validate } from "./rules.js";
import { favorites, stockOf } from "./store.js";
import { calm } from "./viewer.js";

class Markup {
  constructor(text) { this.text = text; }
  toString() { return this.text; }
}
const SPECIAL = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const print = (value) => {
  if (value instanceof Markup) return value.text;
  if (Array.isArray(value)) return value.map(print).join("");
  return value == null || value === false ? "" : String(value).replace(/[&<>"']/g, (char) => SPECIAL[char]);
};
/** Шаблон, который сам экранирует всё подставленное. */
export const html = (strings, ...values) =>
  new Markup(strings.reduce((text, part, i) => text + print(values[i - 1]) + part));

/** Переход на другую страницу без перезагрузки. */
export const go = (url, replace = false) => dispatchEvent(new CustomEvent("go", { detail: { url, replace } }));

export const money = (value) => `${value.toLocaleString("ru-RU")}\u00a0₸`;
export function goods(count) {
  const tens = count % 100, ones = count % 10;
  const word = tens > 10 && tens < 20 ? "товаров" : ones === 1 ? "товар" : ones > 1 && ones < 5 ? "товара" : "товаров";
  return `${count} ${word}`;
}

export const arrival = (days) => new Date(Date.now() + days * 864e5).toLocaleDateString("ru-RU", { day: "numeric", month: "long" });

const PATHS = {
  search: "M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14Zm5 12 5 5",
  heart: "M12 20S3.5 15 3.5 9A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8.5 2c0 6-8.5 11-8.5 11Z",
  user: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8ZM4 21c.5-4 3.5-6 8-6s7.5 2 8 6",
  bag: "M5 8h14l1 13H4L5 8Zm3 2V7a4 4 0 0 1 8 0v3",
  menu: "M4 8h16M4 16h16",
  close: "M6 6l12 12M18 6 6 18",
  down: "m7 10 5 5 5-5",
  left: "m14 6-6 6 6 6",
  right: "m10 6 6 6-6 6",
  plus: "M12 5v14M5 12h14",
  truck: "M2 6h12v11H2zM14 10h4l4 4v3h-8zM6.5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4ZM17.5 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z",
  eye: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z",
  hidden: "M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6ZM4 4l16 16",
  check: "m5 13 5 5 9-11",
};
export const icon = (name) => html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${PATHS[name]}"/></svg>`;

export const swatches = (item, active, attribute = "data-swatch") => html`
  <div class="swatches" role="group" aria-label="Цвет">
    ${item.colors.map((color) => html`<button type="button" ${attribute}="${color}" style="--paint:${COLORS[color].paint}"
      aria-label="${COLORS[color].name}" title="${COLORS[color].name}" aria-pressed="${color === active}"></button>`)}
  </div>`;

export const heart = (id) => html`<button type="button" class="round heart" data-favorite="${id}"
  aria-pressed="${String(favorites().includes(id))}" aria-label="${product(id).name}: в избранное">${icon("heart")}</button>`;

export function card(item) {
  const color = item.colors[0];
  return html`<li class="card" data-card="${item.id}" data-color="${color}" style="--tile:${COLORS[color].back}">
    <img src="${photo(item.id, color)}" width="640" height="640" alt="" loading="lazy">
    ${heart(item.id)}
    <div class="card-text">
      <h3><a href="/product/${item.id}?color=${color}">${item.name}</a></h3>
      <p>${item.note}</p>
      ${swatches(item, color)}
    </div>
    <div class="card-buy">
      <strong>${money(item.price)}</strong>
      ${stockOf(item.id) ? html`<button type="button" class="round dark" data-add aria-label="${item.name}: в корзину">${icon("plus")}</button>`
        : html`<span class="gone">Закончился</span>`}
    </div>
  </li>`;
}
export const grid = (items) => html`<ul class="grid">${items.map(card)}</ul>`;

export const thumb = (id, color) => html`<span class="thumb" style="--tile:${COLORS[color].back}">
  <img src="${photo(id, color)}" width="640" height="640" alt=""></span>`;

export const sums = ({ subtotal, discount, delivery, total }) => html`
  <dl class="sums">
    <div><dt>Товары</dt><dd data-sum="goods" data-value="${subtotal}">${money(subtotal)}</dd></div>
    ${discount > 0 && html`<div><dt>Скидка</dt><dd data-sum="discount" data-value="${-discount}">−${money(discount)}</dd></div>`}
    <div><dt>Доставка</dt><dd data-sum="delivery" data-value="${delivery}">${delivery ? money(delivery) : "Бесплатно"}</dd></div>
    <div class="total"><dt>Итого</dt><dd data-total data-sum="total" data-value="${total}">${money(total)}</dd></div>
  </dl>`;

export const readSums = (box) => Object.fromEntries([...box.querySelectorAll("[data-sum]")].map((node) => [node.dataset.sum, +node.dataset.value]));
/** Суммы после перерисовки плавно идут от прежних значений к новым. */
export function recount(box, old) {
  if (calm) return;
  for (const node of box.querySelectorAll("[data-sum]")) {
    const end = +node.dataset.value, start = old[node.dataset.sum] ?? 0;
    if (start === end) continue;
    node.parentNode.classList.add(node.dataset.sum in old ? "changed" : "fresh");
    if (!end || !start && node.dataset.sum === "delivery") continue; // «Бесплатно» не число
    const begin = performance.now(), text = node.textContent;
    const tick = (time) => {
      if (!node.isConnected) return;
      const done = Math.min(Math.max(time - begin, 0) / 650, 1);
      const value = Math.round(start + (end - start) * (1 - (1 - done) ** 3));
      node.textContent = done === 1 ? text : `${value < 0 ? "−" : ""}${money(Math.abs(value))}`;
      if (done < 1) requestAnimationFrame(tick);
    };
    tick(begin);
  }
}

export const empty = (title, text, href, action) => html`
  <div class="empty"><h2>${title}</h2><p>${text}</p><a class="button" href="${href}">${action}</a></div>`;

/* Формы */
export const field = (name, label, { value = "", type = "text", hint, ...rest } = {}) => html`
  <div class="field">
    <label for="${name}">${label}</label>
    <input id="${name}" name="${name}" type="${type}" value="${value}" aria-describedby="${name}-error"
      ${Object.entries(rest).map(([key, text]) => html` ${key}="${text}"`)}>
    ${hint && html`<small>${hint}</small>`}
    <span class="error" id="${name}-error"></span>
  </div>`;

/** Проверяет и отправляет форму. Возвращает функцию, которая показывает ошибку у поля. */
export function bindForm(form, submit, optional = []) {
  const alert = form.querySelector("[role=alert]");
  const button = form.querySelector("[type=submit]");
  const show = (name, text = "") => {
    const box = form.querySelector(`#${name}-error`);
    if (!box) return;
    form.elements[name].setAttribute("aria-invalid", Boolean(text));
    box.textContent = text;
  };
  const showAll = (errors) => {
    for (const [name, text] of Object.entries(errors)) show(name, text);
    form.elements[Object.keys(errors)[0]].focus();
  };
  form.noValidate = true;
  form.addEventListener("input", (event) => event.target.name && show(event.target.name));
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    alert.textContent = "";
    // Пробелы в пароле значимы, в остальных полях лишние убираем
    const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, key === "password" ? value : value.trim()]));
    const errors = validate(values, optional);
    if (Object.keys(errors).length) return showAll(errors);
    button.disabled = true;
    try {
      await submit(values);
    } catch (error) {
      if (error.fields) showAll(error.fields);
      else alert.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  return show;
}

let timer;
export function toast(content) {
  const box = document.getElementById("toast");
  box.innerHTML = content;
  box.classList.add("on");
  clearTimeout(timer);
  timer = setTimeout(() => box.classList.remove("on"), 3500);
}
