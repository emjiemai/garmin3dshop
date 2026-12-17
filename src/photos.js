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

// A product in the shop: the turning photo, standing on its base point, with
// an invisible box round it to aim at.
let plinthGeo, plinthMat, hitMat;
export function photoProduct(p) {
  const I = info.get(key(p)), [w, h] = dims(p);
  const g = new THREE.Group();
  const base = p.look.kind === 'watch' || p.look.kind === 'band' ? 0.012 : 0;
  if (base) {
    plinthGeo ??= new THREE.BoxGeometry(0.06, base, 0.05);
    plinthMat ??= new THREE.MeshStandardMaterial({ color: '#eceef0', roughness: 0.35 });
    const plinth = new THREE.Mesh(plinthGeo, plinthMat);
    plinth.position.y = base / 2; plinth.castShadow = plinth.receiveShadow = true; g.add(plinth);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18).map((v, i) => (i % 3 === 1 ? base : 0)), 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(18).map((v, i) => (i % 3 === 2 ? 1 : 0)), 3));
  const c = [[-w / 2, 0, I.u0, I.v0], [w / 2, 0, I.u1, I.v0], [w / 2, h, I.u1, I.v1], [-w / 2, 0, I.u0, I.v0], [w / 2, h, I.u1, I.v1], [-w / 2, h, I.u0, I.v1]];
  geo.setAttribute('bb', new THREE.BufferAttribute(new Float32Array(c.flatMap((q) => [q[0], q[1]])), 2));
  geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.flatMap((q) => [q[2], q[3]])), 2));
  const m = new THREE.Mesh(geo, material());
  m.frustumCulled = false;
  g.add(m);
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
