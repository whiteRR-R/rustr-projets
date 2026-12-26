// Каталог: оформление цветов и разделов.
// Цвет товара: название, краска модели, фон страницы.
export const COLORS = {
  red: { name: "Красный", paint: "#d8412f", back: "#ee907b" },
  green: { name: "Зелёный", paint: "#2f6f5e", back: "#86bda6" },
  yellow: { name: "Жёлтый", paint: "#e9b93a", back: "#e58f6c" },
  blue: { name: "Синий", paint: "#24406b", back: "#7fa9e0" },
  cream: { name: "Кремовый", paint: "#efeae0", back: "#a99adb" },
  black: { name: "Чёрный", paint: "#24282e", back: "#efbe4a" },
  brown: { name: "Коричневый", paint: "#8a5a3b", back: "#8fbcaa" },
  peach: { name: "Персиковый", paint: "#e8825a", back: "#69b1b8" },
};

export const CATEGORIES = [
  { id: "sound", name: "Звук", cover: "speaker", color: "red" },
  { id: "work", name: "Работа", cover: "keyboard", color: "blue" },
  { id: "carry", name: "С собой", cover: "camera", color: "brown" },
  { id: "home", name: "Дом", cover: "lamp", color: "yellow" },
];

// Товары, цены и остатки присылает сервер: список наполняет store.js
export const PRODUCTS = [];

export const product = (id) => PRODUCTS.find((entry) => entry.id === id);
export const category = (id) => CATEGORIES.find((entry) => entry.id === id);
export const photo = (id, color) => `/photos/${id}-${color}.webp`;
