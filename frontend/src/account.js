// Вход, регистрация и профиль.
import { COLORS, photo, product } from "./data.js";
import { CITIES, validate } from "./rules.js";
import { favorites, login, logout, orders, register, saveProfile, user } from "./store.js";
import { deal, picks, splitAddress } from "./checkout.js";
import { menu } from "./orders.js";
import { bindForm, field, go, html, icon, toast } from "./ui.js";
import { calm, mountViewer } from "./viewer.js";

// Возвращаем только на страницы этого сайта
const nextPage = (query) => /^\/(?![/\\])/.test(query.get("next") ?? "") ? query.get("next") : "/account";
const tail = (query) => query.has("next") ? `?next=${encodeURIComponent(nextPage(query))}` : "";

// Вход, регистрация и новый пароль: одна карточка, поля меняются без перехода
const MODES = {
  "/login": { tab: "Вход", title: "С возвращением", text: "Войдите, чтобы увидеть свои заказы.", action: "Войти", fields: ["email", "password"] },
  "/register": { tab: "Регистрация", title: "Создайте аккаунт", text: "Все ваши заказы соберутся в одном месте.", action: "Создать аккаунт", fields: ["name", "email", "password"] },
  "/reset": { title: "Новый пароль", text: "Введите email от аккаунта, и мы отправим на него ссылку.", action: "Отправить ссылку", fields: ["email"] },
};
const SHOWCASE = [["speaker", "red"], ["headphones", "cream"], ["camera", "brown"], ["radio", "peach"], ["laptop", "blue"]];
const SEND = {
  "/login": login,
  "/register": register,
  "/reset": () => { throw new Error("Письма пока не отправляются."); },
};

const gate = (start) => (_, query) => {
  if (user() && start !== "/reset") return { redirect: nextPage(query) };
  const back = nextPage(query);
  const lead = (mode) => mode === "/reset" || !query.has("next") ? MODES[mode].text
    : back.startsWith("/checkout") ? "После входа вернём вас к оформлению заказа." : "После входа вернём вас туда, где вы остановились.";
  return {
    title: MODES[start].tab ?? MODES[start].title, back: COLORS[SHOWCASE[0][1]].back,
    view: html`<section class="gate"><div class="gate-card">
      <div class="showcase"><div class="scene"></div>
        <div class="showcase-bar"><p data-caption></p><div class="spots" role="group" aria-label="Товар на витрине">
          ${SHOWCASE.map(([id], i) => html`<button type="button" data-spot="${i}" aria-label="${product(id).name}"></button>`)}</div></div></div>
      <div class="gate-side">
        <nav class="switch" aria-label="Вход или регистрация">${["/login", "/register"].map((path) => html`<a href="${path}${tail(query)}" data-mode="${path}">${MODES[path].tab}</a>`)}</nav>
        <form>
          <div class="gate-title"><h1></h1><p data-lead></p></div>
          <div class="fold" data-fold="name"><div>${field("name", "Как вас зовут", { autocomplete: "name", maxlength: 50, placeholder: "Айжан" })}</div></div>
          <div class="fold" data-fold="email"><div>${field("email", "Email", { type: "email", autocomplete: "email", maxlength: 254, placeholder: "name@example.com" })}
            <button type="button" class="known" data-known hidden>Войти с этим email</button></div></div>
          <div class="fold" data-fold="password"><div>${field("password", "Пароль", { type: "password", maxlength: 100 })}
            <button type="button" class="eye" aria-label="Показать пароль" aria-pressed="false">${icon("eye")}</button>
            <a class="forgot" href="/reset${tail(query)}" data-mode="/reset">Забыли пароль?</a>
            <small class="pass-note" role="status"></small></div></div>
          <p class="error" role="alert"></p>
          <button type="submit" class="button wide"></button>
          <a class="return-link" href="/login${tail(query)}" data-mode="/login">Вернуться ко входу</a>
        </form></div></div></section>`,
    mount(root) {
      const one = (selector) => root.querySelector(selector);
      const form = one("form"), button = one("[type=submit]"), alert = one("form > [role=alert]"), known = one("[data-known]"), eye = one(".eye"), note = one(".pass-note");
      const { name, email, password } = form.elements;
      const inputs = { name, email, password };
      let mode = start, sending = false, caps = false;

      /* Витрина */
      const view = mountViewer(one(".scene"), { near: 0.92, lift: 0.03 });
      let spot = 0;
      const show = (index) => {
        spot = index;
        const [id, color] = SHOWCASE[index], item = product(id);
        view?.show(id, COLORS[color].paint, item.name);
        if (!view) one(".scene").innerHTML = html`<img src="${photo(id, color)}" width="640" height="640" alt="${item.name}">`;
        document.body.style.setProperty("--back", COLORS[color].back);
        one("[data-caption]").innerHTML = html`<b>${item.name}</b> ${item.note}`;
        for (const dot of root.querySelectorAll("[data-spot]")) dot.setAttribute("aria-pressed", +dot.dataset.spot === index);
      };
      show(0);
      // Товары сменяются сами, пока человек не начал печатать или не выбрал товар
      const timer = calm ? 0 : setInterval(() => {
        if (!root.isConnected) return clearInterval(timer);
        if (!document.hidden) show((spot + 1) % SHOWCASE.length);
      }, 6000);
      one(".spots").addEventListener("click", ({ target }) => {
        if (!target.dataset.spot) return;
        clearInterval(timer);
        show(+target.dataset.spot);
      });

      /* Форма */
      const showError = bindForm(form, async (values) => {
        sending = true;
        try {
          await SEND[mode](values);
        } catch (error) {
          sending = false;
          known.hidden = !error.fields?.email;
          throw error;
        }
        button.classList.add("ready");
        button.innerHTML = html`${icon("check")}Здравствуйте, ${user().name.split(" ")[0]}!`;
        if (!calm) await new Promise((done) => setTimeout(done, 900));
        // За это время человек мог уйти на другую страницу
        if (root.isConnected) go(back, true);
      });
      const drawNote = () => {
        const rest = 8 - password.value.length;
        note.textContent = caps ? "Включён Caps Lock" : mode !== "/register" ? "" : rest === 8 ? "Не меньше 8 символов" : rest > 0 ? `Осталось символов: ${rest}` : "Длина подходит";
        note.classList.toggle("enough", !caps && rest <= 0);
      };
      const good = (input) => input.classList.toggle("good", Boolean(input.value) && !validate({ [input.name]: input.value.trim() })[input.name]);
      const reveal = (on) => {
        password.type = on ? "text" : "password";
        eye.setAttribute("aria-pressed", on);
        eye.innerHTML = icon(on ? "hidden" : "eye");
      };
      const change = (next, first) => {
        mode = next;
        const { tab, title, action, fields } = MODES[mode];
        document.title = `${tab ?? title} — Растр`;
        one("h1").textContent = title;
        one("[data-lead]").textContent = lead(mode);
        button.textContent = action;
        alert.textContent = "";
        known.hidden = true;
        for (const [key, input] of Object.entries(inputs)) {
          const on = fields.includes(key);
          input.disabled = !on; // спрятанное поле не отправляется и не проверяется
          one(`[data-fold=${key}]`).classList.toggle("off", !on);
          showError(key);
        }
        password.autocomplete = mode === "/register" ? "new-password" : "current-password";
        reveal(false);
        drawNote();
        form.dataset.mode = mode.slice(1);
        one(".switch").dataset.active = mode.slice(1);
        for (const link of root.querySelectorAll(".switch a")) link.toggleAttribute("aria-current", link.dataset.mode === mode);
        if (!first) {
          history.replaceState(null, "", `${mode}${tail(query)}`);
          if (!calm) one(".gate-title").animate([{ opacity: 0, translate: "0 8px" }, {}], { duration: 260, easing: "ease-out" });
        }
        // На телефоне курсор не ставим: клавиатура закрыла бы полэкрана
        if (matchMedia("(pointer: fine)").matches) requestAnimationFrame(() => {
          const input = fields.map((key) => inputs[key]).find((entry) => !entry.value) ?? inputs[fields.at(-1)];
          if (root.isConnected) input.focus({ preventScroll: true });
        });
      };
      change(start, true);

      root.addEventListener("click", (event) => {
        const link = event.target.closest("a[data-mode]");
        if (!link || event.ctrlKey || event.metaKey || event.shiftKey) return;
        event.preventDefault();
        event.stopPropagation(); // иначе сайт откроет страницу заново и поля очистятся
        if (!sending && link.dataset.mode !== mode) change(link.dataset.mode);
      });
      known.addEventListener("click", () => change("/login"));
      eye.addEventListener("mousedown", (event) => event.preventDefault()); // курсор остаётся в поле
      eye.addEventListener("click", () => reveal(password.type === "password"));
      form.addEventListener("input", ({ target }) => {
        clearInterval(timer);
        alert.textContent = "";
        if (target === email) known.hidden = true;
        if (target === password) drawNote(); else good(target);
      });
      // Ошибку показываем, когда поле заполнено и человек перешёл дальше
      form.addEventListener("focusout", ({ target }) => {
        if (!target.name || !target.value || target.disabled || target === password && mode === "/login") return;
        const value = target === password ? target.value : target.value.trim();
        const error = validate({ [target.name]: value })[target.name];
        if (error) showError(target.name, error);
        if (target !== password) good(target);
      });
      for (const type of ["keydown", "keyup"]) password.addEventListener(type, (event) => {
        caps = event.getModifierState?.("CapsLock") ?? false;
        drawNote();
      });
      password.addEventListener("blur", () => { caps = false; drawNote(); });
      // Вошли в другой вкладке
      return { store() { if (!sending && mode !== "/reset" && user()) go(back, true); } };
    },
  };
};
export const loginPage = gate("/login");
export const registerPage = gate("/register");
export const resetPage = gate("/reset");

export function accountPage() {
  const person = user();
  if (!person) return { redirect: "/login?next=/account" };
  const home = splitAddress(person.address);
  const list = orders(), last = list[0];
  return {
    title: "Профиль", back: COLORS.cream.back,
    view: deal(person.name.split(" ")[0], menu("/account"), html`
      <form class="panel form profile">
        <div><h2>Данные для доставки</h2><p>Подставим их, когда будете оформлять заказ.</p></div>
        <div class="pair">
          ${field("name", "Имя и фамилия", { value: person.name, autocomplete: "name", maxlength: 50 })}
          ${field("phone", "Телефон", { value: person.phone, type: "tel", autocomplete: "tel", placeholder: "+7 700 123 45 67", maxlength: 20 })}</div>
        ${picks("city", "Город", CITIES.map((city) => city.name), home.city)}
        ${field("address", "Улица, дом, квартира", { value: home.street, autocomplete: "street-address", placeholder: "улица Достык, 5, кв. 12", maxlength: 180 })}
        <p class="error" role="alert"></p>
        <button type="submit" class="button wide">Сохранить</button>
      </form>`, html`
      <div class="bill intro"><div class="panel"><div><h2>Аккаунт</h2><p class="mail">${person.email}</p></div>
        <ul class="rows">
          <li><a href="/orders"><span>${icon("bag")}</span><div>Заказы<small>${last ? last.status === "paid" ? `Собираем заказ ${last.id}` : `Заказ ${last.id} ждёт оплаты` : "Пока не было"}</small></div><b>${list.length}</b>${icon("right")}</a></li>
          <li><a href="/favorites"><span>${icon("heart")}</span><div>Избранное<small>Можно купить всё сразу</small></div><b>${favorites().length}</b>${icon("right")}</a></li>
          <li><a href="/contacts"><span>${icon("user")}</span><div>Помощь<small>Вопросы по заказу и возврату</small></div>${icon("right")}</a></li>
          ${person.admin && html`<li><a href="/admin"><span>${icon("check")}</span><div>Мониторинг<small>Результаты автотестов</small></div>${icon("right")}</a></li>`}</ul>
        <button type="button" class="button light wide" data-logout>Выйти</button></div></div>`),
    mount(root) {
      const form = root.querySelector("form"), button = form.querySelector("[type=submit]");
      const view = mountViewer(root.querySelector(".scene"), { near: 0.68, lift: -0.02, sway: true });
      view?.show("van", COLORS.yellow.paint, "Фургон доставки");
      const optional = ["phone", "address"];
      const showError = bindForm(form, async ({ name, phone, city, address }) => {
        const { street } = splitAddress(address);
        await saveProfile({ name, phone, address: street && `${city}, ${street}` });
        root.querySelector("h1").textContent = name.split(" ")[0];
        view?.state("go");
        button.classList.add("ready");
        button.innerHTML = html`${icon("check")}Сохранено`;
      }, optional);
      form.addEventListener("input", () => {
        button.classList.remove("ready");
        button.textContent = "Сохранить";
      });
      form.addEventListener("focusout", ({ target }) => {
        if (target.type === "radio" || !target.name || !target.value) return;
        const error = validate({ [target.name]: target.value.trim() })[target.name];
        if (error) showError(target.name, error);
      });
      root.querySelector("[data-logout]").addEventListener("click", () => logout().catch((error) => toast(html`${error.message}`)));
      return { store() { if (!user()) go("/", true); } };
    },
  };
}
