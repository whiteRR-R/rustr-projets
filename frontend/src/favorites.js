// Избранное: список с выбором цвета, 3D-сердце с этими товарами и покупка всего сразу.
import { COLORS, PRODUCTS, product } from "./data.js";
import { DELIVERY } from "./rules.js";
import { put } from "./shop.js";
import { addToCart, cart, favorites, stockOf, toggleFavorite } from "./store.js";
import { mountViewer } from "./viewer.js";
import { empty, goods, grid, html, icon, money, readSums, recount, swatches, thumb, toast } from "./ui.js";

const tint = new Map(); // выбранный цвет товара, пока открыт сайт

function load() {
  const inCart = cart().items;
  const items = favorites().map((id) => {
    const color = tint.get(id) ?? product(id).colors[0];
    return { ...product(id), color, left: stockOf(id), taken: inCart.some((line) => line.id === id && line.color === color) };
  });
  const ready = items.filter((item) => item.left);
  return { items, ready, wanted: ready.filter((item) => !item.taken), sum: ready.reduce((sum, item) => sum + item.price, 0) };
}
const onStand = ({ items }) => items.map(({ id, color }) => [id, COLORS[color].paint]).slice(0, 5);
const backOf = ({ items }) => COLORS[items[0]?.color ?? "red"].back;

const drawList = ({ items }) => items.length ? html`<ul class="panel likes">${items.map((item) => html`<li data-like="${item.id}">
    <a class="pic" href="/product/${item.id}?color=${item.color}" tabindex="-1" aria-hidden="true">${thumb(item.id, item.color)}</a>
    <div><a href="/product/${item.id}?color=${item.color}">${item.name}</a><small>${item.note}</small>${swatches(item, item.color, "data-tint")}</div>
    <b>${money(item.price)}</b>
    ${!item.left ? html`<span class="gone">Закончился</span>` : item.taken ? html`<a class="button taken" href="/cart">${icon("check")}В корзине</a>`
      : html`<button type="button" class="button light" data-take>В корзину</button>`}
    <button type="button" class="plain" data-drop aria-label="${item.name}: убрать из избранного">${icon("close")}</button></li>`)}</ul>`
  : html`<div class="panel">${empty("Здесь пока пусто", "Нажмите на сердечко у товара, и он появится на этой странице.", "/catalog", "Открыть каталог")}</div>`;

const drawBill = ({ items, ready, wanted, sum }) => items.length > 0 && html`<div class="panel">
  <h2>${goods(items.length)}</h2>
  <ul class="facts">
    <li>${icon("check")} <span>В наличии: <b>${ready.length} из ${items.length}</b></span></li>
    ${sum >= DELIVERY.freeFrom && html`<li>${icon("truck")} Если взять всё, доставим бесплатно</li>`}</ul>
  ${ready.length > 0 && html`<dl class="sums"><div class="total"><dt>Всё вместе</dt><dd data-sum="total" data-value="${sum}">${money(sum)}</dd></div></dl>
    ${wanted.length ? html`<button type="button" class="button wide" data-all>${wanted.length === ready.length ? "Сложить всё в корзину" : `Добавить ещё ${goods(wanted.length)}`}</button>`
      : html`<a class="button wide" href="/cart">Открыть корзину${icon("right")}</a>`}`}</div>`;

function drawMore({ items }) {
  const kinds = new Set(items.map((item) => item.category));
  const rest = PRODUCTS.filter((item) => stockOf(item.id) && !items.some(({ id }) => id === item.id))
    .toSorted((a, b) => kinds.has(b.category) - kinds.has(a.category));
  return rest.length > 0 && html`<h2>${items.length ? "Ещё из этих разделов" : "С чего начать"}</h2>${grid(rest.slice(0, 3))}`;
}

export function favoritesPage() {
  let now = load();
  return {
    title: "Избранное", back: backOf(now),
    view: html`<section class="deal wishes">
        <div class="deal-main"><div class="deal-head"><h1>Избранное</h1></div><div data-list>${drawList(now)}</div></div>
        <aside><div class="scene"></div><div class="bill intro" data-bill>${drawBill(now)}</div></aside></section>
      <div class="sheet"><section class="block" data-more-goods>${drawMore(now)}</section></div>`,
    mount(root) {
      const one = (selector) => root.querySelector(selector);
      const view = mountViewer(one(".scene"), { near: 0.78, lift: -0.02, sway: true });
      view?.show("wish", COLORS.red.paint, "Сердце с избранными товарами", 1, onStand(now));
      const redraw = () => {
        const stood = String(onStand(now)), bill = one("[data-bill]"), old = readSums(bill);
        now = load();
        bill.classList.remove("intro");
        one("[data-list]").innerHTML = drawList(now);
        bill.innerHTML = drawBill(now) || "";
        recount(bill, old);
        document.body.style.setProperty("--back", backOf(now));
        if (String(onStand(now)) !== stood) view?.refill(onStand(now));
      };
      root.addEventListener("click", async ({ target }) => {
        // Сердечко в подсказках запоминает цвет, выбранный на карточке
        const card = target.closest("[data-card]");
        if (card && target.closest("[data-favorite]")) tint.set(card.dataset.card, card.dataset.color);
        if (target.closest("[data-all]")) {
          let added = 0, problem = "";
          for (const { id, color, name } of now.wanted) {
            try { await addToCart(id, color); added++; } catch (error) { problem = `${name}: ${error.message}`; }
          }
          toast(problem ? html`${problem}` : html`${goods(added)} в корзине <a href="/cart">Открыть корзину</a>`);
          one("[data-bill] .button")?.focus();
        }
        const id = target.closest("[data-like]")?.dataset.like;
        if (!id) return;
        const dot = target.closest("[data-tint]");
        if (dot) {
          tint.set(id, dot.dataset.tint);
          redraw();
          one(`[data-like=${id}] [data-tint=${dot.dataset.tint}]`).focus();
        }
        if (target.closest("[data-take]")) {
          await put(product(id), now.items.find((item) => item.id === id).color);
          one(`[data-like=${id}] .button`)?.focus();
        }
        if (target.closest("[data-drop]")) {
          try { await toggleFavorite(id); } catch (error) { return toast(html`${error.message}`); }
          toast(html`${product(id).name}: убрали из избранного <button type="button">Вернуть</button>`);
          document.querySelector("#toast button").onclick = () => {
            document.getElementById("toast").classList.remove("on");
            if (!favorites().includes(id)) toggleFavorite(id).catch((error) => toast(html`${error.message}`));
          };
        }
      });
      return { store() {
        const before = String(favorites()) === String(now.items.map((item) => item.id));
        redraw();
        if (!before) one("[data-more-goods]").innerHTML = drawMore(now) || "";
      } };
    },
  };
}
