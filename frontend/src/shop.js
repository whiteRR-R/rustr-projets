// Витрина: главная и каталог.
import { CATEGORIES, COLORS, PRODUCTS, category, photo, product } from "./data.js";
import { DELIVERY, PROMO } from "./rules.js";
import { addToCart, stockOf } from "./store.js";
import { search } from "./nav.js";
import { mountViewer } from "./viewer.js";
import { empty, goods, grid, html, icon, money, swatches, toast } from "./ui.js";

const setBack = (color) => document.body.style.setProperty("--back", color);
const still = (item, color) => html`<img src="${photo(item.id, color)}" width="640" height="640" alt="${item.name}">`;

/** Кладёт товар в корзину и сообщает результат. */
export async function put(item, color) {
  try {
    await addToCart(item.id, color);
    toast(html`${item.name} в корзине <a href="/cart">Открыть корзину</a>`);
  } catch (error) {
    toast(html`${error.message}`);
  }
}

export function home() {
  const HERO = ["speaker", "headphones", "turntable", "camera", "radio", "laptop"].map(product);
  let index = 0, color = HERO[0].colors[0];
  return {
    title: "Яркие вещи для дома и работы",
    back: COLORS[color].back,
    view: html`
      <section class="hero" aria-label="Главные товары">
        <h1 data-name></h1>
        <div class="scene"></div>
        <button type="button" class="round big prev" data-step="-1" aria-label="Предыдущий товар">${icon("left")}</button>
        <button type="button" class="round big next" data-step="1" aria-label="Следующий товар">${icon("right")}</button>
        <div class="bar"></div>
      </section>
      <div class="sheet">
        <section class="block">
          <h2>Для чего ищете?</h2>
          <div class="places">${CATEGORIES.map((entry) => html`
            <a href="/catalog?category=${entry.id}" style="--tile:${COLORS[entry.color].back}">
              <span>${entry.name}</span><img src="${photo(entry.cover, entry.color)}" width="640" height="640" alt="" loading="lazy">
            </a>`)}</div>
        </section>
        <section class="block">
          <div class="head"><h2>Соберите свой стол</h2><a href="/catalog">Все ${PRODUCTS.length} товаров</a></div>
          ${grid(["keyboard", "lamp", "mouse", "phone", "watch", "headphones"].map(product))}
        </section>
        <section class="block offer">
          <h2>Скидка ${PROMO.percent}% на большой заказ</h2>
          <p>Соберите корзину от ${money(PROMO.from)} и введите промокод <b>${PROMO.code}</b>.</p>
          <a class="button light" href="/catalog">Выбрать товары</a>
        </section>
      </div>`,
    mount(root) {
      const hero = root.querySelector(".hero"), scene = root.querySelector(".scene");
      const bar = root.querySelector(".bar"), name = root.querySelector("[data-name]");
      const view = mountViewer(scene, { lift: 0.03 });
      const paint = () => {
        const item = HERO[index];
        setBack(COLORS[color].back);
        bar.innerHTML = html`<a href="/product/${item.id}?color=${color}"><strong>${item.name}</strong><span>${item.note}</span></a>
          ${swatches(item, color, "data-paint")}<b>${money(item.price)}</b>
          <button type="button" class="button" data-buy>В корзину</button>`;
        if (!view) scene.innerHTML = still(item, color);
      };
      const show = (step) => {
        index = (index + step + HERO.length) % HERO.length;
        const item = HERO[index];
        color = item.colors[0];
        name.textContent = item.name;
        name.style.setProperty("--len", Math.max(item.name.length, 7));
        view?.show(item.id, COLORS[color].paint, item.name, step || 1);
        paint();
      };
      hero.addEventListener("click", ({ target }) => {
        const step = target.closest("[data-step]"), dot = target.closest("[data-paint]");
        if (step) show(+step.dataset.step);
        if (dot) {
          color = dot.dataset.paint;
          view?.paint(COLORS[color].paint);
          paint();
          bar.querySelector(`[data-paint=${color}]`).focus();
        }
        if (target.closest("[data-buy]")) put(HERO[index], color);
      });
      hero.addEventListener("keydown", (event) => {
        if (event.key === "ArrowLeft") show(-1);
        if (event.key === "ArrowRight") show(1);
      });
      show(0);
    },
  };
}

const SORTS = {
  popular: ["Сначала популярные", () => 0],
  cheap: ["Сначала дешёвые", (a, b) => a.price - b.price],
  rich: ["Сначала дорогие", (a, b) => b.price - a.price],
};
const top = () => Math.ceil(Math.max(...PRODUCTS.map((item) => item.price)) / 10000) * 10000;

export function catalog(_, query) {
  const TOP = top();
  const known = (name, list) => Object.hasOwn(list, query.get(name) ?? "") ? query.get(name) : "";
  const text = query.get("q") ?? "";
  const state = {
    category: category(query.get("category"))?.id ?? "",
    sort: known("sort", SORTS) || "popular",
    max: Math.min(+query.get("max") || TOP, TOP),
    color: known("color", COLORS),
    stock: query.has("stock"),
  };
  const back = () => COLORS[state.color || category(state.category)?.color || "black"].back;
  const heading = () => text ? `«${text}»` : category(state.category)?.name ?? "Все товары";
  const check = (on) => on && "checked";
  return {
    title: heading(),
    back: back(),
    view: html`
      <div class="page-head"><h1>${heading()}</h1></div>
      <div class="sheet catalog">
        <form class="filters">
          <fieldset class="pills"><legend>Раздел</legend>
            ${[{ id: "", name: "Все" }, ...CATEGORIES].map((entry) => html`<label><input type="radio" name="category" value="${entry.id}" ${check(entry.id === state.category)}><span>${entry.name}</span></label>`)}
          </fieldset>
          <fieldset class="dots"><legend>Цвет</legend>
            <label title="Любой"><input type="radio" name="color" value="" aria-label="Любой" ${check(!state.color)}><span class="any"></span></label>
            ${Object.entries(COLORS).map(([id, entry]) => html`<label title="${entry.name}"><input type="radio" name="color" value="${id}" aria-label="${entry.name}" ${check(id === state.color)}><span style="--paint:${entry.paint}"></span></label>`)}
          </fieldset>
          <label class="price">Цена до <output></output>
            <input type="range" name="max" min="30000" max="${TOP}" step="10000" value="${state.max}"></label>
          <label class="check"><input type="checkbox" name="stock" ${check(state.stock)}> Только в наличии</label>
        </form>
        <div>
          <div class="found-head"><p role="status"></p>
            <select name="sort" aria-label="Порядок">${Object.entries(SORTS).map(([id, [label]]) => html`<option value="${id}" ${id === state.sort && "selected"}>${label}</option>`)}</select></div>
          <div class="results"></div>
        </div>
      </div>`,
    mount(root) {
      const form = root.querySelector(".filters"), select = root.querySelector("select");
      const draw = () => {
        const items = (text ? search(text) : PRODUCTS).filter((item) =>
          (!state.category || item.category === state.category) && (!state.color || item.colors.includes(state.color)) &&
          item.price <= state.max && (!state.stock || stockOf(item.id))).toSorted(SORTS[state.sort][1]);
        root.querySelector("[role=status]").textContent = goods(items.length);
        root.querySelector(".results").innerHTML = items.length ? grid(items)
          : empty("Ничего не нашлось", "Поднимите цену или уберите часть фильтров.", "/catalog", "Сбросить фильтры");
        // Показываем товары сразу в выбранном цвете
        if (state.color) for (const dot of root.querySelectorAll(`[data-swatch=${state.color}]`)) dot.click();
        root.querySelector("h1").textContent = heading();
        root.querySelector("output").textContent = money(state.max);
        setBack(back());
      };
      const change = () => {
        const data = new FormData(form);
        Object.assign(state, { category: data.get("category"), color: data.get("color"), max: +data.get("max"), stock: data.has("stock"), sort: select.value });
        const url = new URLSearchParams();
        if (text) url.set("q", text);
        if (state.category) url.set("category", state.category);
        if (state.color) url.set("color", state.color);
        if (state.max < TOP) url.set("max", state.max);
        if (state.stock) url.set("stock", "1");
        if (state.sort !== "popular") url.set("sort", state.sort);
        history.replaceState(null, "", `/catalog${url.size ? `?${url}` : ""}`);
        draw();
      };
      form.addEventListener("submit", (event) => event.preventDefault());
      form.addEventListener("input", change);
      select.addEventListener("change", change);
      draw();
    },
  };
}

export const missing = () => ({
  title: "Страница не найдена", back: COLORS.peach.back,
  view: html`<div class="page-head"><h1>404</h1></div><div class="sheet">${empty("Такой страницы нет", "Возможно, в адресе опечатка или заказ сделан из другого аккаунта.", "/catalog", "Открыть каталог")}</div>`,
});
