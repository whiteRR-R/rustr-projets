// Одна 3D-сцена на весь сайт: холст переезжает на ту страницу, где он нужен.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { build } from "./models.js";

export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const FLOOR = { turntable: -0.8, keyboard: -0.75, mouse: -0.62, laptop: -0.72, camera: -0.75, radio: -0.92, chat: -1.3, van: -0.84 };
const SCALE = { keyboard: 0.88, laptop: 0.95, turntable: 0.95, mouse: 1.1, radio: 0.95 };

function studio(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene();
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.65;
  const light = new THREE.DirectionalLight("#fff", 2.6);
  light.position.set(-2.5, 8, 3.5);
  light.castShadow = true;
  light.shadow.mapSize.set(2048, 2048);
  light.shadow.radius = 6;
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.03;
  Object.assign(light.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.ShadowMaterial({ opacity: 0.24 }));
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  const stage = new THREE.Group();
  scene.add(light, floor, stage);
  const show = (id, paint, goods) => {
    stage.traverse((node) => {
      node.geometry?.dispose();
      for (const map of ["map", "bumpMap"]) node.material?.[map]?.dispose();
      node.material?.dispose();
    });
    stage.clear();
    const model = build(id, paint, goods);
    model.scale.setScalar(SCALE[id] ?? 1);
    stage.add(model);
    floor.position.y = FLOOR[id] ?? -1.06;
    return model;
  };
  return { renderer, scene, light, stage, show };
}

let view = null;
let failed = false;

function create() {
  const canvas = document.createElement("canvas");
  canvas.setAttribute("role", "img");
  const { renderer, scene, stage, show } = studio(canvas);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);
  const now = { turn: 0, tilt: 0, apart: 0, focus: 0, zoom: 1, enter: 1, hop: 0 };
  const goal = { turn: 0, tilt: 0, apart: 0, focus: 0, zoom: 1 };
  const ray = new THREE.Raycaster(), spot = new THREE.Vector3(), aim = new THREE.Vector3();
  let model = null, drag = null, last = 0, direction = 1, lift = 0, near = 1, spin = true, sway = false;
  let shown = [];
  let pins = [], active = null, tick = 0;

  function place() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    camera.aspect = w / h;
    // Отходим дальше, если кадр узкий: модель всегда помещается целиком
    const distance = 7.4 * near * Math.max(1, 1.08 / camera.aspect);
    // При осмотре детали камера сдвигается к ней и приближает
    const { x, y, z } = aim.clone().multiplyScalar(now.focus);
    camera.position.set(x, distance * 0.13 + y, distance + z);
    camera.lookAt(x, y, z);
    camera.zoom = now.zoom;
    camera.setViewOffset(w, h, 0, h * lift, w, h);
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!w || !h) return;
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(w, h, false);
    place();
    renderer.render(scene, camera);
  }
  // Точки деталей едут за моделью и прячутся, когда их закрывает корпус
  function movePins() {
    const check = tick++ % 8 === 0;
    for (const pin of pins) {
      if (!pin.point) continue;
      model.localToWorld(spot.copy(pin.point));
      if (check) {
        const way = spot.clone().sub(camera.position);
        ray.set(camera.position, way.clone().normalize());
        ray.far = way.length() - 0.03;
        pin.node.classList.toggle("away", now.enter < 0.9 || now.apart > 0.03 || ray.intersectObject(stage, true).length > 0);
      }
      spot.project(camera);
      pin.node.style.translate = `${((spot.x + 1) / 2) * canvas.clientWidth}px ${((1 - spot.y) / 2) * canvas.clientHeight}px`;
    }
  }
  function frame(time) {
    const step = Math.min((time - last) / 1000, 0.05);
    last = time;
    const ease = 1 - Math.exp(-step * 7);
    if (!calm && !drag && spin && !goal.apart) goal.turn = sway ? 0.15 + Math.sin(time / 2400) * 0.35 : goal.turn + step * 0.3;
    for (const key of ["turn", "tilt", "apart", "focus", "zoom"]) now[key] += (goal[key] - now[key]) * ease;
    now.enter += (1 - now.enter) * ease;
    stage.rotation.set(now.tilt, now.turn - 0.45 + (1 - now.enter) * 2.2 * direction, 0);
    stage.position.x = (1 - now.enter) * 1.6 * direction;
    now.hop = Math.max(now.hop - step * 2.6, 0);
    stage.position.y = Math.sin(now.hop * Math.PI) * 0.14;
    stage.scale.setScalar(0.7 + 0.3 * now.enter);
    model?.traverse((node) => {
      if (node.userData.shift) node.position.x = node.userData.home + node.userData.shift * now.apart * 0.5;
    });
    model?.children[0].userData.live?.(time, calm);
    stage.updateMatrixWorld();
    if (active) {
      model.localToWorld(spot.copy(active));
      aim.lerp(spot, now.focus < 0.1 ? 1 : ease);
    }
    place();
    camera.updateMatrixWorld();
    if (pins.length) movePins();
    renderer.render(scene, camera);
  }

  canvas.addEventListener("pointerdown", (event) => {
    drag = [event.clientX, event.clientY];
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", (event) => {
    if (!drag) return;
    goal.turn += (event.clientX - drag[0]) * 0.009;
    goal.tilt = THREE.MathUtils.clamp(goal.tilt + (event.clientY - drag[1]) * 0.004, -0.4, 0.6);
    drag = [event.clientX, event.clientY];
  });
  for (const name of ["pointerup", "pointercancel"]) canvas.addEventListener(name, () => { drag = null; });
  new ResizeObserver(resize).observe(canvas);
  // Вне экрана сцена не рисуется и не тратит батарею
  new IntersectionObserver(([entry]) => renderer.setAnimationLoop(entry.isIntersecting ? frame : null)).observe(canvas);

  return {
    canvas,
    show(id, paint, label, from = 1, goods) {
      model = show(id, paint, goods);
      shown = [id, paint];
      canvas.setAttribute("aria-label", `${label}, трёхмерная модель. Её можно вращать мышью.`);
      direction = from;
      spin = true;
      pins = [];
      active = null;
      const start = { turn: 0, tilt: 0, apart: 0, focus: 0, zoom: 1 };
      Object.assign(now, start, { enter: calm ? 1 : 0 });
      Object.assign(goal, start);
    },
    /** Состояние живой модели: терминала, коробки или фургона. */
    state(name) { model?.children[0].userData.set?.(name); },
    /** Меняет товары в коробке или у сердца, не сбивая поворот. */
    refill(goods) {
      model = show(...shown, goods);
      if (!calm) now.hop = 1;
    },
    paint(color) { model?.userData.paint.color.set(color); },
    apart(value) {
      goal.apart = value;
      if (value) goal.turn = Math.round(now.turn / (Math.PI * 2)) * Math.PI * 2 + 0.75;
    },
    /** Поворачивает модель нужной стороной и останавливает вращение. */
    look(turn, tilt) {
      const circle = Math.PI * 2;
      spin = false;
      goal.turn = Math.round((now.turn - turn) / circle) * circle + turn + 0.45;
      goal.tilt = tilt;
    },
    /** Привязывает кнопки к деталям. Место детали берётся из её кадра в details.js. */
    pin(nodes, shots) {
      const { position, rotation, scale } = stage;
      const old = [position.clone(), rotation.clone(), scale.clone()];
      position.set(0, 0, 0);
      scale.setScalar(1);
      ray.far = Infinity;
      pins = nodes.map((node, i) => {
        const { turn, tilt, x, y, at } = shots[i];
        if (at) return { node, point: new THREE.Vector3(...at) };
        rotation.set(tilt, turn, 0);
        stage.updateMatrixWorld(true);
        ray.set(new THREE.Vector3(x, y, 6), new THREE.Vector3(0, 0, -1));
        const hit = ray.intersectObject(stage, true)[0];
        node.hidden = !hit;
        return { node, point: hit ? model.worldToLocal(hit.point.clone()) : null };
      });
      position.copy(old[0]); rotation.copy(old[1]); scale.copy(old[2]);
    },
    /** Подводит камеру к детали; null возвращает общий вид. */
    focus(index, shot) {
      const point = pins[index]?.point;
      goal.focus = point ? 1 : 0;
      goal.zoom = point ? 1 + (shot.zoom - 1) * 0.55 : 1;
      if (!point) return;
      active = point;
      goal.apart = 0;
      this.look(shot.turn, shot.tilt);
    },
    frame(up, distance, swing) { lift = up; near = distance; sway = swing; resize(); },
  };
}

/** Ставит сцену в блок. Без WebGL в блоке остаётся обычная картинка. */
export function mountViewer(slot, { lift = 0, near = 1, sway = false } = {}) {
  if (!slot || failed) return null;
  try {
    view ??= create();
  } catch {
    failed = true;
    return null;
  }
  slot.replaceChildren(view.canvas);
  view.frame(lift, near, sway);
  return view;
}

/** Снимок товара для карточек. Вызывается только из tools/photos.html. */
export function photographer(size) {
  const canvas = document.createElement("canvas");
  const { renderer, scene, light, show } = studio(canvas);
  renderer.setSize(size, size, false);
  light.position.set(-0.6, 9, 1.8);
  const camera = new THREE.PerspectiveCamera(26, 1, 0.1, 30);
  camera.position.set(0.6, 1.5, 6.6);
  camera.lookAt(0, -0.02, 0);
  return (id, paint, shot) => {
    const { turn, tilt, zoom, x, y } = shot ?? { turn: -0.3, tilt: 0, zoom: 1, x: 0, y: 0 };
    const model = show(id, paint);
    model.rotation.y = turn;
    // Наклон отдельной осью, чтобы он не зависел от поворота
    model.parent.rotation.x = tilt;
    camera.zoom = zoom;
    camera.position.set(shot ? x : 0.6, shot ? y + 0.5 : 1.5, 6.6);
    camera.lookAt(x, shot ? y : -0.02, 0);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    return canvas.toDataURL("image/webp", 0.88);
  };
}
