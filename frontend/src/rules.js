// Правила магазина. Не зависят от страниц и хранилища.
export const MAX_QUANTITY = 10;
export const PROMO = { code: "COLOR10", percent: 10, from: 100000 };
export const DELIVERY = { price: 3000, freeFrom: 150000 };
export const HOURS = ["9:00–13:00", "13:00–18:00", "18:00–22:00"];
// Через сколько дней привезём
export const CITIES = [
  { name: "Астана", days: 1 }, { name: "Караганда", days: 2 }, { name: "Алматы", days: 3 }, { name: "Шымкент", days: 4 },
  { name: "Актобе", days: 4 }, { name: "Усть-Каменогорск", days: 4 }, { name: "Атырау", days: 5 }, { name: "Актау", days: 5 },
];

export const TEST_CARDS = [
  { number: "4242424242424242", label: "Оплата пройдёт", decline: null },
  { number: "4000000000000002", label: "Банк откажет", decline: "Банк отклонил платёж. Попробуйте другую карту." },
  { number: "4000000000009995", label: "Не хватит денег", decline: "На карте недостаточно средств." },
];

export function totals(subtotal, promo) {
  const discount = promo && subtotal >= PROMO.from ? Math.floor((subtotal * PROMO.percent) / 100) : 0;
  const goods = subtotal - discount;
  const delivery = goods === 0 || goods >= DELIVERY.freeFrom ? 0 : DELIVERY.price;
  return { subtotal, discount, delivery, total: goods + delivery, toFree: Math.max(DELIVERY.freeFrom - goods, 0) };
}

const checks = {
  name: (v) => v.length >= 2 && v.length <= 50 ? "" : "Введите имя: от 2 до 50 символов.",
  phone: (v) => /^\+7\d{10}$/.test(v.replace(/[\s()-]/g, "")) ? "" : "Введите телефон в формате +7 700 123 45 67.",
  email: (v) => v.length <= 254 && /^[\w.%+-]+@[a-z\d-]+(\.[a-z\d-]+)*\.[a-z]{2,}$/i.test(v) ? "" : "Введите email в формате name@example.com.",
  address: (v) => v.length >= 10 && v.length <= 200 ? "" : "Введите адрес: от 10 до 200 символов.",
  review: (v) => v.length >= 10 && v.length <= 500 ? "" : "Напишите отзыв: от 10 до 500 символов.",
  comment: (v) => v.length <= 200 ? "" : "Сократите комментарий до 200 символов.",
  message: (v) => v.length >= 10 && v.length <= 500 ? "" : "Опишите вопрос: от 10 до 500 символов.",
  password: (v) => v.length >= 8 ? "" : "Нужно не меньше 8 символов.",
  number: (v) => {
    const digits = v.replace(/\s/g, "");
    if (!/^\d{16}$/.test(digits)) return "Введите 16 цифр.";
    return TEST_CARDS.some((card) => card.number === digits) ? "" : "Здесь работают только тестовые карты из списка.";
  },
  expiry: (v) => {
    const match = /^(0[1-9]|1[0-2])\/(\d\d)$/.exec(v);
    if (!match) return "Введите срок: ММ/ГГ.";
    const now = new Date();
    return (2000 + +match[2]) * 12 + +match[1] < now.getFullYear() * 12 + now.getMonth() + 1 ? "Срок карты истёк." : "";
  },
  cvc: (v) => /^\d{3}$/.test(v) ? "" : "Введите 3 цифры.",
};

/** Возвращает { поле: ошибка } только для полей с ошибкой. */
export function validate(values, optional = []) {
  const errors = {};
  for (const [key, value] of Object.entries(values)) {
    if (!value && optional.includes(key)) continue;
    const error = checks[key]?.(value);
    if (error) errors[key] = error;
  }
  return errors;
}
