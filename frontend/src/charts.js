// Объёмные графики мониторинга. Подписи лежат в HTML, столбцы рисует three.js.
// Камера без перспективы, поэтому высоту столбцов можно честно сравнивать. Единица сцены равна пикселю.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { calm } from "./viewer.js";

const PAINT = { passed: "#1d7a55", failed: "#c5352b", wait: "#d5d3cc", time: "#3f6fb5" };
const TILT = 0.42, FOOT = 74, HEAD = 66, PLATE = 8, GAP = 3, APART = 16;
const pale = new THREE.Color("#dfe7e8");
const jump = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2; // лёгкий перелёт в конце

/**
 * items: [{ cell: html, parts: [{ kind, size, tip, open }], tip, act }], size в долях самого высокого столбца.
 * room: наименьшая ширина столбца с подписью; say(text, x, y) показывает подсказку; pick(part, item) срабатывает по нажатию.
 */
export function createChart(slot, { room, say, pick }) {
  const canvas = document.createElement("canvas"), list = document.createElement("ol");
  canvas.setAttribute("aria-hidden", "true");
  slot.replaceChildren(canvas, list);
  let renderer = null;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch { canvas.remove(); } // без WebGL остаются подписи с числами
  const scene = new THREE.Scene(), camera = new THREE.OrthographicCamera(), stage = new THREE.Group(), light = new THREE.DirectionalLight("#fff", 2.4);
  if (renderer) {
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const maker = new THREE.PMREMGenerator(renderer);
    scene.environment = maker.fromScene(new RoomEnvironment(), 0.04).texture;
    maker.dispose();
  }
  scene.environmentIntensity = 0.55;
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.normalBias = 0.8;
  light.shadow.radius = 4;
  scene.add(light, light.target, stage);

  let items = [], columns = [], solid = [], over = null, block = null, turn = 0, spin = 0, drag = null, moved = false, last = 0, born = 0, seen = false;

  function layout() {
    const w = slot.clientWidth, real = items.filter((item) => item.parts.length).length;
    let count = items.length;
    if (!w || !count) return;
    const per = [count, Math.ceil(count / 2), Math.ceil(count / 3)].find((n) => w / n >= room) ?? Math.ceil(count / 3);
    count = Math.min(count, Math.ceil(real / per) * per); // целый ряд пустых мест не нужен
    const rows = Math.ceil(count / per), cell = w / per, cos = Math.cos(TILT), tall = (rows === 1 ? 200 : 120) / cos;
    // Ряд с низкими столбцами занимает меньше места, масштаб у всех рядов один
    const sum = (item) => item.parts.reduce((all, part) => all + part.size, 0);
    const highs = Array.from({ length: rows }, (_, r) => Math.round(FOOT + HEAD + Math.max(...items.slice(r * per, (r + 1) * per).map(sum)) * tall * cos));
    const ends = highs.map((_, r) => highs.slice(0, r + 1).reduce((all, high) => all + high, 0)), h = ends.at(-1);
    list.style.gridTemplate = `${highs.map((high) => `${high}px`).join(" ")} / repeat(${per}, minmax(0, 1fr))`;
    for (const [i, node] of [...list.children].entries()) node.hidden = i >= count;
    slot.style.height = `${h}px`;
    stage.traverse((node) => { node.geometry?.dispose(); node.material?.dispose(); });
    stage.clear();
    solid = [];
    const side = Math.min(cell * 0.46, 62);
    const most = Math.max(...items.map((item) => item.parts.length));
    columns = items.slice(0, count).map((item, i) => {
      const group = new THREE.Group(), parts = [];
      group.position.set((i % per + 0.5) * cell - w / 2, (h / 2 - ends[Math.floor(i / per)] + FOOT) / cos, 0);
      const plate = new THREE.Mesh(new RoundedBoxGeometry(side * 1.4, PLATE, side * 1.4, 3, 3), new THREE.MeshStandardMaterial({ color: "#fff", roughness: 0.7 }));
      plate.receiveShadow = true;
      plate.position.y = -PLATE / 2;
      group.add(plate);
      let y = 0;
      for (const part of item.parts) {
        const size = Math.max(part.size * tall - GAP, 4), color = new THREE.Color(PAINT[part.kind]);
        const mesh = new THREE.Mesh(new RoundedBoxGeometry(side, size, side, 4, Math.min(6, size / 2.2)).translate(0, size / 2, 0), new THREE.MeshStandardMaterial({ color, roughness: 0.38 }));
        mesh.castShadow = mesh.receiveShadow = true;
        mesh.userData = { i, part, color, y, lift: 0, fade: 0, delay: i * 70 + parts.length * (most > 2 ? 75 : 0) };
        group.add(mesh);
        parts.push(mesh);
        solid.push(mesh);
        y += size + GAP;
      }
      stage.add(group);
      const node = list.children[i];
      node.style.setProperty("--foot", `${FOOT - side * 0.55}px`);
      node.style.setProperty("--top", `${FOOT + y * cos + side * 0.34 + 4}px`);
      return { group, parts, grow: 0 };
    });
    if (!renderer) return;
    Object.assign(camera, { left: -w / 2, right: w / 2, top: h / 2, bottom: -h / 2, near: 1, far: 4000 });
    camera.rotation.x = -TILT;
    camera.position.set(0, Math.sin(TILT) * 2000, Math.cos(TILT) * 2000);
    camera.updateProjectionMatrix();
    const reach = Math.max(w, h) / 2 + 60;
    light.position.set(-500, 900, 700);
    Object.assign(light.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 3200 });
    light.shadow.camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
  }

  function frame(time) {
    const step = Math.min((time - last) / 1000, 0.05), ease = calm ? 1 : 1 - Math.exp(-step * 10);
    last = time;
    born ||= time;
    if (!drag) spin *= Math.exp(-step * 2.5);
    if (!calm) turn += spin * step;
    const sway = calm ? 0 : Math.sin(time / 2600) * 0.16;
    for (const [i, column] of columns.entries()) {
      column.grow += ((over === i ? 1 : 0) - column.grow) * ease;
      column.group.rotation.y = 0.6 + turn + sway + column.grow * 0.35;
      const at = column.parts.findIndex((mesh) => mesh.userData.part === block);
      for (const [k, mesh] of column.parts.entries()) {
        const own = mesh.userData, t = calm ? 1 : THREE.MathUtils.clamp((time - born - own.delay) / 620, 0, 1), on = over === i;
        own.lift += ((on && at >= 0 && column.parts.length > 1 ? (k > at ? APART : k === at ? APART / 2 : 0) : 0) - own.lift) * ease;
        own.fade += ((over === null || on && (at < 0 || k === at) ? 0 : on ? 0.35 : 0.6) - own.fade) * ease;
        mesh.visible = t > 0;
        // Кубики падают на место, цельные столбцы вырастают
        const cubes = column.parts.length > 2;
        mesh.position.y = own.y + own.lift + (cubes ? (1 - jump(t)) * 130 : 0);
        mesh.scale.set(1, cubes ? 1 : Math.max(jump(t), 0.01), 1);
        mesh.material.color.copy(own.color).lerp(pale, own.fade);
      }
    }
    renderer.render(scene, camera);
  }

  const ray = new THREE.Raycaster(), pointer = new THREE.Vector2();
  function under({ clientX, clientY }) {
    const box = slot.getBoundingClientRect();
    pointer.set(((clientX - box.left) / box.width) * 2 - 1, 1 - ((clientY - box.top) / box.height) * 2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(solid)[0]?.object.userData ?? null;
  }
  function focusOn(i, part) {
    over = i;
    block = part;
    for (const [k, node] of [...list.children].entries()) node.classList.toggle("on", k === i);
  }
  const clear = () => { focusOn(null, null); say(null); };
  // Подсказка стоит над столбцом и не закрывает его
  const tell = (i, words) => {
    const box = list.children[i].querySelector("b").getBoundingClientRect();
    say(words, box.left + box.width / 2, box.top - 20);
  };
  const cellOf = (target) => {
    const i = [...list.children].indexOf(target.closest?.("li"));
    return items[i]?.tip ? i : null;
  };
  slot.addEventListener("pointerdown", ({ clientX }) => { drag = { x: clientX, from: clientX }; moved = false; });
  slot.addEventListener("pointermove", (event) => {
    if (drag) {
      const way = event.clientX - drag.x;
      if (Math.abs(event.clientX - drag.from) > 6 && !moved) { moved = true; slot.setPointerCapture(event.pointerId); }
      if (moved) { turn += way * 0.012; spin = way * 0.35; clear(); }
      drag.x = event.clientX;
      if (moved) return;
    }
    if (event.pointerType !== "mouse") return;
    const hit = under(event), i = hit ? hit.i : cellOf(event.target);
    if (i === null) return clear();
    focusOn(i, hit?.part ?? null);
    tell(i, hit?.part.tip ?? items[i].tip);
  });
  for (const name of ["pointerup", "pointercancel"]) slot.addEventListener(name, () => { drag = null; });
  slot.addEventListener("pointerleave", () => { if (!drag) clear(); });
  slot.addEventListener("focusin", ({ target }) => {
    if (!target.matches(":focus-visible")) return;
    const i = cellOf(target);
    if (i === null) return;
    focusOn(i, null);
    tell(i, items[i].tip);
  });
  slot.addEventListener("focusout", clear);
  slot.addEventListener("click", (event) => {
    if (moved) { moved = false; return; }
    const hit = event.detail ? under(event) : null, i = hit ? hit.i : cellOf(event.target);
    if (i === null) return;
    clear();
    pick?.(hit?.part ?? null, items[i]);
  });

  const sizes = new ResizeObserver(([entry]) => { if (entry.contentRect.width !== slot.wide) { slot.wide = entry.contentRect.width; layout(); } });
  sizes.observe(slot);
  const sight = new IntersectionObserver(([entry]) => {
    if (slot.isConnected) {
      if (!renderer) return;
      if (entry.intersectionRatio >= 0.25) seen = true; // столбцы вырастают, когда до них долистали
      return renderer.setAnimationLoop(entry.isIntersecting && seen ? frame : null);
    }
    sizes.disconnect();
    sight.disconnect();
    if (!renderer) return;
    renderer.setAnimationLoop(null);
    renderer.dispose();
    renderer.forceContextLoss(); // ушли со страницы: освобождаем видеокарту
  }, { threshold: [0, 0.25] });
  sight.observe(slot);

  return {
    show(next) {
      items = next;
      over = block = null;
      list.innerHTML = items.map((item) => `<li>${item.cell}</li>`).join("");
      layout();
    },
  };
}
