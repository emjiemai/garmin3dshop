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
  const type = { geo, mat, w, h, d, kind, tex: art.tex };
  cache.set(key, type);
  return type;
}

// Once the shop is built, every box design is copied into one shared picture
// and all boxes switch to a single material, so they can be baked together.
export function packBoxes(root) {
  // boxes are small on screen: half resolution keeps the sheet under the
  // 4096-pixel texture limit many phones have
  const types = [...cache.values()].filter((t) => !t.packed), W = 2048, GAP = 2, S = 0.5;
  if (!types.length) return null;
  let x = 0, y = 0, rowH = 0;
  const spots = types.map((t) => {
    const w = Math.ceil(t.tex.image.width * S), h = Math.ceil(t.tex.image.height * S);
    if (x + w > W) { x = 0; y += rowH + GAP; rowH = 0; }
    const at = [x, y]; x += w + GAP; rowH = Math.max(rowH, h);
    return at;
  });
  const c = document.createElement('canvas'); c.width = W; c.height = y + rowH;
  const g = c.getContext('2d');
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = types[0].tex.anisotropy;
  const shared = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.55, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.16 });
  const swap = new Map();
  types.forEach((t, i) => {
    const [px, py] = spots[i], iw = Math.ceil(t.tex.image.width * S), ih = Math.ceil(t.tex.image.height * S);
    g.drawImage(t.tex.image, px, py, iw, ih);
    const uv = t.geo.attributes.uv;
    for (let v = 0; v < uv.count; v++) uv.setXY(v, (px + uv.getX(v) * iw) / c.width, 1 - (py + (1 - uv.getY(v)) * ih) / c.height);
    uv.needsUpdate = true;
    swap.set(t.mat, shared); t.tex.dispose(); t.mat.dispose();
    t.mat = shared; t.tex = tex; t.packed = true;
  });
  root.traverse((o) => { if (o.material && swap.has(o.material)) o.material = shared; });
  return shared;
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
