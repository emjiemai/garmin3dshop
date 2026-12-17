import * as THREE from 'three';
import ATLAS from './assets/atlas.json';
import atlasUrl from './assets/atlas.webp';

// Real product photos from garmin.com stand in for the 3D models. Their white
// studio backgrounds are cut away ahead of time by scripts/build-atlas.mjs
// (npm run atlas), which packs every product into one picture, the atlas, so
// the shop loads one file and draws every product together in a single call.
// In the shop each photo turns about its upright axis to face you, the way a
// product on a stand reads from wherever you look at it.

// full-size photos, fetched only when the product page asks for one
const URLS = import.meta.glob('./assets/products/*.webp', { query: '?url', import: 'default' });
const info = new Map(); // id → { u0, v0, u1, v1, aspect, x, y, w, h }
let atlas, atlasImg, shopMat;

// how big each kind of product stands, by its longest side in metres
const SIZE = { watch: 0.14, band: 0.12, bike: 0.11, handheld: 0.17, messenger: 0.1, radar: 0.12, hrm: 0.16, launch: 0.1, tablet: 0.2, fish: 0.27 };
// a shelf may show another colourway of the product: look.photo names its
// picture (id--variant; Vite will not serve file names with a tilde)
const key = (p) => p.look.photo || p.id;
export const hasPhoto = (p) => info.has(key(p)) && p.look.kind in SIZE;

// Called once before the shop is built.
export async function loadPhotos() {
  atlasImg = await new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = atlasUrl; });
  if (!atlasImg) { console.warn('[photos] atlas missing: products fall back to 3D models'); return; }
  const { width: W, height: H, items } = ATLAS;
  for (const [id, r] of Object.entries(items)) info.set(id, { ...r, u0: r.x / W, u1: (r.x + r.w) / W, v0: 1 - (r.y + r.h) / H, v1: 1 - r.y / H });
  if (import.meta.env.DEV) {
    const loose = Object.keys(URLS).map((p) => p.match(/([^/]+)\.webp$/)[1]).filter((id) => !info.has(id));
    if (loose.length) console.warn(`[photos] not in the atlas yet (run npm run atlas): ${loose.join(', ')}`);
  }
  atlas = new THREE.Texture(atlasImg);
  atlas.colorSpace = THREE.SRGBColorSpace;
  atlas.anisotropy = 4;
  atlas.needsUpdate = true;
}

// The photo's pixels already carry studio light, so the material is unlit;
// the vertex shader turns each picture to face the camera about the vertical.
function material() {
  if (shopMat) return shopMat;
  shopMat = new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, toneMapped: false, color: '#f2f2f2', side: THREE.DoubleSide });
  shopMat.alphaToCoverage = true;
  shopMat.userData.keep = ['bb'];
  shopMat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 bb;').replace('#include <project_vertex>', `
      vec4 cw = modelMatrix * vec4( transformed, 1.0 );
      float sc = length( modelMatrix[0].xyz );
      vec3 toCam = cameraPosition - cw.xyz; toCam.y = 0.0;
      vec3 fwd = normalize( toCam + vec3( 1e-5, 0.0, 0.0 ) );
      cw.xyz += ( vec3( fwd.z, 0.0, -fwd.x ) * bb.x + vec3( 0.0, bb.y, 0.0 ) ) * sc;
      vec4 mvPosition = viewMatrix * cw;
      gl_Position = projectionMatrix * mvPosition;`);
  };
  shopMat.customProgramCacheKey = () => 'photo-billboard';
  return shopMat;
}

function dims(p) {
  const { aspect } = info.get(key(p)), S = p.look.photoSize || SIZE[p.look.kind];
  return aspect >= 1 ? [S, S / aspect] : [S * aspect, S];
}
const quadUV = (I) => [[I.u0, I.v0], [I.u1, I.v0], [I.u1, I.v1], [I.u0, I.v1]];

// ── watches in relief ────────────────────────────────
// A watch is shaped in 3D from its own photo: the case domes out and the strap
// curves back the way it does round a stand, and the real photo lies on the
// front. Behind it, layers of the same cut-out in dark give the case and strap
// their thickness, so from the side it reads as a solid watch, not a card.
const RELIEF = new Set(['watch']);
// mesh detail: the battery-saver setting (phones) gets fewer, coarser layers
let detail = { face: 20, layers: 8, grid: 9 };
export function setPhotoQuality(q) { detail = q === 'low' ? { face: 12, layers: 4, grid: 6 } : { face: 20, layers: 8, grid: 9 }; }
let alphaCtx;
// where the case sits in the photo: the run of rows nearly as wide as the widest
function caseOf(I) {
  if (!alphaCtx) { const c = document.createElement('canvas'); c.width = atlasImg.width; c.height = atlasImg.height; alphaCtx = c.getContext('2d', { willReadFrequently: true }); alphaCtx.drawImage(atlasImg, 0, 0); }
  const px = alphaCtx.getImageData(I.x, I.y, I.w, I.h).data, rows = [];
  for (let y = 0; y < I.h; y++) { let n = 0; for (let x = 0; x < I.w; x++) if (px[(y * I.w + x) * 4 + 3] > 128) n++; rows.push(n); }
  const max = Math.max(...rows); let y0 = -1, y1 = -1;
  rows.forEach((n, y) => { if (n >= max * 0.72) { if (y0 < 0) y0 = y; y1 = y; } });
  // as fractions of the photo's height, measured from its bottom
  return { cy: 1 - (y0 + y1) / 2 / I.h, r: Math.max((y1 - y0) / 2, max * 0.42) / I.h };
}
// ── a real watch's face and colours, read off its photo ──
// The 3D watches on the display counters take their screen from the photo
// (the dial, stretched from the 3/4 view back to round) and their strap and
// bezel colours from the pixels beside it, so each colourway looks like itself.
const traits = new Map();
export function watchTraits(p) {
  const k = key(p), I = info.get(k);
  if (!I || p.look.kind !== 'watch') return null;
  if (traits.has(k)) return traits.get(k);
  caseOf(I);
  const px = alphaCtx.getImageData(I.x, I.y, I.w, I.h).data, A = (x, y) => px[(y * I.w + x) * 4 + 3];
  const rows = []; for (let y = 0; y < I.h; y++) { let n = 0; for (let x = 0; x < I.w; x++) if (A(x, y) > 128) n++; rows.push(n); }
  const max = Math.max(...rows); let y0 = -1, y1 = -1, top = -1, bot = -1;
  rows.forEach((n, y) => { if (n > 4) { if (top < 0) top = y; bot = y; } if (n >= max * 0.72) { if (y0 < 0) y0 = y; y1 = y; } });
  const cy = Math.round((y0 + y1) / 2), rv = Math.max((y1 - y0) / 2, max * 0.42);
  let xl = -1, xr = -1; for (let x = 0; x < I.w; x++) if (A(x, cy) > 128) { if (xl < 0) xl = x; xr = x; }
  const cx = Math.round((xl + xr) / 2), R = (xr - xl) / 2; // the case is about as wide as it is round
  // the median colour of the opaque pixels in a small square
  const at = (x0, y0) => {
    const got = [];
    for (let y = y0 - 3; y <= y0 + 3; y++) for (let x = x0 - 3; x <= x0 + 3; x++) { if (x < 0 || y < 0 || x >= I.w || y >= I.h) continue; const i = (y * I.w + x) * 4; if (px[i + 3] > 200) got.push([px[i], px[i + 1], px[i + 2]]); }
    if (!got.length) return null;
    got.sort((a, b) => a[0] + a[1] + a[2] - (b[0] + b[1] + b[2]));
    const [r, g, b] = got[got.length >> 1];
    return '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  };
  const strap = at(cx, Math.round(top + (y0 - top) * 0.5)) ?? at(cx, Math.round(y1 + (bot - y1) * 0.5)) ?? '#222428';
  // the rim, read at four points clear of the side buttons; the middle one by brightness wins
  const lum = (h) => parseInt(h.slice(1, 3), 16) + parseInt(h.slice(3, 5), 16) + parseInt(h.slice(5, 7), 16);
  const rim = [115, 140, 220, 245].map((d) => at(Math.round(cx + DIAL.dx * R + Math.cos((d * Math.PI) / 180) * R * DIAL.bezel), Math.round(cy - Math.sin((d * Math.PI) / 180) * R * DIAL.bezel))).filter(Boolean).sort((p, q) => lum(p) - lum(q));
  const bezel = rim[rim.length >> 1] ?? '#3a3d42';
  // the dial: an ellipse in the 3/4 photo, drawn square so a round screen shows it round
  const ry = R * DIAL.r, rx = ry * DIAL.squash, S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const g = cv.getContext('2d'); g.fillStyle = '#050506'; g.fillRect(0, 0, S, S);
  g.drawImage(alphaCtx.canvas, I.x + cx + DIAL.dx * R - rx, I.y + cy - ry, rx * 2, ry * 2, 0, 0, S, S);
  const dial = new THREE.CanvasTexture(cv); dial.colorSpace = THREE.SRGBColorSpace; dial.anisotropy = 4;
  const t = { strap, bezel, dial, debug: { cx, cy, rv, rx, ry, top, bot } };
  traits.set(k, t); return t;
}
// dial size against the case's half width, how much narrower the 3/4 view
// makes it, how far right of the case's middle it sits (left when negative),
// and how far out from it the rim colour is read
export const DIAL = { r: 0.65, squash: 0.92, dx: -0.15, bezel: 0.9 };
// ── a handheld as a solid, from its photo ────────────
// Garmin shoots the handhelds nearly face on, so the cut-out's outline is the
// device's own: it is traced row by row (antenna, grips and all), extruded to
// the device's thickness with rounded edges, and the photo laid on the front.
// The sides and back take the body colour read off the photo.
let faceMat;
export function solidDevice(p, depth = 0.03) {
  const I = info.get(key(p));
  if (!I || !(p.look.kind === 'handheld' || p.look.kind === 'messenger')) return null;
  caseOf(I);
  const px = alphaCtx.getImageData(I.x, I.y, I.w, I.h).data, A = (x, y) => px[(y * I.w + x) * 4 + 3] > 128;
  const [w, h] = dims(p), k = h / I.h, X = (x) => (x - I.w / 2) * k, Y = (y) => (I.h / 2 - y) * k;
  // left edge top to bottom, then the right edge back up
  const left = [], right = [], N = Math.min(I.h, 110);
  for (let j = 0; j <= N; j++) {
    const y = Math.min(I.h - 1, Math.round((j / N) * (I.h - 1)));
    let xl = -1, xr = -1; for (let x = 0; x < I.w; x++) if (A(x, y)) { if (xl < 0) xl = x; xr = x; }
    if (xl < 0 || xr - xl < 2) continue;
    left.push(new THREE.Vector2(X(xl), Y(y))); right.push(new THREE.Vector2(X(xr + 1), Y(y)));
  }
  if (left.length < 4) return null;
  const shape = new THREE.Shape([...left, ...right.reverse()]);
  const bv = 0.0022, geo = new THREE.ExtrudeGeometry(shape, { depth: depth - bv * 2, bevelEnabled: true, bevelThickness: bv, bevelSize: bv * 0.6, bevelOffset: -bv * 0.6, bevelSegments: 2, curveSegments: 1 });
  geo.translate(0, 0, -(depth - bv * 2) / 2);
  // the body colour: the middle of the lower grip, just in from the left edge
  const sample = (fx, fy) => { const x = Math.round(I.w * fx), y = Math.round(I.h * fy), i = (y * I.w + x) * 4; return px[i + 3] > 200 ? [px[i], px[i + 1], px[i + 2]] : null; };
  let body = null; for (let fx = 0.06; fx < 0.3 && !body; fx += 0.02) body = sample(fx, 0.8);
  const bodyHex = '#' + (body ?? [32, 33, 36]).map((v) => v.toString(16).padStart(2, '0')).join('');
  // front cap: the photo; back cap: one body-coloured pixel of it
  const pos = geo.attributes.position, uv = geo.attributes.uv, cap = geo.groups.find((g) => g.materialIndex === 0);
  const bx = I.u0 + 0.12 * (I.u1 - I.u0), by = I.v0 + 0.2 * (I.v1 - I.v0);
  for (let i = cap.start; i < cap.start + cap.count; i++) {
    if (pos.getZ(i) > 0) uv.setXY(i, I.u0 + (pos.getX(i) / w + 0.5) * (I.u1 - I.u0), I.v0 + (pos.getY(i) / h + 0.5) * (I.v1 - I.v0));
    else uv.setXY(i, bx, by);
  }
  faceMat ??= new THREE.MeshBasicMaterial({ map: atlas, toneMapped: false, color: '#f2f2f2' });
  const sideMat = new THREE.MeshStandardMaterial({ color: bodyHex, roughness: 0.75, metalness: 0.05 });
  const dev = new THREE.Mesh(geo, [faceMat, sideMat]);
  dev.castShadow = true;
  return { dev, h, w };
}
let reliefMats;
function mats() {
  return reliefMats ??= {
    face: new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, toneMapped: false, color: '#f2f2f2' }),
    body: new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, toneMapped: false, color: '#3a3c41', side: THREE.DoubleSide }),
    back: new THREE.MeshBasicMaterial({ map: atlas, alphaTest: 0.5, toneMapped: false, color: '#202226', side: THREE.DoubleSide }),
  };
}
function reliefProduct(p, I, w, h, base, g) {
  const C = caseOf(I), cy = C.cy * h, rc = C.r * h;
  const strapEnd = Math.max(cy, h - cy) - rc * 0.8, K = strapEnd > 0 ? 0.03 / (strapEnd * strapEnd) : 0;
  // front surface height and how thick the watch is under each point
  const front = (x, y) => {
    const dy = y - cy, d = Math.hypot(x, dy), s = Math.max(0, Math.abs(dy) - rc * 0.8);
    return 0.004 + (d < rc ? 0.007 * Math.sqrt(1 - (d / rc) ** 2) : 0) - K * s * s;
  };
  const thick = (x, y) => (Math.hypot(x, y - cy) < rc * 0.98 ? 0.013 : 0.0035);
  const sheet = (depth, mat, N) => {
    const pos = [], uv = [], idx = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const u = i / N, v = j / N, x = (u - 0.5) * w, y = v * h;
      pos.push(x, base + y, front(x, y) - thick(x, y) * depth);
      uv.push(I.u0 + (I.u1 - I.u0) * u, I.v0 + (I.v1 - I.v0) * v);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const k = j * (N + 1) + i; idx.push(k, k + 1, k + N + 2, k, k + N + 2, k + N + 1); }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, mat); m.castShadow = depth > 0.9; g.add(m);
  };
  const { face, layers, grid } = detail;
  sheet(0, mats().face, face);
  for (let k = 1; k <= layers; k++) sheet(k / (layers + 1), mats().body, grid);
  sheet(1, mats().back, grid);
}

// A product in the shop: the turning photo (or, for a watch, its relief),
// standing on its base point, with an invisible box round it to aim at.
let plinthGeo, plinthMat, hitMat;
export function photoProduct(p) {
  const I = info.get(key(p)), [w, h] = dims(p);
  const g = new THREE.Group();
  const base = p.look.kind === 'watch' || p.look.kind === 'band' ? 0.012 : 0;
  if (base) {
    plinthGeo ??= new THREE.BoxGeometry(0.06, base, 0.05);
    plinthMat ??= new THREE.MeshStandardMaterial({ color: '#eceef0', roughness: 0.35 });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat); plinth.userData.stand = true; // stays when the product is taken
    plinth.position.y = base / 2; plinth.castShadow = plinth.receiveShadow = true; g.add(plinth);
  }
  if (RELIEF.has(p.look.kind)) reliefProduct(p, I, w, h, base, g);
  else {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18).map((v, i) => (i % 3 === 1 ? base : 0)), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18).map((v, i) => (i % 3 === 2 ? 1 : 0)), 3));
  const c = [[-w / 2, 0, I.u0, I.v0], [w / 2, 0, I.u1, I.v0], [w / 2, h, I.u1, I.v1], [-w / 2, 0, I.u0, I.v0], [w / 2, h, I.u1, I.v1], [-w / 2, h, I.u0, I.v1]];
  geo.setAttribute('bb', new THREE.BufferAttribute(new Float32Array(c.flatMap((q) => [q[0], q[1]])), 2));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.flatMap((q) => [q[2], q[3]])), 2));
  const m = new THREE.Mesh(geo, material());
  m.frustumCulled = false;
  g.add(m);
  }
  hitMat ??= new THREE.MeshBasicMaterial({ visible: false });
  const hit = new THREE.Mesh(new THREE.BoxGeometry(w, h, Math.min(w, 0.06)), hitMat);
  hit.position.y = base + h / 2; hit.userData.pid = p.id; g.add(hit);
  g.userData.pid = p.id; g.userData.photo = true;
  return g;
}

// Cut-out of one full-size photo, for the product page (same rule as the
// atlas script, run in the page for just this one picture).
function cutout(img) {
  const S = 512, c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, S, S); g.drawImage(img, 0, 0, S, S);
  const d = g.getImageData(0, 0, S, S), px = d.data, N = S * S;
  const white = (k) => { const lo = Math.min(px[k * 4], px[k * 4 + 1], px[k * 4 + 2]); return lo >= 236 && Math.max(px[k * 4], px[k * 4 + 1], px[k * 4 + 2]) - lo <= 14; };
  const bg = new Uint8Array(N), stack = [];
  for (let i = 0; i < S; i++) for (const k of [i, (S - 1) * S + i, i * S, i * S + S - 1]) if (!bg[k] && white(k)) { bg[k] = 1; stack.push(k); }
  while (stack.length) {
    const k = stack.pop(), x = k % S, y = (k / S) | 0;
    for (const n of [x > 0 ? k - 1 : -1, x < S - 1 ? k + 1 : -1, y > 0 ? k - S : -1, y < S - 1 ? k + S : -1]) if (n >= 0 && !bg[n] && white(n)) { bg[n] = 1; stack.push(n); }
  }
  let x0 = S, y0 = S, x1 = -1, y1 = -1;
  for (let k = 0; k < N; k++) {
    if (bg[k]) { px[k * 4 + 3] = 0; continue; }
    const x = k % S, y = (k / S) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  g.putImageData(d, 0, 0);
  const out = document.createElement('canvas'); out.width = x1 - x0 + 1; out.height = y1 - y0 + 1;
  out.getContext('2d').drawImage(c, x0, y0, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

// The product page shows the photo flat and still: at once from the atlas,
// then swapped for the full-size picture as soon as it has loaded.
const fullTex = new Map();
async function full(id) {
  if (!fullTex.has(id)) fullTex.set(id, (async () => {
    const load = URLS[`./assets/products/${id}.webp`];
    if (!load) return null;
    const img = await new Promise(async (ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = await load(); });
    if (!img) return null;
    const t = new THREE.CanvasTexture(cutout(img)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    return t;
  })());
  return fullTex.get(id);
}
export function photoCard(p) {
  const I = info.get(key(p)), [w, h] = dims(p);
  const geo = new THREE.PlaneGeometry(w, h);
  const uv = quadUV(I); // plane order: top-left, top-right, bottom-left, bottom-right
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([uv[3], uv[2], uv[0], uv[1]].flat()), 2));
  const mat = new THREE.MeshBasicMaterial({ map: atlas, transparent: true, toneMapped: false });
  const m = new THREE.Mesh(geo, mat);
  m.position.y = h / 2;
  full(key(p)).then((t) => {
    if (!t) return;
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([0, 1, 1, 1, 0, 0, 1, 0]), 2));
    mat.map = t; mat.needsUpdate = true;
  });
  const g = new THREE.Group(); g.add(m);
  g.userData.pid = p.id; g.userData.photo = true;
  return g;
}

// catalogue thumbnail: the product's cut-out, copied from the atlas
export function photoThumb(p) {
  const I = info.get(key(p));
  return new Promise((ok) => {
    const c = document.createElement('canvas'), S = 256; c.width = c.height = S;
    const k = Math.min((S - 16) / I.w, (S - 16) / I.h), w = I.w * k, h = I.h * k;
    c.getContext('2d').drawImage(atlasImg, I.x, I.y, I.w, I.h, (S - w) / 2, (S - h) / 2, w, h);
    c.toBlob((b) => ok(b && URL.createObjectURL(b)), 'image/webp', 0.9);
  });
}

// Paint a product's cut-out into a 2D canvas (the cabinet banners): as big as
// fits in w × h, centred on x, standing on the line y. Returns its size.
export function drawPhoto(g, id, x, y, w, h) {
  const I = info.get(id);
  if (!I || !atlasImg) return null;
  const k = Math.min(w / I.w, h / I.h), dw = I.w * k, dh = I.h * k;
  g.drawImage(atlasImg, I.x, I.y, I.w, I.h, x - dw / 2, y - dh, dw, dh);
  return [dw, dh];
}

// baked meshes keep the billboard; their bounds are only the base points
export function unCullPhotos(root) {
  root.traverse((o) => { if (o.isMesh && o.material === shopMat) o.frustumCulled = false; });
}
