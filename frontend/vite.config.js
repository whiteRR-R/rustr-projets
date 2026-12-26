import { defineConfig } from "vite";

// Сайт и сервер выглядят для браузера одним адресом, поэтому cookie работают без настроек
const proxy = { "/api": process.env.RASTR_API ?? "http://127.0.0.1:8000" };

export default defineConfig({ server: { proxy }, preview: { proxy } });
