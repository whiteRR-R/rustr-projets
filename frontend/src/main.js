import "@fontsource-variable/golos-text";
import "@fontsource-variable/unbounded";
import { COLORS, photo, product } from "./data.js";
import { refresh, toggleFavorite } from "./store.js";
import { empty, html, toast } from "./ui.js";
import { closeNav, drawFooter, drawNav, updateNav } from "./nav.js";
import * as shop from "./shop.js";
import { productPage } from "./product.js";
import { favoritesPage } from "./favorites.js";
import * as info from "./info.js";
import * as buy from "./checkout.js";
import { orderPage, ordersPage } from "./orders.js";
import * as account from "./account.js";
import { adminPage } from "./admin.js";

const ROUTES = [
  [/^\/$/, shop.home],
  [/^\/catalog$/, shop.catalog],
  [/^\/product\/([\w-]+)$/, productPage],
  [/^\/favorites$/, favoritesPage],
  [/^\/delivery$/, info.delivery],
  [/^\/contacts$/, info.contacts],
  [/^\/cart$/, buy.cartPage],
  [/^\/checkout$/, buy.checkout],
  [/^\/pay\/(\d+)$/, buy.payment],
  [/^\/order\/(\d+)$/, orderPage],
  [/^\/login$/, account.loginPage],
  [/^\/register$/, account.registerPage],
  [/^\/reset$/, account.resetPage],
  [/^\/account$/, account.accountPage],
  [/^\/orders$/, ordersPage],
  [/^\/admin$/, adminPage],
];

const main = document.getElementById("main");
let current = null;

/** Страница: { title, back, view, mount } или { redirect }, или null, если её нет. */
function render() {
  const path = location.pathname.replace(/(.)\/$/, "$1");
  const query = new URLSearchParams(location.search);
  const route = ROUTES.find(([pattern]) => pattern.test(path));
  const page = route?.[1](route[0].exec(path).slice(1), query) ?? shop.missing();
  if (page.redirect) return move(page.redirect, true);
  document.title = `${page.title} — Растр`;
  document.body.style.setProperty("--back", page.back);
  // Новый узел на каждую страницу: старые обработчики уходят вместе с ним
  const root = document.createElement("div");
  root.className = "page";
  root.innerHTML = page.view;
  main.replaceChildren(root);
  current = page.mount?.(root) ?? null;
  closeNav();
}
function move(url, replace) {
  history[replace ? "replaceState" : "pushState"](null, "", url);
  render();
  scrollTo(0, 0);
  main.focus({ preventScroll: true });
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}

addEventListener("go", (event) => move(event.detail.url, event.detail.replace));
addEventListener("popstate", render);

document.addEventListener("click", async (event) => {
  const { target } = event;
  const link = target.closest("a[href]");
  if (link) {
    const plain = event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
    if (!plain || link.target || link.origin !== location.origin || link.getAttribute("href").startsWith("#")) return;
    event.preventDefault();
    document.getElementById("toast").classList.remove("on");
    return move(link.href);
  }
  const id = target.closest("[data-favorite]")?.dataset.favorite;
  if (id) {
    try {
      const on = await toggleFavorite(id);
      for (const node of document.querySelectorAll(`[data-favorite=${id}]`)) node.setAttribute("aria-pressed", on);
    } catch (error) { toast(html`${error.message}`); }
    return;
  }
  const card = target.closest("[data-card]");
  if (!card) return;
  const item = product(card.dataset.card);
  const dot = target.closest("[data-swatch]");
  if (dot) {
    const color = dot.dataset.swatch;
    card.dataset.color = color;
    card.style.setProperty("--tile", COLORS[color].back);
    card.querySelector("img").src = photo(item.id, color);
    card.querySelector("h3 a").href = `/product/${item.id}?color=${color}`;
    for (const node of card.querySelectorAll("[data-swatch]")) node.setAttribute("aria-pressed", node === dot);
  } else if (target.closest("[data-add]")) {
    shop.put(item, card.dataset.color);
  }
});

try {
  await refresh();
  drawNav();
  addEventListener("store", () => { updateNav(); current?.store?.(); });
  drawFooter();
  render();
} catch (error) {
  main.innerHTML = empty("Магазин не отвечает", error.message, location.href, "Обновить страницу");
  main.querySelector("a").addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation(); // нужна настоящая перезагрузка, а не переход внутри сайта
    location.reload();
  });
}
