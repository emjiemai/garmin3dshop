import * as THREE from 'three';
import { productById } from './catalog.js';
import { boxArt } from './art.js';

// Retail boxes. Each box type is one geometry + one texture atlas, drawn
// instanced, so a full cabinet costs only a handful of draw calls.

// w, h, d in metres by product kind.
const SIZE = {
  watch: [0.096, 0.1, 0.085], band: [0.056, 0.125, 0.03], handheld: [0.1, 0.165, 0.07], messenger: [0.1, 0.125, 0.06],
  bike: [0.12, 0.125, 0.07], radar: [0.066, 0.17, 0.06], hrm: [0.075, 0.1, 0.07], launch: [0.135, 0.135, 0.1],
  tablet: [0.17, 0.12, 0.09], fish: [0.3, 0.22, 0.16], scale: [0.34, 0.36, 0.05], camera: [0.1, 0.11, 0.08], phones: [0.15, 0.14, 0.09], plain: [0.13, 0.12, 0.09],
};

const cache = new Map();
const m = new THREE.Object3D();

// `over` tweaks one box: { size, strap, case, accent, tone, name, kind }
export function boxType(id, over = {}) {
  const key = id + JSON.stringify(over);
  if (cache.has(key)) return cache.get(key);
  const p = productById.get(id);
  const kind = over.kind ?? p?.look.kind ?? 'plain';
  const [w, h, d] = over.size ?? SIZE[kind];
  const art = boxArt(kind, { ...p?.look, ...over }, over.name ?? p?.name ?? '', w / h, over.tone);
  const total = art.front + art.side + art.top;
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  // face order: +x, -x, +y, -y, +z, -z
  const range = { front: [0, art.front], side: [art.front, art.side], top: [art.front + art.side, art.top] };
  ['side', 'side', 'top', 'side', 'front', 'side'].forEach((name, f) => {
    const [u0, uw] = range[name];
    for (let v = f * 4; v < f * 4 + 4; v++) uv.setX(v, (u0 + 1 + uv.getX(v) * (uw - 2)) / total);
  });
  const mat = new THREE.MeshStandardMaterial({ map: art.tex, roughness: 0.55, emissive: '#ffffff', emissiveMap: art.tex, emissiveIntensity: 0.16 });
  const type = { geo, mat, w, h, d, kind };
  cache.set(key, type);
  return type;
}

export function singleBox(type, pid) {
  const b = new THREE.Mesh(type.geo, type.mat);
  b.castShadow = b.receiveShadow = true;
  if (pid) b.userData.pid = pid;
  return b;
}

// A block of identical boxes. x0 is the left edge, y the shelf, z the front face.
// Pyramid stacks shift every other row and lose a box per row, as in the shop.
export function stack(type, { x0, y, z, cols, rows = 1, deep = 1, pyramid = false, gap = 0.006, stepBack = 0, pid }) {
  const { w, h, d } = type, pitch = w + (pyramid ? 0.022 : gap), list = [];
  for (let k = 0; k < deep; k++) for (let r = 0; r < rows; r++) {
    const n = pyramid ? cols - r : cols;
    for (let c = 0; c < n; c++) list.push([x0 + w / 2 + c * pitch + (pyramid ? (r * pitch) / 2 : 0), y + h / 2 + r * h, z - d / 2 - k * (d + 0.004) - r * stepBack]);
  }
  const inst = new THREE.InstancedMesh(type.geo, type.mat, list.length);
  list.forEach(([x, yy, zz], i) => {
    const j = Math.sin(i * 12.9 + x0 * 78) * 0.5; // tiny hand-placed wobble
    m.position.set(x, yy, zz); m.rotation.set(0, j * 0.07, 0); m.updateMatrix(); inst.setMatrixAt(i, m.matrix);
  });
  inst.castShadow = inst.receiveShadow = true;
  inst.computeBoundingSphere();
  if (pid) inst.userData.pid = pid;
  inst.userData.center = new THREE.Vector3(x0 + ((cols - 1) * pitch + w) / 2, y + h / 2, z);
  return inst;
}

export const stackWidth = (type, cols, pyramid) => (cols - 1) * (type.w + (pyramid ? 0.022 : 0.006)) + type.w;
