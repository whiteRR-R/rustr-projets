// Связь с сервером. Читают страницы сразу из памяти, а каждое изменение ждёт ответа сервера.
// Когда данные поменялись, сайт получает событие "store".
import { PRODUCTS, product } from "./data.js";
import { MAX_QUANTITY, totals } from "./rules.js";

const state = { user: null, cart: { items: [], count: 0, promo: false, ...totals(0, false) }, favorites: [], orders: [], messages: [], reviews: {} };
const tabs = new BroadcastChannel("rastr"); // другие вкладки этого браузера

export async function api(method, path, body) {
  let response, data;
  try {
    response = await fetch(`/api${path}`, { method, headers: body && { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
    data = response.status === 204 ? null : await response.json();
  } catch {
    throw new Error("Нет связи с сервером. Попробуйте ещё раз.");
  }
  if (response.ok) return data;
  const fields = Object.keys(data.fields).length ? data.fields : null;
  throw Object.assign(new Error(data.message), { fields, status: response.status });
}
const get = (path) => api("GET", path);

let last = "";
function announce() {
  const now = JSON.stringify([state, PRODUCTS]);
  if (now === last) return;
  last = now;
  dispatchEvent(new Event("store"));
}

// Сервер хранит телефон слитно, людям показываем с пробелами
const phone = (text) => text.replace(/^(\+7)(\d{3})(\d{3})(\d\d)(\d\d)$/, "$1 $2 $3 $4 $5");
const person = (entry) => entry && { ...entry, phone: phone(entry.phone) };

async function fetchAll() {
  // Первый ответ выдаёт гостю номер браузера, с ним пойдут остальные запросы
  const user = await get("/account");
  const opened = Object.keys(state.reviews);
  const [goods, cart, favorites, orders, payments, messages, ...reviews] = await Promise.all(
    ["/catalog/products", "/cart", "/favorites", "/orders", "/payments", "/messages", ...opened.map((id) => `/reviews/${id}`)].map(get));
  for (const item of goods) {
    const known = product(item.id);
    if (known) Object.assign(known, item);
    else PRODUCTS.push(item);
  }
  Object.assign(state, {
    user: person(user), cart, favorites, messages,
    orders: orders.map((order) => ({ ...order, customer: person(order.customer), payments: payments.filter((item) => item.order === order.id) })),
    reviews: Object.fromEntries(opened.map((id, i) => [id, reviews[i]])),
  });
}

// Изменения идут строго по очереди, иначе старый ответ мог бы затереть новый
let queue = Promise.resolve();
function inTurn(action) {
  const result = queue.then(action);
  queue = result.catch(() => {});
  return result;
}
export const refresh = () => inTurn(async () => { await fetchAll(); announce(); });
const quietly = () => refresh().catch(() => {}); // фоновое обновление: ошибку покажет следующее действие

const change = (action) => inTurn(async () => {
  try {
    const result = await action();
    tabs.postMessage("changed");
    return result;
  } catch (error) {
    // Отказ значит, что данные на экране устарели: остаток, вход или заказ уже другие
    if ([401, 404, 409].includes(error.status)) await fetchAll().catch(() => {});
    throw error;
  } finally {
    announce();
  }
});

tabs.onmessage = quietly;
addEventListener("visibilitychange", () => document.hidden || quietly());

/* Товары */
export const stockOf = (id) => product(id).stock;
export const limitOf = (id) => Math.min(stockOf(id), MAX_QUANTITY);

/* Корзина */
export const cart = () => state.cart;
const saveCart = (...request) => change(async () => { state.cart = await api(...request); });
export const addToCart = (id, color, quantity = 1) => saveCart("POST", "/cart/items", { id, color, quantity });
export const setQuantity = (id, color, quantity) => saveCart("PUT", `/cart/items/${id}/${color}`, { quantity });
export const removeFromCart = (id, color) => saveCart("DELETE", `/cart/items/${id}/${color}`);
export const applyPromo = (code) => saveCart("POST", "/cart/promo", { code });

/* Избранное */
export const favorites = () => state.favorites.filter(product);
export const toggleFavorite = (id) => change(async () => {
  const has = state.favorites.includes(id);
  state.favorites = await api(has ? "DELETE" : "PUT", `/favorites/${id}`);
  return !has;
});

/* Обращения: каждый видит только свои */
export const messages = () => state.messages;
export const addMessage = ({ text, ...fields }) => change(async () => {
  const added = await api("POST", "/messages", { ...fields, message: text });
  state.messages = [added, ...state.messages];
  return added.id;
});

/* Отзывы: один от человека на товар. Загружаются, когда открыли страницу товара. */
export function reviews(id) {
  if (!state.reviews[id]) {
    state.reviews[id] = [];
    inTurn(async () => { state.reviews[id] = await get(`/reviews/${id}`); announce(); }).catch(() => delete state.reviews[id]);
  }
  return state.reviews[id];
}
export const addReview = (id, rating, review) => change(async () => {
  state.reviews[id] = await api("POST", `/reviews/${id}`, { rating, review });
});

/* Аккаунт. После входа заказы и избранное гостя уже в аккаунте, поэтому загружаем всё заново. */
export const user = () => state.user;
const account = (method, path, fields) => change(async () => {
  await api(method, `/account${path}`, fields);
  await fetchAll();
});
export const register = ({ name, email, password }) => account("POST", "/register", { name, email, password });
export const login = ({ email, password }) => account("POST", "/login", { email, password });
export const logout = () => account("POST", "/logout");
export const saveProfile = (fields) => account("PUT", "", fields);

/* Заказы */
export const orders = () => state.orders;
export const order = (id) => state.orders.find((entry) => entry.id === id) ?? null;
export const createOrder = (customer) => change(async () => {
  const { id } = await api("POST", "/orders", customer);
  await fetchAll();
  return id;
});
/** Банк думает долго, поэтому оплата не занимает очередь. */
export async function pay(id, { number, expiry, cvc }) {
  try {
    await api("POST", `/orders/${id}/payments`, { number, expiry, cvc });
  } finally {
    await quietly();
    tabs.postMessage("changed");
  }
}
