// Мониторинг тестирования для админки. Показывает то, что записали автотесты.
import { COLORS } from "./data.js";
import { createChart } from "./charts.js";
import { api, user } from "./store.js";
import { empty, go, html, icon } from "./ui.js";
import { calm, mountViewer } from "./viewer.js";

const RESULTS = "/monitoring/results.json";
const WORD = { passed: "Пройден", failed: "Не пройден", wait: "Ждёт запуска" };
const MARK = { passed: "check", failed: "close" };
const SHORT = 8; // столько тестов видно до кнопки «Показать все»
const JUMPS = [["charts", "Графики"], ["tests", "Тесты"], ["needs", "Требования"], ["bugs", "Дефекты"]];
const COMMAND = ".venv\\Scripts\\python -m pytest";

const number = (value) => value.toLocaleString("ru-RU", { maximumFractionDigits: 1 });
const percent = (part, all) => all ? Math.floor((part / all) * 100) : 0;
const when = (date, options = { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) => new Date(date).toLocaleString("ru-RU", options);
const plural = (count, one, few, many) => {
  const tens = count % 100, ones = count % 10;
  return `${count} ${tens > 10 && tens < 20 || ones === 0 || ones > 4 ? many : ones === 1 ? one : few}`;
};
const badge = (result) => html`<span class="result ${result}">${MARK[result] ? icon(MARK[result]) : ""}${WORD[result]}</span>`;
const only = (list, result) => list.filter((test) => test.result === result).length;

function requirementState(tests) {
  if (!tests.length) return ["none", "Нет теста"];
  if (tests.some((test) => test.result === "failed")) return ["failed", "Не выполнено"];
  return tests.every((test) => test.result === "passed") ? ["passed", "Выполнено"] : ["wait", "Ждёт запуска"];
}

/* Графики */
const legend = html`<ul class="legend"><li><i class="passed"></i>Пройдено</li><li><i class="failed"></i>Не пройдено</li></ul>`;

const label = (name, value, act) => act
  ? html`<button type="button"><b>${value}</b><span>${name}</span></button>`
  : html`<div tabindex="0"><b>${value}</b><span>${name}</span></div>`;

/** Один кубик это один тест, красные лежат сверху. */
function sections(tests) {
  const groups = [...Map.groupBy(tests, (test) => test.section)].sort((a, b) => b[1].length - a[1].length), most = groups[0]?.[1].length;
  const order = ["passed", "wait", "failed"];
  return groups.map(([name, list]) => {
    const passed = only(list, "passed");
    return {
      section: name, cell: label(name, `${passed} из ${list.length}`, true), tip: `${name}: пройдено ${passed} из ${list.length}`,
      parts: list.toSorted((a, b) => order.indexOf(a.result) - order.indexOf(b.result)).map((test) => ({ kind: test.result, size: 1 / most, open: test.id, tip: `${test.id}. ${test.title}: ${WORD[test.result].toLowerCase()}` })),
    };
  });
}

function slowest(tests) {
  const list = tests.filter((test) => test.seconds).sort((a, b) => b.seconds - a.seconds).slice(0, 7);
  return list.map((test) => {
    const tip = `${test.title}: ${number(test.seconds)} с`;
    return { cell: label(test.id, `${number(test.seconds)} с`, true), tip, parts: [{ kind: "time", size: test.seconds / list[0].seconds, open: test.id, tip }] };
  });
}

const LAST = 8; // столько запусков видно на графике, остальные в таблице
function runs(history) {
  const list = history.slice(-LAST), most = Math.max(...list.map((run) => run.passed + run.failed));
  const items = list.map((run) => ({
    cell: label(when(run.date, { hour: "2-digit", minute: "2-digit" }), `${run.passed} из ${run.passed + run.failed}`),
    tip: `${when(run.date)}: пройдено ${run.passed}, не пройдено ${run.failed}, ${number(run.seconds)} с`,
    parts: [["passed", run.passed], ["failed", run.failed]].filter(([, count]) => count).map(([kind, count]) => ({ kind, size: count / most })),
  }));
  // Пустые места для следующих запусков
  while (items.length && items.length < LAST) items.push({ cell: "", parts: [] });
  return items;
}
const table = (history) => html`<p>${!history.length ? "История появится после первого полного запуска." : history.length === 1 ? "Пока один запуск. Каждый следующий добавит столбец." : ""}</p>
  ${history.length > 0 && html`<details class="as-table"><summary>Показать таблицей${icon("down")}</summary><div class="wide-table"><table><thead><tr><th>Запуск</th><th>Пройдено</th><th>Не пройдено</th><th>Время</th></tr></thead>
    <tbody>${history.toReversed().map((run) => html`<tr><td>${when(run.date)}</td><td>${run.passed}</td><td>${run.failed}</td><td>${number(run.seconds)} с</td></tr>`)}</tbody></table></div></details>`}`;

/* Части страницы */
// aria-disabled вместо disabled: кнопка не теряет фокус, пока идёт проверка
const drawRun = ({ running, error }) => html`<button type="button" class="button run" data-run aria-disabled="${String(running)}">${running ? "Проверка идёт…" : "Запустить автотесты"}</button>
  ${error && html`<p class="run-error" role="alert">${error}</p>`}`;

function drawTop({ status, tests, seconds, date }, run) {
  const passed = only(tests, "passed"), failed = only(tests, "failed"), done = passed + failed;
  const [kind, text] = run.running ? ["wait", status === "running" ? `Идёт проверка: ${done} из ${tests.length}` : "Готовим проверку"]
    : status === "running" ? ["wait", `Проверка прервана: ${done} из ${tests.length}`]
    : failed ? ["failed", `${plural(failed, "тест не прошёл", "теста не прошли", "тестов не прошли")}`]
    : passed < tests.length ? ["wait", `Пройдено ${passed} из ${tests.length}`] : ["passed", `Все ${plural(passed, "тест пройден", "теста пройдены", "тестов пройдены")}`];
  return html`<h1>Мониторинг</h1>
    <p class="state ${kind}" role="status"><span>${icon(MARK[kind] ?? "down")}</span>${text}</p>
    <p>${run.running ? "Страница обновляется сама. Все тесты идут около двух минут." : `Последний запуск ${when(date)}, длился ${number(seconds)} с.`}</p>
    ${drawRun(run)}
    <nav class="menu" aria-label="Разделы страницы">${JUMPS.map(([id, name]) => html`<button type="button" data-jump="${id}">${name}</button>`)}</nav>`;
}

function drawTiles({ tests, requirements, defects }) {
  const passed = only(tests, "passed"), covered = requirements.filter(({ id }) => tests.some((test) => test.req === id)).length;
  const open = defects.filter((defect) => defect.status !== "Исправлен").length, negative = tests.filter((test) => test.kind === "Негативный").length;
  const tile = (name, value, note) => html`<li><h2>${name}</h2><strong>${value}</strong><small>${note}</small></li>`;
  return html`${tile("Тесты пройдены", `${percent(passed, tests.length)}%`, `${passed} из ${tests.length}`)}
    ${tile("Требования с тестами", `${percent(covered, requirements.length)}%`, `${covered} из ${requirements.length}`)}
    ${tile("Дефекты исправлены", `${percent(defects.length - open, defects.length)}%`, open ? `Найдено ${defects.length}, ${open === 1 ? "открыт" : "открыто"} ${open}` : `Найдено ${defects.length}, открытых нет`)}
    ${tile("Негативные проверки", `${percent(negative, tests.length)}%`, `${negative} негативных, ${tests.length - negative} позитивных`)}`;
}

const CHARTS = html`
  <section><div class="chart-top"><h3>Результаты по разделам</h3>${legend}</div><p>Один кубик это один тест. Нажмите на кубик, чтобы открыть тест, или на раздел, чтобы увидеть все его тесты.</p><div class="plot" data-plot="sections"></div></section>
  <section><div class="chart-top"><h3>История запусков</h3>${legend}</div><div class="plot" data-plot="runs"></div><div data-part="table"></div></section>
  <section><h3>Самые долгие тесты</h3><div class="plot" data-plot="slowest"></div><p>Время в секундах. Нажмите на столбец, чтобы открыть тест.</p></section>`;

const drawTests = (list, open) => list.length ? list.map((test) => html`<li id="${test.id}"><details data-id="${test.id}" ${open.has(test.id) && "open"}>
    <summary><small>${test.id}</small><b>${test.title}</b>${badge(test.result)}<span class="spent">${number(test.seconds)} с</span>${icon("down")}</summary>
    <div class="case">
      <div><h4>Шаги</h4><ol>${test.steps.map((step) => html`<li>${step}</li>`)}</ol></div>
      <dl><div><dt>Ожидали</dt><dd>${test.expected}</dd></div>${test.actual && html`<div><dt>Получили</dt><dd>${test.actual}</dd></div>`}</dl>
      <dl><div><dt>Вид</dt><dd>${test.kind}</dd></div><div><dt>Метод</dt><dd>${test.method}</dd></div><div><dt>Требование</dt><dd>${test.req}</dd></div><div><dt>Файл</dt><dd>${test.file}</dd></div></dl>
      ${test.shot && html`<a href="${test.shot}" target="_blank"><img src="${test.shot}" alt="Экран в момент ошибки ${test.id}" loading="lazy"></a>`}
    </div></details></li>`) : html`<li class="none">Таких тестов нет. Выберите другой фильтр.</li>`;

const drawRequirements = ({ requirements, tests }) => requirements.map(({ id, text }) => {
  const list = tests.filter((test) => test.req === id), [kind, word] = requirementState(list);
  return html`<li><small>${id}</small><div><b>${text}</b><p>${list.length ? list.map((test) => html`<button type="button" data-open="${test.id}">${test.id}</button>`) : "Проверять пока нечего: функция ждёт сервера."}</p></div>
    <span class="result ${kind}">${MARK[kind] ? icon(MARK[kind]) : ""}${word}</span></li>`;
});

const drawDefects = ({ defects }) => defects.map((bug) => html`<li><div class="bug-top"><small>${bug.id}</small><span class="result ${bug.status === "Исправлен" ? "passed" : "failed"}">${icon(bug.status === "Исправлен" ? "check" : "close")}${bug.status}</span></div>
  <h3>${bug.title}</h3><p>${bug.cause}.</p>
  <small>Важность: ${bug.severity.toLowerCase()}</small>${bug.case && html`<p>Следит тест <button type="button" data-open="${bug.case}">${bug.case}</button></p>`}</li>`);

const FILTERS = [["all", "Все"], ["passed", "Пройдены"], ["failed", "Не пройдены"], ["Позитивный", "Позитивные"], ["Негативный", "Негативные"]];
const fits = (test, filter) => filter === "all" || test.result === filter || test.kind === filter || test.section === filter;

export function adminPage() {
  if (!user()) return { redirect: "/login?next=/admin" };
  if (!user().admin) return { title: "Нет доступа", back: COLORS.peach.back,
    view: empty("Нет доступа", "Эта страница только для администратора. Чтобы сменить аккаунт, выйдите из этого в профиле.", "/account", "Открыть профиль") };
  return {
    title: "Мониторинг", back: COLORS.peach.back,
    view: html`<section class="watch"><div class="watch-top" data-part="top"><h1>Мониторинг</h1><p>Загружаем результаты…</p></div>
        <div class="scene"></div><ul class="tiles" data-part="tiles"></ul></section>
      <div class="sheet" data-body hidden>
        <section class="block" id="charts"><h2>Графики</h2><div class="charts">${CHARTS}</div></section>
        <section class="block" id="tests"><div class="head"><h2>Тесты</h2>
            <div class="pills" role="group" aria-label="Какие тесты показать">${FILTERS.map(([id, name]) => html`<label><input type="radio" name="filter" value="${id}" ${id === "all" && "checked"}><span>${name} <b data-count="${id}"></b></span></label>`)}<button type="button" class="only" data-only hidden></button></div></div>
          <ul class="cases" data-part="tests"></ul><button type="button" class="button light" data-all hidden></button></section>
        <section class="block" id="needs"><h2>Требования</h2><ul class="needs" data-part="needs"></ul></section>
        <section class="block" id="bugs"><h2>Дефекты</h2><ul class="bugs" data-part="bugs"></ul></section>
        <section class="block again"><div><h2>Запустить проверку</h2><p>Нажмите «Запустить автотесты» вверху страницы или выполните команду в папке проекта.</p></div>
          <code>${COMMAND}</code><button type="button" class="button" data-copy>Скопировать</button></section>
      </div>
      <div class="chart-tip" role="tooltip" hidden></div>`,
    mount(root) {
      const part = (name) => root.querySelector(`[data-part=${name}]`), tip = root.querySelector(".chart-tip");
      const viewer = mountViewer(root.querySelector(".scene"), { near: 0.62, lift: 0.07, sway: true });
      const open = new Set(), plots = {}, drawn = {};
      const say = (words, x, y) => {
        tip.hidden = !words;
        if (!words) return;
        tip.textContent = words;
        const half = tip.offsetWidth / 2 + 8;
        tip.style.left = `${Math.min(Math.max(x, half), innerWidth - half)}px`;
        tip.style.top = `${Math.max(y, tip.offsetHeight + 8)}px`;
      };
      /** Рисует график заново, только если изменились его данные. */
      const plot = (name, items, room, pick) => {
        const key = JSON.stringify(items);
        if (drawn[name] === key) return;
        drawn[name] = key;
        plots[name] ??= createChart(root.querySelector(`[data-plot=${name}]`), { room, say, pick });
        plots[name].show(items);
      };
      const openTest = (id) => {
        choose("all");
        all = true;
        open.add(id);
        listTests();
        const line = document.getElementById(id);
        line.scrollIntoView({ block: "center", behavior: calm ? "auto" : "smooth" });
        line.querySelector("summary").focus({ preventScroll: true });
      };
      const openSection = (name) => {
        choose(name);
        listTests();
        document.getElementById("tests").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
        root.querySelector("[data-only]").focus({ preventScroll: true });
      };
      let run = { running: false, error: "" }, data = null, text = "", cubes = "", filter = "all", all = false;

      const choose = (value) => {
        filter = value;
        let known = false;
        for (const input of root.querySelectorAll("[name=filter]")) known = (input.checked = input.value === value) || known;
        const chip = root.querySelector("[data-only]");
        chip.hidden = known;
        chip.innerHTML = known ? "" : html`Раздел «${value}»${icon("close")}`;
        chip.setAttribute("aria-label", `Убрать фильтр: раздел «${value}»`);
      };
      const listTests = () => {
        // Сначала то, что требует внимания
        const list = data.tests.filter((test) => fits(test, filter)).sort((a, b) => (b.result === "failed") - (a.result === "failed"));
        const more = root.querySelector("[data-all]");
        part("tests").innerHTML = html`${drawTests(all ? list : list.slice(0, SHORT), open)}`;
        more.hidden = list.length <= SHORT;
        more.textContent = all ? "Свернуть" : `Показать все ${list.length}`;
      };
      /** Верх страницы: состояние проверки и кнопка запуска. */
      function top() {
        const focused = part("top").contains(document.activeElement) && document.activeElement;
        const back = focused && (focused.dataset.jump ? `[data-jump=${focused.dataset.jump}]` : "[data-run]");
        part("top").innerHTML = data ? drawTop(data, run)
          : html`<h1>Мониторинг</h1><p>${run.running ? "Готовим проверку. Результаты появятся здесь сами." : "Результатов пока нет."}</p>${drawRun(run)}`;
        if (back) part("top").querySelector(back)?.focus({ preventScroll: true });
      }
      function setRun(next) {
        if (!root.isConnected || next.running === run.running && next.error === run.error) return;
        run = next;
        top();
      }
      let asked = 0; // ответ, отправленный до нажатия, не должен вернуть кнопку назад
      async function loadRun() {
        const turn = asked;
        try {
          const next = await api("GET", "/autotests");
          if (turn === asked) setRun({ ...next, error: next.error || (next.running ? "" : run.error) });
        } catch { /* сервер выключен: результаты всё равно видны, а об ошибке скажем при нажатии */ }
      }
      async function start() {
        if (run.running) return;
        asked += 1;
        setRun({ running: true, error: "" });
        try {
          await api("POST", "/autotests");
        } catch (error) {
          setRun({ running: error.status === 409, error: error.status === 409 ? "" : error.message });
        }
        asked += 1;
      }
      function draw() {
        root.querySelector("[data-body]").hidden = false;
        top();
        part("tiles").innerHTML = drawTiles(data);
        plot("sections", sections(data.tests), 94, (block, item) => block ? openTest(block.open) : openSection(item.section));
        plot("runs", runs(data.history), 62);
        plot("slowest", slowest(data.tests), 62, (block, item) => openTest(item.parts[0].open));
        const wide = part("table").querySelector("details")?.open;
        part("table").innerHTML = table(data.history);
        if (wide) part("table").querySelector("details").open = true;
        part("needs").innerHTML = html`${drawRequirements(data)}`;
        part("bugs").innerHTML = html`${drawDefects(data)}`;
        for (const node of root.querySelectorAll("[data-count]")) node.textContent = data.tests.filter((test) => fits(test, node.dataset.count)).length;
        listTests();
        // Кубики: снизу пройденные, поэтому ошибки всегда на виду сверху
        const order = ["passed", "wait", "failed"];
        const next = data.tests.map((test) => test.result).sort((a, b) => order.indexOf(a) - order.indexOf(b));
        if (next.join() !== cubes) {
          cubes = next.join();
          viewer?.show("wall", "#fff", `Стена из кубиков, один кубик на тест: пройдено ${only(data.tests, "passed")} из ${next.length}`, 1, next);
        }
      }
      async function load() {
        try {
          const answer = await fetch(RESULTS, { cache: "no-store" });
          const fresh = await answer.text();
          if (!root.isConnected || fresh === text) return;
          data = JSON.parse(fresh.replace(/(\d) (?=\d{3}\b|₸)/g, "$1\u00a0")); // суммы не рвутся на две строки
          text = fresh;
          tip.hidden = true;
          draw();
        } catch {
          if (!data && root.isConnected) top();
        }
      }
      load();
      loadRun();
      const timer = setInterval(() => {
        if (!root.isConnected) clearInterval(timer);
        else if (!document.hidden) {
          load();
          loadRun();
        }
      }, 2000);

      root.addEventListener("change", ({ target }) => {
        if (target.name !== "filter") return;
        choose(target.value);
        listTests();
      });
      root.addEventListener("toggle", ({ target }) => {
        const { id } = target.dataset;
        if (id) open[target.open ? "add" : "delete"](id);
      }, true);
      root.addEventListener("click", async ({ target }) => {
        if (target.closest("[data-run]")) start();
        const id = target.closest("[data-open]")?.dataset.open;
        if (id) openTest(id);
        if (target.closest("[data-only]")) {
          choose("all");
          listTests();
          root.querySelector("[name=filter]:checked").focus();
        }
        const jump = target.closest("[data-jump]")?.dataset.jump;
        if (jump) document.getElementById(jump).scrollIntoView({ behavior: calm ? "auto" : "smooth" });
        if (target.closest("[data-all]")) {
          all = !all;
          listTests();
          if (!all) document.getElementById("tests").scrollIntoView();
        }
        const copy = target.closest("[data-copy]");
        if (!copy) return;
        try {
          await navigator.clipboard.writeText(COMMAND);
          copy.textContent = "Скопировано";
        } catch {
          getSelection().selectAllChildren(root.querySelector(".again code"));
          copy.textContent = "Нажмите Ctrl+C";
        }
        setTimeout(() => { copy.textContent = "Скопировать"; }, 2000);
      });
      // Вышли в другой вкладке: закрываем страницу и здесь
      return { store() { if (!user()?.admin) go("/admin", true); } };
    },
  };
}
