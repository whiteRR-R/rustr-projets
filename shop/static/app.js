"use strict";
document.documentElement.classList.add("js");

const $ = (selector, root = document) => root.querySelector(selector);
const money = (value) => String(value).replace(/\B(?=(\d{3})+$)/g, "\u00a0") + "\u00a0₸";

async function api(method, url, data) {
  let response;
  let result;
  try {
    response = await fetch(url, {
      method,
      headers: { "Content-Type": "application/json" },
      body: data ? JSON.stringify(data) : undefined,
    });
    result = await response.json();
  } catch {
    throw new Error("Нет связи с магазином. Проверьте подключение и повторите.");
  }
  if (!response.ok) throw Object.assign(new Error(result.error), { fields: result.fields, status: response.status });
  return result;
}

function say(text, bad = false) {
  const message = $("[data-message]");
  message.textContent = text;
  message.classList.toggle("bad", bad);
}

function showCart(cart) {
  $("[data-cart-count]").textContent = cart.count;
  for (const cell of document.querySelectorAll("[data-sum]")) {
    const key = cell.dataset.sum;
    cell.textContent = key === "delivery" && !cart.delivery ? "Бесплатно" : money(cart[key]);
  }
  const discount = $("[data-discount-row]");
  if (discount) discount.hidden = !cart.discount;
  const promo = $("[data-promo]");
  if (promo) promo.hidden = cart.discount > 0;
  const free = $("[data-free]");
  if (free) {
    const left = cart.to_free_delivery;
    $("p", free).textContent = left ? `До бесплатной доставки ${money(left)}` : "Доставка бесплатная";
    $("progress", free).value = Number(free.dataset.from) - left;
  }
}

function showErrors(form, fields = {}) {
  for (const input of form.querySelectorAll(".field input")) {
    const text = fields[input.name] ?? "";
    input.setAttribute("aria-invalid", String(Boolean(text)));
    $(`#${input.name}-error`).textContent = text;
  }
  $("[aria-invalid=true]", form)?.focus();
}

/* Кнопки − и + меняют поле так же, как ввод с клавиатуры. */
for (const stepper of document.querySelectorAll("[data-stepper]")) {
  const input = $("input", stepper);
  stepper.addEventListener("click", (event) => {
    const step = Number(event.target.dataset.step);
    if (!step) return;
    const next = Number(input.value) + step;
    if (next < Number(input.min) || next > Number(input.max)) return;
    input.value = String(next);
    input.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

/* Часы на первом экране показывают настоящее время. */
if ($("[data-hand]")) {
  const turn = (hand, angle) =>
    $(`[data-hand=${hand}]`).setAttribute("transform", `rotate(${angle} 200 200)`);
  const tick = () => {
    const now = new Date();
    const minutes = now.getMinutes() + now.getSeconds() / 60;
    turn("hour", (now.getHours() % 12) * 30 + minutes / 2);
    turn("minute", minutes * 6);
    turn("second", now.getSeconds() * 6);
  };
  tick();
  setInterval(tick, 1000);
}

$("[data-filters]")?.addEventListener("change", (event) => event.currentTarget.requestSubmit());

$("[data-add]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $(".button", form);
  button.disabled = true;
  try {
    showCart(await api("POST", "/api/cart/items", {
      product_id: Number(form.dataset.add),
      quantity: Number($("input", form).value),
    }));
    say("Добавлено в корзину.");
  } catch (error) {
    say(error.message, true);
  } finally {
    button.disabled = false;
  }
});

for (const line of document.querySelectorAll("[data-line]")) {
  const url = `/api/cart/items/${line.dataset.line}`;
  const input = $("[data-quantity]", line);
  let saved = input.value;

  input.addEventListener("change", async () => {
    try {
      const cart = await api("PATCH", url, { quantity: Number(input.value) });
      const item = cart.items.find((entry) => entry.product_id === Number(line.dataset.line));
      saved = input.value = String(item.quantity);
      $("[data-line-sum]", line).textContent = money(item.sum);
      showCart(cart);
      say("");
    } catch (error) {
      input.value = saved;
      say(error.message, true);
    }
  });

  $("[data-remove]", line).addEventListener("click", async () => {
    try {
      const cart = await api("DELETE", url);
      if (!cart.items.length) return location.reload();
      line.remove();
      showCart(cart);
      say("Товар убран.");
    } catch (error) {
      say(error.message, true);
    }
  });
}

$("[data-promo]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    showCart(await api("POST", "/api/cart/promo", { code: $("#promo").value }));
    say("Скидка применена.");
  } catch (error) {
    say(error.message, true);
  }
});

$("[data-form]")?.addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = $(".button", form);
  button.disabled = true;
  try {
    const order = await api("POST", form.dataset.form, Object.fromEntries(new FormData(form)));
    location.assign(order.url);
  } catch (error) {
    button.disabled = false;
    say(error.message, true);
    showErrors(form, error.fields);
  }
});

/* Оплата */
const payment = $("[data-payment]");
if (payment) {
  const form = $("[data-pay]");
  const { number, expiry, cvc } = form.elements;
  const card = $("[data-card]");
  const button = $(".button", form);
  const progress = $("[data-progress]");
  const url = `/api/orders/${payment.dataset.payment}`;

  const drawCard = () => {
    const digits = number.value.replace(/\D/g, "").slice(0, 16);
    number.value = digits.replace(/(.{4})(?=.)/g, "$1 ");
    const date = expiry.value.replace(/\D/g, "").slice(0, 4);
    expiry.value = date.length > 2 ? `${date.slice(0, 2)}/${date.slice(2)}` : date;
    cvc.value = cvc.value.replace(/\D/g, "").slice(0, 3);
    $("[data-card-number]").textContent = digits.padEnd(16, "0").replace(/(.{4})(?=.)/g, "$1 ");
    $("[data-card-expiry]").textContent = expiry.value || "ММ/ГГ";
    $("[data-card-cvc]").textContent = cvc.value || "CVC";
  };

  /* step: 0 — оплаты нет, 2 — ждём банк, 3 — оплачено */
  const showStep = (step) => {
    progress.hidden = step === 0;
    [...progress.children].forEach((item, index) => {
      item.className = index + 1 < step || step === 3 ? "done" : index + 1 === step ? "now" : "";
    });
    button.disabled = step > 0;
  };

  const paid = () => {
    showStep(3);
    setTimeout(() => location.assign(`/orders/${payment.dataset.payment}`), 900);
  };

  /* Оплату мог начать другой запрос: ждём, чем она закончится. */
  const watch = async (message = "") => {
    const order = await api("GET", url);
    if (order.status === "paid") return paid();
    if (order.status === "processing") {
      showStep(2);
      return setTimeout(() => watch(order.payments.at(-1).id), 500);
    }
    showStep(0);
    /* После ожидания показываем ответ банка, иначе — исходную ошибку. */
    const finished = order.payments.find((item) => item.id === message);
    say(finished ? finished.reason : message, true);
  };

  form.addEventListener("input", drawCard);
  cvc.addEventListener("focus", () => card.classList.add("turned"));
  cvc.addEventListener("blur", () => card.classList.remove("turned"));

  for (const test of document.querySelectorAll("[data-test-card]")) {
    test.addEventListener("click", () => {
      number.value = test.dataset.testCard;
      expiry.value = "1230";
      cvc.value = "123";
      drawCard();
      showErrors(form);
      say("");
    });
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    say("");
    showErrors(form);
    /* Шаг показываем, только когда сервер подтвердил, что товар отложен. */
    const check = setInterval(async () => {
      const order = await api("GET", url).catch(() => null);
      if (order?.status === "processing" && button.disabled) showStep(2);
    }, 400);
    try {
      await api("POST", `${url}/payment`, Object.fromEntries(new FormData(form)));
      clearInterval(check);
      paid();
    } catch (error) {
      clearInterval(check);
      showStep(0);
      say(error.message, true);
      showErrors(form, error.fields);
      if (error.status === 409) watch(error.message);
    }
  });

  if (payment.dataset.status === "processing") watch();
}
