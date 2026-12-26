// Шапка с каталогом и поиском, подвал.
import { CATEGORIES, COLORS, PRODUCTS, category, photo } from "./data.js";
import { cart, favorites, user } from "./store.js";
import { go, html, icon, money } from "./ui.js";

const nav = document.getElementById("nav");
export let closeNav = () => {};

export function drawNav() {
  nav.innerHTML = html`
    <a class="logo" href="/">Растр</a>
    <button type="button" class="plain burger" data-burger aria-expanded="false" aria-controls="nav" aria-label="Меню">${icon("menu")}</button>
    <nav class="links" aria-label="Главное меню">
      <button type="button" class="plain" data-mega aria-expanded="false" aria-controls="mega">Каталог ${icon("down")}</button>
      <a href="/delivery">Доставка</a>
      <a href="/contacts">Контакты</a>
    </nav>
    <form class="search" role="search">
      ${icon("search")}
      <input type="search" name="q" placeholder="Найти товар" aria-label="Найти товар" autocomplete="off" maxlength="60">
      <div class="found" hidden></div>
    </form>
    <div class="tools">
      <a href="/favorites" data-tool="favorites">${icon("heart")}<span>Избранное</span><b hidden></b></a>
      <a href="/login" data-tool="user">${icon("user")}<span>Войти</span></a>
    </div>
    <a class="cart-link" href="/cart">${icon("bag")}<b data-count>0</b></a>
    <div class="mega" id="mega" hidden>
      ${CATEGORIES.map((entry) => html`<a href="/catalog?category=${entry.id}" style="--tile:${COLORS[entry.color].back}">
        <img src="${photo(entry.cover, entry.color)}" width="640" height="640" alt="">
        <strong>${entry.name}</strong>
        <span>${PRODUCTS.filter((item) => item.category === entry.id).map((item) => item.name).join(", ")}</span>
      </a>`)}
      <a class="all" href="/catalog">Все товары</a>
    </div>`;

  const mega = nav.querySelector(".mega");
  const megaButton = nav.querySelector("[data-mega]");
  const burger = nav.querySelector("[data-burger]");
  const form = nav.querySelector(".search");
  const found = nav.querySelector(".found");
  const input = form.elements.q;

  const setMega = (open) => { mega.hidden = !open; megaButton.setAttribute("aria-expanded", open); };
  const setMenu = (open) => {
    nav.classList.toggle("open", open);
    burger.setAttribute("aria-expanded", open);
    burger.innerHTML = icon(open ? "close" : "menu");
    if (!open) setMega(false);
  };
  const close = () => { setMenu(false); found.hidden = true; };
  closeNav = () => { close(); input.value = ""; };

  megaButton.addEventListener("click", () => { found.hidden = true; setMega(mega.hidden); });
  burger.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  document.addEventListener("click", (event) => {
    // composedPath: нажатая иконка могла уже смениться на другую
    const path = event.composedPath();
    if (!path.includes(nav)) close();
    else if (!path.includes(mega) && !path.includes(megaButton)) setMega(false);
  });
  nav.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (!mega.hidden) megaButton.focus();
    close();
  });

  input.addEventListener("input", () => {
    const items = search(input.value).slice(0, 4);
    setMega(false);
    found.hidden = !input.value.trim();
    found.innerHTML = items.length ? html`${items.map((item) => html`<a href="/product/${item.id}">
      <img src="${photo(item.id, item.colors[0])}" width="640" height="640" alt="" style="background:${COLORS[item.colors[0]].back}">
      <span>${item.name}</span><strong>${money(item.price)}</strong></a>`)}` : html`<p>Ничего не нашли. Попробуйте «звук» или «камера».</p>`;
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = input.value.trim();
    go(text ? `/catalog?q=${encodeURIComponent(text)}` : "/catalog");
  });
  updateNav();
}

export function updateNav() {
  const { count } = cart();
  const liked = favorites().length;
  const person = user();
  nav.querySelector("[data-count]").textContent = count;
  nav.querySelector(".cart-link").setAttribute("aria-label", `Корзина, товаров: ${count}`);
  const badge = nav.querySelector("[data-tool=favorites] b");
  badge.textContent = liked;
  badge.hidden = !liked;
  const account = nav.querySelector("[data-tool=user]");
  account.href = person ? "/account" : "/login";
  account.querySelector("span").textContent = person ? person.name.split(" ")[0] : "Войти";
  account.setAttribute("aria-label", person ? `Профиль, ${person.name}` : "Войти");
}

const plain = (text) => text.toLowerCase().replaceAll("ё", "е");
export function search(text) {
  const words = plain(text).split(/\s+/).filter(Boolean);
  return PRODUCTS.filter((item) => {
    const all = plain(`${item.name} ${item.note} ${category(item.category).name}`);
    return words.every((word) => all.includes(word));
  });
}

export function drawFooter() {
  document.getElementById("footer").innerHTML = html`
    <p class="logo">Растр</p>
    <nav aria-label="Каталог">${CATEGORIES.map((entry) => html`<a href="/catalog?category=${entry.id}">${entry.name}</a>`)}</nav>
    <nav aria-label="Покупателям"><a href="/delivery">Доставка и возврат</a><a href="/orders">Мои заказы</a><a href="/favorites">Избранное</a><a href="/contacts">Контакты</a></nav>
    <p>Учебный проект. Товары придуманы, деньги не списываются.</p>`;
}
