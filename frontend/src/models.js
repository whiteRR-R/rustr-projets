// Модели товаров из простых тел. Высота каждой примерно 2 единицы, центр в нуле.
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

const mat = (color, roughness = 0.5, metalness = 0, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness, metalness, ...extra });
const dark = () => mat("#17181b", 0.55);
const metal = () => mat("#d5d7da", 0.22, 1);

function add(parent, geometry, material, position = [0, 0, 0], rotation = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.rotation.set(...rotation);
  mesh.castShadow = mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

// Тело вращения со скруглёнными краями
function puck(radius, height, bevel = 0.06) {
  const points = [new THREE.Vector2(0, -height / 2)];
  for (const [cy, from] of [[-height / 2 + bevel, -90], [height / 2 - bevel, 0]]) {
    for (let i = 0; i <= 8; i++) {
      const angle = THREE.MathUtils.degToRad(from + (i * 90) / 8);
      points.push(new THREE.Vector2(radius - bevel + Math.cos(angle) * bevel, cy + Math.sin(angle) * bevel));
    }
  }
  points.push(new THREE.Vector2(0, height / 2));
  return new THREE.LatheGeometry(points, 72);
}

function dots(repeatX, repeatY) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 32;
  const c = canvas.getContext("2d");
  c.fillStyle = "#fff"; c.fillRect(0, 0, 32, 32);
  c.fillStyle = "#000"; c.beginPath(); c.arc(16, 16, 9, 0, 7); c.fill();
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, repeatY);
  texture.anisotropy = 8;
  return texture;
}

// Подушка: тело вращения с плавно скруглённым краем
function pillow(radius, half, power = 3) {
  const points = [];
  for (let i = 0; i <= 40; i++) {
    const angle = (i / 40 - 0.5) * Math.PI;
    const soft = (value) => Math.sign(value) * Math.abs(value) ** (2 / power);
    points.push(new THREE.Vector2(radius * soft(Math.cos(angle)), half * soft(Math.sin(angle))));
  }
  points[0].x = points[40].x = 0;
  return new THREE.LatheGeometry(points, 80);
}

// Плоская дуга оголовья: к концам сужается, края скруглены
function arch({ from, to, offset = 0, thick, wide }) {
  const along = 100, around = 32, vertices = [], index = [];
  for (let i = 0; i <= along; i++) {
    const u = i / along, angle = Math.PI * (from + (to - from) * u);
    const edge = Math.min(Math.min(u, 1 - u) / 0.05, 1);
    const size = (0.55 + 0.45 * Math.sin(Math.PI * u)) * Math.max(Math.sqrt(1 - (1 - edge) ** 2), 0.001);
    const normal = new THREE.Vector2(Math.cos(angle) / 0.9, Math.sin(angle) / 1.02).normalize();
    for (let k = 0; k < around; k++) {
      const turn = (k / around) * Math.PI * 2;
      const out = offset + thick * size * Math.cos(turn);
      const side = Math.sign(Math.sin(turn)) * Math.abs(Math.sin(turn)) ** 0.75;
      vertices.push(0.9 * Math.cos(angle) + normal.x * out, 1.02 * Math.sin(angle) + normal.y * out, wide * size * side);
      if (i < along) {
        const here = i * around + k, next = i * around + ((k + 1) % around);
        index.push(here, here + around, next, next, here + around, next + around);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry;
}

function headphones(paint) {
  const g = new THREE.Group();
  const fabric = mat("#3d3e45", 0.95, 0, { sheen: 1, sheenRoughness: 0.6, sheenColor: "#8d8e98" });
  add(g, arch({ from: 0.13, to: 0.87, thick: 0.055, wide: 0.19 }), paint);
  add(g, arch({ from: 0.24, to: 0.76, offset: -0.065, thick: 0.065, wide: 0.17 }), fabric);
  const oval = 1.24;
  for (const side of [-1, 1]) {
    const arm = new THREE.CatmullRomCurve3([[0.8, 0.47], [0.885, 0.22], [0.93, 0], [0.95, -0.2]].map(([x, y]) => new THREE.Vector3(side * x, y, 0)));
    add(g, new THREE.TubeGeometry(arm, 40, 0.032, 16), metal());
    const cup = new THREE.Group();
    cup.position.set(side * 0.9, -0.42, 0);
    cup.rotation.set(0, side * 0.12, -side * 0.09);
    g.add(cup);
    const part = (geometry, material, x, shift, flat = true) => {
      const mesh = add(cup, geometry, material, [side * x, 0, 0], flat ? [0, 0, Math.PI / 2] : [0, Math.PI / 2, 0]);
      mesh.scale.set(flat ? oval : 1, flat ? 1 : oval, 1);
      mesh.userData.shift = side * shift; // на сколько деталь отъезжает при разборе
      mesh.userData.home = side * x;
      return mesh;
    };
    part(pillow(0.4, 0.14, 3), paint, 0.09, 1.2);
    part(pillow(0.23, 0.03, 4), metal(), 0.215, 1.6);
    part(pillow(0.2, 0.03, 4), paint, 0.232, 1.6);
    part(new THREE.TorusGeometry(0.375, 0.018, 16, 90), metal(), -0.03, 0.8, false);
    part(pillow(0.32, 0.03, 4), mat("#c98a4b", 0.3, 1), -0.05, 0.45);
    part(pillow(0.3, 0.012, 4), fabric, -0.1, 0.1);
    part(new THREE.TorusGeometry(0.275, 0.115, 32, 90), fabric, -0.13, 0.1, false);
    if (side > 0) add(cup, puck(0.045, 0.07, 0.015), metal(), [0.09, 0.5, -0.14], [-0.3, 0, 0]);
  }
  return g;
}

function speaker(paint) {
  const g = new THREE.Group();
  paint.bumpMap = dots(96, 36);
  paint.bumpScale = 1.2;
  const body = puck(0.72, 1.7, 0.2);
  // Развёртка по высоте, иначе ткань растягивается на прямой части
  const { position, uv } = body.attributes;
  for (let i = 0; i < uv.count; i++) uv.setY(i, position.getY(i) / 1.7 + 0.5);
  add(g, body, paint);
  add(g, puck(0.5, 0.05, 0.02), dark(), [0, 0.86, 0]);
  add(g, new THREE.TorusGeometry(0.5, 0.018, 12, 80), mat("#fff", 0.4, 0, { emissive: "#ffd9a8", emissiveIntensity: 1.6 }), [0, 0.88, 0], [Math.PI / 2, 0, 0]);
  add(g, puck(0.6, 0.1, 0.04), dark(), [0, -0.88, 0]);
  return g;
}

function lamp(paint) {
  const g = new THREE.Group();
  add(g, puck(0.52, 0.1, 0.04), paint, [-0.35, -0.95, 0]);
  const rod = (from, to) => {
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const mesh = add(g, new THREE.CylinderGeometry(0.035, 0.035, a.distanceTo(b), 20), metal());
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  };
  rod([-0.35, -0.9, 0], [-0.62, 0.2, 0]);
  rod([-0.62, 0.2, 0], [0.3, 0.86, 0]);
  add(g, puck(0.09, 0.16, 0.03), dark(), [-0.62, 0.2, 0], [Math.PI / 2, 0, 0]);
  const head = new THREE.Group();
  head.position.set(0.36, 0.84, 0);
  head.rotation.z = 0.42;
  g.add(head);
  const side = [[0.1, 0.16], [0.16, 0.12], [0.2, 0], [0.52, -0.42], [0.5, -0.42], [0.17, 0]].map((p) => new THREE.Vector2(...p));
  paint.side = THREE.DoubleSide;
  add(head, new THREE.LatheGeometry(side, 72), paint);
  add(head, puck(0.1, 0.05, 0.02), paint, [0, 0.16, 0]);
  add(head, new THREE.SphereGeometry(0.17, 32, 24), mat("#fff", 0.5, 0, { emissive: "#ffdca8", emissiveIntensity: 2.2 }), [0, -0.22, 0]);
  return g;
}

function keyboard(paint) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(2.7, 0.18, 1.12, 6, 0.08), paint);
  const cap = new RoundedBoxGeometry(0.155, 0.13, 0.155, 3, 0.035);
  const light = mat("#f3f1ec", 0.6), accent = mat("#e4572e", 0.55), grey = mat("#8d9298", 0.6);
  for (let row = 0; row < 5; row++) {
    let x = -1.22;
    while (x < 1.2) {
      const wide = row === 4 && x > -0.72 && x < -0.6;
      const width = wide ? 1.11 : 0.155;
      const material = row === 0 && x < -1.2 ? accent : (x < -1.1 || x > 1.1) ? grey : light;
      const geometry = wide ? new RoundedBoxGeometry(width, 0.13, 0.155, 3, 0.035) : cap;
      add(g, geometry, material, [x + width / 2, 0.13, -0.38 + row * 0.19]);
      x += width + 0.0225;
    }
  }
  const tilt = new THREE.Group();
  g.rotation.x = 0.5;
  tilt.add(g);
  return tilt;
}

function watch(paint) {
  const g = new THREE.Group();
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const c = canvas.getContext("2d");
  c.fillStyle = "#050506"; c.fillRect(0, 0, 512, 512);
  c.fillStyle = "#fff"; c.font = "700 190px 'Golos Text Variable', Arial"; c.textAlign = "center";
  c.fillText("10:08", 256, 290);
  c.fillStyle = "#e4572e"; c.fillRect(56, 350, 250, 22);
  c.fillStyle = "#4b4d52"; c.fillRect(306, 350, 150, 22);
  const screen = new THREE.CanvasTexture(canvas);
  screen.colorSpace = THREE.SRGBColorSpace;
  add(g, new RoundedBoxGeometry(1, 1.12, 0.26, 10, 0.12), metal());
  add(g, new RoundedBoxGeometry(0.9, 1.02, 0.06, 8, 0.03), mat("#050506", 0.08), [0, 0, 0.115]);
  const face = add(g, new THREE.PlaneGeometry(0.78, 0.86), new THREE.MeshBasicMaterial({ map: screen, toneMapped: false }), [0, 0, 0.147]);
  face.castShadow = false;
  add(g, puck(0.08, 0.08, 0.02), metal(), [0.53, 0.2, 0], [0, 0, Math.PI / 2]);
  for (const s of [-1, 1]) {
    const shape = new THREE.CatmullRomCurve3([[0, 0.5, 0], [0, 0.78, -0.08], [0, 1, -0.38], [0, 0.98, -0.75]].map(([x, y, z]) => new THREE.Vector3(x, y * s, z)));
    const band = add(g, new THREE.TubeGeometry(shape, 40, 0.06, 16), paint);
    band.scale.x = 6;
  }
  return g;
}

function camera(paint) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(2, 1.15, 0.6, 8, 0.12), paint, [0, -0.1, 0]);
  add(g, new RoundedBoxGeometry(1.96, 0.24, 0.56, 8, 0.1), metal(), [0, 0.48, 0]);
  add(g, puck(0.52, 0.3, 0.04), metal(), [0.12, -0.12, 0.4], [Math.PI / 2, 0, 0]);
  add(g, puck(0.45, 0.36, 0.05), dark(), [0.12, -0.12, 0.66], [Math.PI / 2, 0, 0]);
  add(g, new THREE.TorusGeometry(0.32, 0.03, 16, 64), metal(), [0.12, -0.12, 0.84]);
  const lens = add(g, new THREE.SphereGeometry(0.3, 48, 32), mat("#10203a", 0.03, 0.3, { clearcoat: 1, iridescence: 1, iridescenceIOR: 1.6 }), [0.12, -0.12, 0.8]);
  lens.scale.z = 0.35;
  add(g, puck(0.12, 0.12, 0.03), mat("#e4572e", 0.4), [-0.62, 0.64, 0]);
  add(g, puck(0.17, 0.12, 0.03), dark(), [0.62, 0.64, 0]);
  add(g, new RoundedBoxGeometry(0.34, 0.16, 0.05, 4, 0.02), mat("#0c0d10", 0.08), [-0.62, 0.26, 0.3]);
  return g;
}

function screen(draw, w = 512, h = 512) {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d"), w, h);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return new THREE.MeshBasicMaterial({ map, toneMapped: false });
}
// Заставка экрана: круги и полосы
function wallpaper(c, w, h) {
  c.fillStyle = "#1c1f3a"; c.fillRect(0, 0, w, h);
  for (const [x, y, r, color] of [[0.2, 0.85, 0.5, "#e4572e"], [0.75, 0.7, 0.36, "#f0be4a"], [0.55, 0.2, 0.2, "#86bda6"]]) {
    c.fillStyle = color; c.beginPath(); c.arc(x * w, y * h, r * Math.max(w, h) * 0.7, 0, 7); c.fill();
  }
}

function laptop(paint) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(2.4, 0.09, 1.6, 6, 0.04), paint, [0, -0.6, 0.35]);
  add(g, new RoundedBoxGeometry(2.1, 0.02, 0.72, 3, 0.01), dark(), [0, -0.555, 0.08]);
  const key = new RoundedBoxGeometry(0.13, 0.03, 0.13, 2, 0.012), ink = mat("#33363c", 0.6);
  for (let row = 0; row < 4; row++) for (let i = 0; i < 13; i++) add(g, key, ink, [-0.96 + i * 0.16, -0.54, -0.17 + row * 0.165]);
  add(g, new RoundedBoxGeometry(0.8, 0.01, 0.46, 3, 0.004), mat("#fff", 0.3, 0, { transparent: true, opacity: 0.35 }), [0, -0.552, 0.78]);
  const lid = new THREE.Group();
  lid.position.set(0, -0.58, -0.45);
  lid.rotation.x = -0.22;
  g.add(lid);
  add(lid, new RoundedBoxGeometry(2.4, 1.56, 0.07, 6, 0.034), paint, [0, 0.78, 0]);
  add(lid, new RoundedBoxGeometry(2.3, 1.46, 0.02, 4, 0.008), mat("#08090b", 0.15), [0, 0.78, 0.032]);
  add(lid, new THREE.PlaneGeometry(2.18, 1.34), screen(wallpaper, 832, 512), [0, 0.78, 0.045]).castShadow = false;
  return g;
}

function phone(paint) {
  const g = new THREE.Group();
  const back = new THREE.Group(), front = new THREE.Group();
  for (const [group, x, z, angle] of [[back, -0.5, -0.12, -0.18], [front, 0.42, 0.25, 0.12]]) {
    group.position.set(x, 0, z);
    group.rotation.z = angle;
    g.add(group);
    add(group, new RoundedBoxGeometry(0.98, 2, 0.12, 10, 0.055), paint);
  }
  add(front, new RoundedBoxGeometry(0.92, 1.94, 0.02, 6, 0.009), mat("#08090b", 0.1), [0, 0, 0.055]);
  add(front, new THREE.PlaneGeometry(0.84, 1.84), screen((c, w, h) => {
    wallpaper(c, w, h);
    c.fillStyle = "#fff"; c.font = "700 118px 'Golos Text Variable', Arial"; c.textAlign = "center";
    c.fillText("10:08", w / 2, h * 0.2);
  }, 420, 920), [0, 0, 0.067]).castShadow = false;
  add(back, new RoundedBoxGeometry(0.42, 0.74, 0.06, 6, 0.028), paint, [-0.2, 0.52, 0.08]);
  for (const y of [0.7, 0.36]) {
    add(back, puck(0.14, 0.06, 0.02), metal(), [-0.2, y, 0.12], [Math.PI / 2, 0, 0]);
    add(back, puck(0.1, 0.07, 0.02), mat("#0b1424", 0.05), [-0.2, y, 0.125], [Math.PI / 2, 0, 0]);
  }
  return g;
}

function turntable(paint) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(2.4, 0.26, 1.8, 6, 0.08), paint);
  add(g, puck(0.8, 0.07, 0.02), metal(), [-0.24, 0.16, 0]);
  add(g, puck(0.77, 0.03, 0.01), mat("#0d0e10", 0.28), [-0.24, 0.21, 0]);
  for (const r of [0.34, 0.46, 0.58, 0.7]) add(g, new THREE.TorusGeometry(r, 0.004, 6, 90), mat("#3a3d43", 0.3), [-0.24, 0.226, 0], [Math.PI / 2, 0, 0]);
  add(g, puck(0.26, 0.035, 0.01), mat("#f0be4a", 0.6), [-0.24, 0.212, 0]);
  add(g, puck(0.025, 0.12, 0.01), metal(), [-0.24, 0.25, 0]);
  add(g, puck(0.15, 0.16, 0.03), dark(), [0.88, 0.2, -0.55]);
  const arm = new THREE.CatmullRomCurve3([[0.88, 0.33, -0.55], [0.86, 0.33, 0.1], [0.62, 0.29, 0.45], [0.36, 0.26, 0.52]].map((p) => new THREE.Vector3(...p)));
  add(g, new THREE.TubeGeometry(arm, 50, 0.025, 12), metal());
  add(g, new RoundedBoxGeometry(0.18, 0.06, 0.1, 3, 0.02), dark(), [0.33, 0.255, 0.53], [0, 0.3, 0]);
  for (const x of [0.78, 0.98]) add(g, puck(0.06, 0.07, 0.02), metal(), [x, 0.16, 0.66]);
  for (const x of [-0.95, 0.95]) for (const z of [-0.65, 0.65]) add(g, puck(0.12, 0.12, 0.03), dark(), [x, -0.17, z]);
  g.rotation.x = 0.42;
  const tilt = new THREE.Group();
  tilt.add(g);
  return tilt;
}

function radio(paint) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(2.3, 1.3, 0.62, 10, 0.18), paint, [0, -0.2, 0]);
  add(g, new RoundedBoxGeometry(1.1, 0.96, 0.04, 6, 0.018), mat("#efeae0", 0.6), [-0.46, -0.2, 0.31]);
  const bar = new RoundedBoxGeometry(0.94, 0.04, 0.03, 2, 0.012), ink = dark();
  for (let i = 0; i < 9; i++) add(g, bar, ink, [-0.46, -0.54 + i * 0.085, 0.33]);
  add(g, puck(0.3, 0.12, 0.04), mat("#efeae0", 0.4), [0.64, 0, 0.34], [Math.PI / 2, 0, 0]);
  add(g, new RoundedBoxGeometry(0.035, 0.2, 0.02, 2, 0.008), mat("#e4572e", 0.4), [0.7, 0.13, 0.405], [0, 0, -0.45]);
  for (const x of [0.46, 0.64, 0.82]) add(g, puck(0.06, 0.08, 0.02), metal(), [x, -0.55, 0.32], [Math.PI / 2, 0, 0]);
  const handle = new THREE.CatmullRomCurve3([[-0.85, 0.42, 0], [-0.8, 0.75, 0], [0, 0.84, 0], [0.8, 0.75, 0], [0.85, 0.42, 0]].map((p) => new THREE.Vector3(...p)));
  add(g, new THREE.TubeGeometry(handle, 80, 0.045, 14), metal());
  add(g, new THREE.CylinderGeometry(0.014, 0.018, 1.1, 12), metal(), [1.12, 0.78, -0.18], [0, 0, -0.35]);
  return g;
}

function mouse(paint) {
  const g = new THREE.Group();
  const shell = new THREE.SphereGeometry(1, 72, 48);
  const { position } = shell.attributes;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i), y = position.getY(i), z = position.getZ(i);
    // Плоское дно, высокая спинка сзади
    position.setXYZ(i, x * 0.66, y < 0 ? y * 0.16 : y * (0.62 - z * 0.16), z * 1.05);
  }
  shell.computeVertexNormals();
  add(g, shell, paint, [0, -0.2, 0]);
  add(g, new THREE.TorusGeometry(0.17, 0.065, 18, 48), dark(), [0, 0.14, 0.55], [0, Math.PI / 2, 0]);
  add(g, new RoundedBoxGeometry(0.02, 0.04, 0.34, 2, 0.008), dark(), [0, 0.35, 0.18], [0.35, 0, 0]);
  add(g, puck(0.6, 0.05, 0.02), dark(), [0, -0.36, 0]).scale.set(1, 1, 1.55);
  g.scale.setScalar(1.15);
  g.rotation.set(0.3, 0.5, 0);
  const tilt = new THREE.Group();
  tilt.add(g);
  return tilt;
}

function projector(paint) {
  const g = new THREE.Group();
  add(g, new RoundedBoxGeometry(1.7, 1.15, 1.3, 12, 0.24), paint, [0, 0.1, 0]);
  add(g, puck(0.42, 0.14, 0.04), metal(), [-0.28, 0.14, 0.66], [Math.PI / 2, 0, 0]);
  add(g, puck(0.36, 0.18, 0.04), dark(), [-0.28, 0.14, 0.68], [Math.PI / 2, 0, 0]);
  const lens = add(g, new THREE.SphereGeometry(0.27, 48, 32), mat("#fff3d8", 0.05, 0, { emissive: "#ffe2a8", emissiveIntensity: 0.9 }), [-0.28, 0.14, 0.75]);
  lens.scale.z = 0.3;
  const slot = new RoundedBoxGeometry(0.36, 0.035, 0.03, 2, 0.012), ink = dark();
  for (let i = 0; i < 6; i++) add(g, slot, ink, [0.48, -0.1 + i * 0.1, 0.65]);
  add(g, puck(0.3, 0.06, 0.02), dark(), [0, 0.7, 0]);
  for (const angle of [0.5, 2.6, 4.7]) add(g, new THREE.CylinderGeometry(0.035, 0.03, 0.62, 14), metal(), [Math.cos(angle) * 0.42, -0.7, Math.sin(angle) * 0.36], [Math.sin(angle) * 0.35, 0, -Math.cos(angle) * -0.35]);
  return g;
}

// Открытая коробка с товарами: [товар, цвет]
const SAMPLE = [["headphones", "#efeae0"], ["lamp", "#f0be4a"], ["camera", "#2f6f5e"], ["speaker", "#d8412f"]];
function parcel(_, goods = SAMPLE) {
  const g = new THREE.Group();
  const card = mat("#d9a066", 0.85), inner = mat("#b9824c", 0.95);
  const w = 1.9, h = 0.95, d = 1.3, t = 0.05, y = -0.58;
  for (const s of [-1, 1]) {
    add(g, new THREE.BoxGeometry(w, h, t), card, [0, y, (s * d) / 2]);
    add(g, new THREE.BoxGeometry(t, h, d), card, [(s * w) / 2, y, 0]);
    const long = new THREE.Group(), short = new THREE.Group();
    long.position.set(0, y + h / 2, (s * d) / 2);
    long.rotation.x = s * 0.6;
    add(long, new THREE.BoxGeometry(w, 0.03, 0.5), card, [0, 0, s * 0.25]);
    short.position.set((s * w) / 2, y + h / 2, 0);
    short.rotation.z = -s * 0.45;
    add(short, new THREE.BoxGeometry(0.5, 0.03, d), card, [s * 0.25, 0, 0]);
    g.add(long, short);
  }
  add(g, new THREE.BoxGeometry(w, 0.05, d), inner, [0, y - h / 2 + 0.025, 0]);
  const label = add(g, new THREE.PlaneGeometry(0.86, 0.34), screen((c, cw, ch) => {
    c.fillStyle = "#fff"; c.fillRect(0, 0, cw, ch);
    c.fillStyle = "#17181b"; c.font = "800 120px 'Unbounded Variable', Arial"; c.textAlign = "center";
    c.fillText("Растр", cw / 2, ch * 0.68);
  }, 512, 202), [0.35, -0.72, d / 2 + 0.03]);
  label.castShadow = false;
  pack(g, goods.slice(0, 5), y + h / 2);
  // Конфетти после оплаты
  let bits = [], start = 0;
  g.userData.set = (state) => {
    if (state !== "party") return;
    const paper = new THREE.PlaneGeometry(0.1, 0.06);
    const colors = ["#d8412f", "#f0be4a", "#fff", "#24406b", "#e8825a"].map((color) => new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
    bits = Array.from({ length: 90 }, (_, i) => {
      const bit = add(g, paper, colors[i % colors.length]);
      bit.castShadow = false;
      bit.visible = false;
      const side = Math.random() * Math.PI * 2, push = 0.3 + Math.random() * 1.1;
      bit.userData = { x: Math.cos(side) * push, y: 2.4 + Math.random() * 1.9, z: Math.sin(side) * push * 0.7, spin: 3 + Math.random() * 8 };
      return bit;
    });
    start = 0;
  };
  g.userData.live = (time, calm) => {
    if (!bits.length || calm) return;
    start ||= time + 450; // сначала коробка выезжает на место
    const t = (time - start) / 1000;
    for (const bit of bits) {
      const { x, y, z, spin } = bit.userData;
      bit.visible = t > 0 && t < 3;
      bit.position.set(x * t, -0.2 + y * t - 1.7 * t * t, z * t);
      bit.rotation.set(spin * t, spin * t * 0.7, spin);
      bit.scale.setScalar(Math.min(1, Math.max((3 - t) * 2, 0.01)));
    }
  };
  return g;
}

// Раскладывает товары по коробке: каждый подгоняется под своё место и выглядывает над краем
const STAND = { keyboard: [0, 0, 1.35], turntable: [0.95, 0, 0], mouse: [0.7, 0, 0] };
const PLACES = [[], [[0, 0]], [[-0.44, 0], [0.44, 0]], [[-0.46, -0.28], [0.42, -0.28], [0.02, 0.3]],
  [[-0.46, -0.28], [0.42, -0.28], [-0.4, 0.32], [0.44, 0.32]], [[-0.6, -0.3], [0, -0.34], [0.6, -0.3], [-0.36, 0.32], [0.42, 0.32]]];
function pack(box, goods, rim, [low, high] = [0.35, 0.14]) {
  const width = [0, 1.6, 1.1, 1.1, 1, 0.9][goods.length];
  goods.forEach(([id, color], i) => {
    const [x, z] = PLACES[goods.length][i];
    const front = z > 0;
    const item = new THREE.Group();
    item.add(builders[id](mat(color, 0.42, 0, { clearcoat: 0.35, clearcoatRoughness: 0.4 })));
    item.rotation.set(...(STAND[id] ?? [0, 0, 0]));
    item.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(item).getSize(new THREE.Vector3());
    const scale = Math.min(width / size.x, (front ? 0.8 : 1.6) / size.y, (goods.length > 2 ? 0.95 : 1.15) / size.z);
    item.scale.setScalar(scale);
    item.updateMatrixWorld(true);
    const { min, max } = new THREE.Box3().setFromObject(item);
    item.position.set(x - (min.x + max.x) / 2, rim - (max.y - min.y) * (front ? low : high) - min.y, z - (min.z + max.z) / 2);
    box.add(item);
  });
}

// Два сообщения для страницы контактов
function chat(paint) {
  const g = new THREE.Group();
  const bubble = (material, dot, x, y, z, w, side) => {
    const b = new THREE.Group();
    b.position.set(x, y, z);
    b.rotation.z = -side * 0.05;
    add(b, new RoundedBoxGeometry(w, 0.86, 0.42, 12, 0.2), material);
    add(b, new THREE.ConeGeometry(0.2, 0.46, 40), material, [side * (w / 2 - 0.36), -0.52, 0], [Math.PI, 0, side * 0.35]).scale.z = 0.7;
    for (const i of [-1, 0, 1]) add(b, new THREE.SphereGeometry(0.085, 32, 24), dot, [i * 0.3, 0, 0.2]);
    g.add(b);
  };
  bubble(paint, mat("#fff", 0.4), -0.28, 0.5, -0.12, 1.75, -1);
  bubble(mat("#fff", 0.35, 0, { clearcoat: 0.35 }), dark(), 0.32, -0.48, 0.28, 1.6, 1);
  return g;
}

// Терминал с картой для страницы оплаты. Состояния: wait, busy, paid, declined
function terminal(paint) {
  const g = new THREE.Group(), body = new THREE.Group();
  body.position.x = -0.32;
  body.rotation.x = -0.16;
  g.add(body);
  add(body, new RoundedBoxGeometry(1.2, 2, 0.36, 12, 0.15), paint);
  add(body, new RoundedBoxGeometry(1.02, 0.86, 0.04, 6, 0.018), dark(), [0, 0.44, 0.18]);
  const canvas = document.createElement("canvas");
  canvas.width = 480; canvas.height = 384;
  const c = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  add(body, new THREE.PlaneGeometry(0.92, 0.74), new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }), [0, 0.44, 0.203]).castShadow = false;
  const key = new RoundedBoxGeometry(0.25, 0.13, 0.07, 4, 0.03), grey = mat("#3a3c42", 0.5);
  for (let i = 0; i < 9; i++) add(body, key, grey, [(i % 3 - 1) * 0.33, -0.16 - Math.floor(i / 3) * 0.19, 0.19]);
  ["#d8412f", "#f0be4a", "#2f8f6b"].forEach((color, i) => add(body, key, mat(color, 0.4), [(i - 1) * 0.33, -0.75, 0.19]));
  // Чек прячется в корпусе и выезжает после оплаты
  const bill = add(body, new THREE.BoxGeometry(0.72, 0.8, 0.012), mat("#fff", 0.9), [0, 0.5, -0.05]);
  const card = new THREE.Group();
  g.add(card);
  add(card, new RoundedBoxGeometry(1, 0.63, 0.03, 6, 0.014), mat("#24406b", 0.35, 0, { clearcoat: 0.6 }));
  add(card, new THREE.PlaneGeometry(0.96, 0.59), screen((p, w, h) => {
    p.fillStyle = "#24406b"; p.fillRect(0, 0, w, h);
    for (const [color, x, r] of [["#efbe4a", 0.62, 0.34], ["#e4572e", 0.96, 0.46]]) { p.fillStyle = color; p.beginPath(); p.arc(w * x, h * 1.1, w * r, 0, 7); p.fill(); }
    p.fillStyle = "#e9d9a8"; p.fillRect(w * 0.08, h * 0.16, w * 0.14, h * 0.17);
  }, 512, 315), [0, 0, 0.017]).castShadow = false;

  let state = "wait";
  const draw = (step = 0) => {
    const [back, ink] = { paid: ["#2f8f6b", "#fff"], declined: ["#d8412f", "#fff"] }[state] ?? ["#dff0e8", "#17181b"];
    c.fillStyle = back; c.fillRect(0, 0, 480, 384);
    c.fillStyle = c.strokeStyle = ink;
    c.lineWidth = 26; c.lineCap = c.lineJoin = "round"; c.textAlign = "center";
    c.font = "700 58px 'Golos Text Variable', Arial";
    c.fillText({ wait: "Приложите карту", busy: "Проверяем", paid: "Оплачено", declined: "Отказ" }[state], 240, 330, 440);
    c.beginPath();
    if (state === "paid") { c.moveTo(165, 150); c.lineTo(220, 205); c.lineTo(320, 90); }
    if (state === "declined") { c.moveTo(185, 90); c.lineTo(295, 200); c.moveTo(295, 90); c.lineTo(185, 200); }
    if (state === "wait") for (const r of [40, 85, 130]) { c.moveTo(150 + r * 0.71, 150 - r * 0.71); c.arc(150, 150, r, -Math.PI / 4, Math.PI / 4); }
    c.stroke();
    if (state === "busy") for (const i of [0, 1, 2]) { c.globalAlpha = i === step ? 1 : 0.25; c.beginPath(); c.arc(140 + i * 100, 150, 26, 0, 7); c.fill(); c.globalAlpha = 1; }
    texture.needsUpdate = true;
  };
  draw();
  let last = 0, pulse = -1;
  const far = [0.98, -0.1, 0.42, -0.5], close = [0.1, 0.3, 0.72, -0.12];
  card.position.set(...far);
  g.userData.set = (next) => { state = next; draw(); };
  g.userData.live = (time, calm) => {
    const ease = calm ? 1 : 1 - Math.exp(-Math.min((time - last) / 1000, 0.05) * 6);
    last = time;
    const [x, y, z, turn] = state === "busy" ? close : far;
    const float = calm ? 0 : Math.sin(time / (state === "busy" ? 160 : 700)) * 0.04;
    for (const [axis, value] of [["x", x], ["y", y + float], ["z", z]]) card.position[axis] += (value - card.position[axis]) * ease;
    card.rotation.y += (turn - card.rotation.y) * ease;
    card.rotation.z += ((state === "busy" ? 0 : -0.12) - card.rotation.z) * ease;
    bill.position.y += ((state === "paid" ? 1.18 : 0.5) - bill.position.y) * ease * 0.6;
    const step = Math.floor(time / 260) % 3;
    if (state === "busy" && step !== pulse) draw(pulse = step);
  };
  return g;
}

// Сердце с избранными товарами на подставке
function wish(paint, goods = []) {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, -1);
  shape.bezierCurveTo(-0.5, -0.62, -1.15, -0.2, -1.15, 0.35);
  shape.bezierCurveTo(-1.15, 0.78, -0.86, 1, -0.56, 1);
  shape.bezierCurveTo(-0.3, 1, -0.1, 0.86, 0, 0.64);
  shape.bezierCurveTo(0.1, 0.86, 0.3, 1, 0.56, 1);
  shape.bezierCurveTo(0.86, 1, 1.15, 0.78, 1.15, 0.35);
  shape.bezierCurveTo(1.15, -0.2, 0.5, -0.62, 0, -1);
  const love = add(g, new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelSize: 0.13, bevelThickness: 0.15, bevelSegments: 12, curveSegments: 40 }), paint, [0, 0.3, -0.85]);
  add(g, puck(1.2, 0.16, 0.05), mat("#fff", 0.45), [0, -0.96, 0]);
  pack(g, goods.slice(0, 5), -0.88, [0, 0]);
  g.userData.live = (time, calm) => {
    const beat = calm ? 0 : Math.max(Math.sin(time / 260), 0) ** 6 * (Math.sin(time / 520) > 0 ? 1 : 0.4);
    love.scale.setScalar(1 + beat * 0.045);
  };
  return g;
}

// Фургон доставки для профиля. Состояние go: уезжает с заказом и возвращается
function van(paint) {
  const g = new THREE.Group(), body = new THREE.Group(), white = mat("#f7f6f3", 0.4, 0, { clearcoat: 0.4 }), glass = mat("#24303c", 0.12, 0.2);
  g.add(body);
  add(body, new RoundedBoxGeometry(1.72, 1.16, 1.02, 10, 0.1), paint, [-0.42, 0.12, 0]);
  add(body, new RoundedBoxGeometry(0.86, 0.84, 0.96, 10, 0.16), white, [0.82, -0.05, 0]);
  add(body, new RoundedBoxGeometry(2.62, 0.16, 0.9, 6, 0.06), dark(), [-0.02, -0.48, 0]);
  add(body, new RoundedBoxGeometry(0.06, 0.36, 0.78, 6, 0.028), glass, [1.23, 0.12, 0]);
  const lamp = mat("#fff4c8", 0.2);
  for (const s of [-1, 1]) {
    add(body, new RoundedBoxGeometry(0.42, 0.34, 0.03, 6, 0.014), glass, [0.92, 0.13, s * 0.475]);
    add(body, new THREE.SphereGeometry(0.075, 24, 16), lamp, [1.23, -0.24, s * 0.32]);
    const text = add(body, new THREE.PlaneGeometry(1.24, 0.42), screen((c, w, h) => {
      c.fillStyle = "#17181b"; c.font = "800 118px 'Unbounded Variable', Arial"; c.textAlign = "center";
      c.fillText("Растр", w / 2, h * 0.68);
    }, 512, 174), [-0.42, 0.16, s * 0.516], [0, s < 0 ? Math.PI : 0, 0]);
    text.material.transparent = true;
    text.castShadow = false;
  }
  const wheels = [];
  for (const x of [-0.82, 0.8]) for (const s of [-1, 1]) {
    const wheel = new THREE.Group();
    wheel.position.set(x, -0.56, s * 0.43);
    add(wheel, new THREE.CylinderGeometry(0.27, 0.27, 0.2, 48), dark(), [0, 0, 0], [Math.PI / 2, 0, 0]);
    add(wheel, new THREE.CylinderGeometry(0.13, 0.13, 0.22, 32), metal(), [0, 0, 0], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 5; i++) add(wheel, new THREE.CylinderGeometry(0.018, 0.018, 0.24, 12), dark(), [Math.cos(i * 1.257) * 0.08, Math.sin(i * 1.257) * 0.08, 0], [Math.PI / 2, 0, 0]);
    g.add(wheel);
    wheels.push(wheel);
  }
  let ride = 0, last = 0, x = 0;
  g.userData.set = () => { ride = 1; };
  g.userData.live = (time, calm) => {
    const step = Math.min((time - last) / 1000, 0.05);
    last = time;
    if (calm) return;
    ride = Math.max(ride - step / 1.9, 0);
    const t = 1 - ride, before = x;
    // Первая половина: уезжает вперёд, вторая: возвращается сзади
    x = !ride ? 0 : t < 0.5 ? 6.5 * (t * 2) ** 2 : -6.5 * (2 - t * 2) ** 2;
    g.position.x = x;
    const speed = ride ? Math.min(Math.abs(x - before), 0.3) : 0;
    for (const wheel of wheels) wheel.rotation.z -= speed / 0.27;
    body.position.y = Math.sin(time / 90) * 0.006;
    body.rotation.z = ride ? (t < 0.5 ? 0.035 : -0.025) : body.rotation.z * 0.9;
  };
  return g;
}

// Стена автотестов для мониторинга: один кубик на один тест
function wall(_, results = []) {
  const g = new THREE.Group();
  const looks = { passed: mat("#2f8f63", 0.35, 0, { clearcoat: 0.5 }), failed: mat("#d8412f", 0.35, 0, { clearcoat: 0.5 }), wait: mat("#f3f2ef", 0.6) };
  const cols = Math.max(Math.ceil(Math.sqrt(results.length * 1.7)), 1), step = 2.9 / cols, size = step * 0.86;
  const box = new RoundedBoxGeometry(size, size, size, 5, size * 0.16);
  results.forEach((result, i) => {
    const cube = add(g, box, looks[result], [((i % cols) - (cols - 1) / 2) * step, -1.06 + size / 2 + Math.floor(i / cols) * step, result === "failed" ? size * 0.45 : 0]);
    cube.userData.delay = i * 28;
  });
  let start = 0;
  g.userData.live = (time, calm) => {
    start ||= time;
    for (const cube of g.children) cube.scale.setScalar(calm ? 1 : THREE.MathUtils.clamp((time - start - cube.userData.delay) / 260, 0.01, 1));
  };
  return g;
}

const builders = { wall, van, wish, terminal, parcel, chat, headphones, speaker, lamp, keyboard, watch, camera, laptop, phone, turntable, radio, mouse, projector };

export function build(name, color, goods) {
  const paint = mat(color, 0.42, 0, { clearcoat: 0.35, clearcoatRoughness: 0.4 });
  const group = new THREE.Group();
  group.add(builders[name](paint, goods));
  group.userData = { name, paint };
  return group;
}
