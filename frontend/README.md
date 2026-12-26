# Растр: фронт магазина

Vite, обычный JavaScript, three.js. Данные берёт у сервера: сначала запустите его, как описано в `README.md` в корне.

    npm install
    npm run dev      # http://localhost:5174

- `src/data.js` — цвета и разделы. Товары присылает сервер
- `src/details.js` — детали крупным планом и комплект товаров
- `src/rules.js` — цены, доставка, промокод, проверка полей, тестовые карты
- `src/store.js` — связь с сервером. Страницы обращаются только к нему
- `vite.config.js` — передаёт запросы `/api` серверу
- `src/viewer.js`, `src/models.js` — 3D
- `src/shop.js`, `src/product.js`, `src/info.js`, `src/checkout.js`, `src/account.js` — страницы
- `tools/photos.py` — пересъёмка карточек с 3D-моделей
