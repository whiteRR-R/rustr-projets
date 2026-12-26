// Страница товара.
import { COLORS, PRODUCTS, category, photo, product } from "./data.js";
import { DETAILS, detailPhoto } from "./details.js";
import { DELIVERY } from "./rules.js";
import { addReview, addToCart, limitOf, reviews, stockOf, user } from "./store.js";
import { calm, mountViewer } from "./viewer.js";
import { arrival, bindForm, grid, heart, html, icon, money, toast } from "./ui.js";

const VIEWS = [["Спереди", 0, 0], ["Сбоку", 1.35, 0], ["Сзади", Math.PI, 0], ["Сверху", 0, 0.75]];
const stars = (rating) => html`<span class="stars" role="img" aria-label="Оценка ${rating} из 5" style="--rating:${rating}"></span>`;
const average = (list) => Math.round((list.reduce((sum, item) => sum + item.rating, 0) / list.length) * 10) / 10;

function drawReviews(id) {
  const list = reviews(id), person = user();
  const mine = person && list.some((item) => item.mine);
  return html`
    <div class="reviews-side"><h2>Отзывы</h2>
      ${list.length ? html`<p class="score"><b>${average(list).toLocaleString("ru-RU")}</b>${stars(average(list))}</p>` : html`<p>Пока никто не написал. Ваш отзыв будет первым.</p>`}
      ${!person ? html`<a class="button light" href="/login?next=/product/${id}">Войти и написать</a>` : mine ? html`<p>Спасибо, ваш отзыв опубликован.</p>` : html`
        <form class="form">
          <fieldset class="rate"><legend>Ваша оценка</legend>
            ${[5, 4, 3, 2, 1].map((value) => html`<input type="radio" name="rating" id="rate-${value}" value="${value}"><label for="rate-${value}" title="${value} из 5"><span>${value} из 5</span></label>`)}</fieldset>
          <div class="field"><label for="review">Что понравилось, а что нет</label>
            <textarea id="review" name="review" rows="4" maxlength="500" aria-describedby="review-error"></textarea>
            <span class="error" id="review-error"></span></div>
          <p class="error" role="alert"></p>
          <button type="submit" class="button">Опубликовать</button>
        </form>`}
    </div>
    <ul class="reviews-list">${list.map((item) => html`<li><div><b>${item.name}</b>${stars(item.rating)}</div>
      <p>${item.text}</p><small>${new Date(item.date).toLocaleDateString("ru-RU", { dateStyle: "long" })}</small></li>`)}</ul>`;
}

export function productPage([id], query) {
  const item = product(id);
  if (!item) return null;
  const { parts, box } = DETAILS[id];
  const left = stockOf(id);
  const near = PRODUCTS.filter((entry) => entry !== item).toSorted((a, b) => (b.category === item.category) - (a.category === item.category));
  let color = item.colors.includes(query.get("color")) ? query.get("color") : item.colors[0];
  return {
    title: item.name,
    back: COLORS[color].back,
    view: html`
      <section class="product">
        <a class="crumbs" href="/catalog?category=${item.category}" aria-label="Назад в раздел «${category(item.category).name}»">${icon("left")}${category(item.category).name}</a>
        <div class="look">
          <h1>${item.name}</h1>
          <div class="scene"></div>
          <div class="pins">${parts.map(({ title }, i) => html`<button type="button" class="away" data-pin="${i}" aria-label="${title}">${i + 1}</button>`)}</div>
          <div class="hint" role="status"></div>
          <div class="views" role="group" aria-label="Ракурс">
            ${VIEWS.map(([name], i) => html`<button type="button" data-view="${i}" aria-pressed="false">${name}</button>`)}
            ${id === "headphones" && html`<label class="apart">Разобрать<input type="range" min="0" max="100" value="0"></label>`}
          </div>
        </div>
        <div class="panel">
          <p class="note">${item.note}</p>
          <a class="to-reviews" href="#reviews"></a>
          <div class="colors" role="group" aria-label="Цвет">
            ${item.colors.map((name) => html`<button type="button" data-paint="${name}" style="--tile:${COLORS[name].back}">
              <img src="${photo(id, name)}" width="640" height="640" alt=""><span>${COLORS[name].name}</span></button>`)}
          </div>
          <p class="cost">${money(item.price)}</p>
          ${left ? html`<div class="buy">
            <div class="stepper"><button type="button" data-less aria-label="Меньше">−</button><output aria-label="Количество">1</output><button type="button" data-more aria-label="Больше">+</button></div>
            ${heart(id)}
            <button type="button" class="button wide" data-buy>В корзину</button></div>`
            : html`<div class="buy"><button type="button" class="button" disabled>Закончился</button>${heart(id)}</div>`}
          <p class="error" role="alert"></p>
          ${left > 0 && html`<ul class="facts">
            <li>${icon("check")} ${left <= 5 ? `Осталось ${left} шт.` : "Есть на складе"}</li>
            <li>${icon("check")} В Астане ${arrival(1)}, ${item.price >= DELIVERY.freeFrom ? "бесплатно" : money(DELIVERY.price)}</li>
            <li>${icon("check")} Возврат 14 дней</li></ul>`}
        </div>
      </section>
      <div class="sheet">
        <section class="block"><p class="lead">${item.text}</p>
          <ul class="parts">${parts.map(({ title, text }, i) => html`<li><img data-part="${i}" src="${detailPhoto(id, color, i)}" width="640" height="640" alt="" loading="lazy">
            <div><h3>${title}</h3><p>${text}</p>
              <button type="button" class="on-model" data-pin="${i}"><b>${i + 1}</b>Показать на модели</button></div></li>`)}</ul></section>
        <section class="block facts-grid">
          <div><h2>Характеристики</h2><dl class="specs">${Object.entries(item.specs).map(([name, value]) => html`<div><dt>${name}</dt><dd>${value}</dd></div>`)}</dl></div>
          <div class="box"><h2>В коробке</h2><ul>${box.map((name) => html`<li>${name}</li>`)}</ul></div>
        </section>
        <section class="block reviews" id="reviews">${drawReviews(id)}</section>
        <section class="block"><h2>Посмотрите ещё</h2>${grid(near.slice(0, 3))}</section>
      </div>
      ${left > 0 && html`<div class="quick" inert><img src="${photo(id, color)}" width="640" height="640" alt="">
        <span><b>${item.name}</b><small data-color-name></small></span><strong>${money(item.price)}</strong>
        <button type="button" class="button" data-buy>В корзину</button></div>`}`,
    mount(root) {
      const one = (selector) => root.querySelector(selector);
      const scene = one(".scene"), output = one(".stepper output"), quick = one(".quick"), apart = one(".apart input");
      const view = mountViewer(scene, { near: 0.86, sway: true });
      view?.show(id, COLORS[color].paint, item.name);
      if (view) view.pin([...root.querySelectorAll(".pins button")], parts.map((part) => part.shot));
      else for (const node of root.querySelectorAll(".views, .pins, .on-model")) node.remove();

      const press = (index) => {
        for (const node of root.querySelectorAll("[data-view]")) node.setAttribute("aria-pressed", node.dataset.view === index);
      };
      const hint = one(".hint");
      const openPart = (index) => {
        for (const node of root.querySelectorAll(".pins button")) node.classList.toggle("active", node.dataset.pin === index);
        const part = parts[index];
        hint.innerHTML = part ? html`<h3>${part.title}</h3><p>${part.text}</p>
          <button type="button" class="round" data-close aria-label="Показать товар целиком">${icon("close")}</button>` : "";
        one(".look").classList.toggle("close-up", Boolean(part));
        view?.focus(index, part?.shot);
      };
      const paint = () => {
        document.body.style.setProperty("--back", COLORS[color].back);
        for (const node of root.querySelectorAll("[data-paint]")) node.setAttribute("aria-pressed", node.dataset.paint === color);
        for (const node of root.querySelectorAll("[data-part]")) node.src = detailPhoto(id, color, node.dataset.part);
        if (quick) {
          quick.querySelector("img").src = photo(id, color);
          quick.querySelector("small").textContent = COLORS[color].name;
        }
        if (view) view.paint(COLORS[color].paint);
        else scene.innerHTML = html`<img src="${photo(id, color)}" width="640" height="640" alt="${item.name}">`;
      };
      const drawLink = () => {
        const list = reviews(id);
        one(".to-reviews").innerHTML = list.length ? html`${stars(average(list))} Отзывы: ${list.length}` : html`Отзывов пока нет`;
      };
      const bindReview = () => {
        const form = one(".reviews form");
        form?.addEventListener("input", () => { form.querySelector("[role=alert]").textContent = ""; });
        if (form) bindForm(form, async ({ rating, review }) => {
          if (!rating) throw new Error("Поставьте оценку от 1 до 5.");
          await addReview(id, +rating, review);
          toast(html`Отзыв опубликован`);
        });
      };
      paint();
      drawLink();
      bindReview();

      apart?.addEventListener("input", () => { openPart(); view.apart(apart.value / 100); press(); });
      scene.addEventListener("pointerdown", () => { openPart(); press(); });
      root.addEventListener("click", async ({ target }) => {
        const dot = target.closest("[data-paint]"), side = target.closest("[data-view]")?.dataset.view;
        const step = target.closest("[data-more]") ? 1 : target.closest("[data-less]") ? -1 : 0;
        if (dot) {
          color = dot.dataset.paint;
          history.replaceState(null, "", `?color=${color}`);
          paint();
        }
        const pin = target.closest("[data-pin]");
        if ((side || pin) && apart) { apart.value = 0; view.apart(0); }
        if (pin) {
          press();
          openPart(pin.dataset.pin);
          if (pin.matches(".on-model")) scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" });
        }
        if (target.closest("[data-close]")) {
          openPart();
          view.look(-0.3, 0);
        }
        if (side) {
          openPart();
          view.look(...VIEWS[side].slice(1));
          press(side);
        }
        if (step) output.textContent = Math.min(Math.max(+output.textContent + step, 1), limitOf(id));
        if (target.closest("[data-buy]")) {
          one(".panel [role=alert]").textContent = "";
          try {
            await addToCart(id, color, +output.textContent);
            toast(html`${item.name} в корзине <a href="/cart">Открыть корзину</a>`);
          } catch (error) {
            one(".panel [role=alert]").textContent = error.message;
            if (target.closest(".quick")) toast(html`${error.message}`);
          }
        }
      });
      // Нижняя панель появляется, когда основная кнопка ушла вверх за экран
      if (quick) new IntersectionObserver(([entry]) => {
        quick.classList.toggle("on", !entry.isIntersecting);
        quick.inert = entry.isIntersecting;
      }, { rootMargin: "0px 0px 100000px" }).observe(one(".buy"));

      let count = reviews(id).length;
      return { store() {
        if (reviews(id).length === count) return;
        count = reviews(id).length;
        one(".reviews").innerHTML = drawReviews(id);
        drawLink();
        bindReview();
      } };
    },
  };
}
