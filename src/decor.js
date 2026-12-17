import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { FontLoader } from 'three/examples/jsm/loaders/FontLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
// Helvetiker Bold (from three.js), cut down to the letters the shop's signs use.
import fontJson from './assets/letters.typeface.json';
import { brandTex, sonarTex } from './art.js';
import { canvasTex } from './textures.js';

// Props modelled from photos of the real shop. Units are metres, every prop
// stands on y = 0 and faces +z unless noted.

const cache = new Map();
export function std(color, roughness = 0.6, metalness = 0, emissive = null, glow = 1) {
  const k = [color, roughness, metalness, emissive, glow].join('|');
  if (!cache.has(k)) cache.set(k, new THREE.MeshStandardMaterial({ color, roughness, metalness, ...(emissive ? { emissive, emissiveIntensity: glow } : {}) }));
  return cache.get(k);
}
const texMats = new Map();
export function texMat(key, make, { lit = false, transparent = true } = {}) {
  if (!texMats.has(key)) {
    const map = make();
    texMats.set(key, lit ? new THREE.MeshStandardMaterial({ map, roughness: 0.5, transparent }) : new THREE.MeshBasicMaterial({ map, transparent, toneMapped: false }));
  }
  return texMats.get(key);
}

const put = (g, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = m.receiveShadow = true; g.add(m); return m;
};
const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
// Detail follows size: a 3 mm knob needs 8 sides, not 24, and a 5 mm rounded
// edge is a plain one from a metre away.
const R = (w, h, d, r = 0.01, s = 2) => {
  const rr = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  return rr <= 0.004 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, rr <= 0.02 ? 1 : s, rr);
};
const C = (a, b, h, s = 24) => new THREE.CylinderGeometry(a, b, h, Math.max(6, Math.min(s, Math.round(Math.max(a, b) * 300))));
const S = (r, w = 16, h = 12) => {
  const k = Math.min(1, Math.max(0.4, r * 25));
  return new THREE.SphereGeometry(r, Math.max(6, Math.round(w * k)), Math.max(4, Math.round(h * k)));
};
const rnd = (a = 1, b = 0) => b + Math.random() * (a - b);

// A rod between two points.
function rod(g, a, b, r, mat, r2 = r) {
  const A = new THREE.Vector3(...a), Bv = new THREE.Vector3(...b), d = Bv.clone().sub(A);
  const m = put(g, C(r2, r, d.length(), 14), mat);
  m.position.copy(A).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, d.normalize());
  return m;
}
function tube(g, pts, r, mat, seg = 40) {
  return put(g, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, 8), mat);
}

// ── 3D lettering ────────────────────────────────────────
const font = new FontLoader().parse(fontJson);
// Returns one mesh per call, centred on x and y, back at z = 0.
export function letters(text, height, depth, mat, { spacing = 0.06, bevel = 0, widen = 1.12, only = null } = {}) {
  const size = height / 0.72, geos = [];
  let x = 0;
  for (const [i, ch] of [...text].entries()) {
    const adv = (font.data.glyphs[ch].ha * size) / font.data.resolution;
    if (!only || only.includes(i)) {
      const geo = new THREE.ExtrudeGeometry(font.generateShapes(ch, size), { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel ? 0.002 : 0, bevelSegments: 2, curveSegments: 8 });
      geo.clearGroups(); geo.translate(x / widen, 0, 0); geo.scale(widen, 1, 1);
      geos.push(geo);
    }
    x += adv * widen + spacing * height;
  }
  const geo = mergeGeometries(geos);
  geo.translate(-(x - spacing * height) / 2, -height / 2, 0);
  const m = new THREE.Mesh(geo, mat); m.castShadow = true;
  return m;
}

// ── Christmas ───────────────────────────────────────────
function needles(list, color, rough = 0.9, soft = false) {
  const inst = new THREE.InstancedMesh(soft ? new THREE.IcosahedronGeometry(0.62, 0) : new THREE.ConeGeometry(1, 1, 5, 1, true), std(color, rough), list.length); // the base of a needle hides in the branch
  const o = new THREE.Object3D(), up = THREE.Object3D.DEFAULT_UP, d = new THREE.Vector3();
  list.forEach(([x, y, z, dx, dy, dz, len, r], i) => {
    d.set(dx, dy, dz).normalize();
    o.position.set(x + d.x * len * 0.5, y + d.y * len * 0.5, z + d.z * len * 0.5);
    o.quaternion.setFromUnitVectors(up, d); o.scale.set(r, len, r); o.updateMatrix(); inst.setMatrixAt(i, o.matrix);
  });
  inst.castShadow = true; inst.computeBoundingSphere();
  return inst;
}
const BALLS = ['#b8151c', '#d4a12a', '#cfd2d6', '#b8151c', '#d4a12a', '#4b2fa8'];

export function tree(h = 2.1, rad = 0.62) {
  const g = new THREE.Group(), green = [], dark = [], snow = [];
  put(g, C(0.03, 0.04, 0.4, 10), std('#4a3626', 0.9), 0, 0.2);
  for (const a of [0, 2.1, 4.2]) rod(g, [0, 0.12, 0], [Math.cos(a) * 0.3, 0.01, Math.sin(a) * 0.3], 0.012, std('#1e4d2b'));
  const tiers = 24;
  for (let t = 0; t < tiers; t++) {
    const f = t / (tiers - 1), y = 0.24 + f * (h - 0.38), r = rad * (1 - f) ** 0.85 + 0.03, n = Math.round(9 + r * 30);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + t * 0.7 + rnd(0.2), len = r * rnd(1.05, 0.8), ca = Math.cos(a), sa = Math.sin(a), droop = -0.3 + f * 0.75;
      (i % 2 ? green : dark).push([0, y, 0, ca, droop, sa, len, 0.016]);
      const dl = Math.hypot(1, droop);
      for (let k = 0; k < 11; k++) { // sprigs along the branch, snowy at the tip
        const q = 0.3 + k * 0.068, px = (ca * len * q) / dl, py = y + (droop * len * q) / dl, pz = (sa * len * q) / dl, sp = (k % 2 ? 1 : -1) * rnd(1.0, 0.3);
        (k > 8 ? snow : k % 2 ? green : dark).push([px, py, pz, Math.cos(a + sp), droop + rnd(0.3, -0.1), Math.sin(a + sp), k > 8 ? rnd(0.085, 0.055) : rnd(0.14, 0.08), k > 8 ? 0.02 : 0.0105]);
      }
    }
  }
  g.add(needles(dark, '#173d24'), needles(green, '#2c6436'), needles(snow, '#e6ece2', 0.95, true));
  const deco = (n, size, colors, mat) => {
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, a = i * 2.4, r = (rad * (1 - f) ** 0.85) * 0.98 + 0.03;
      put(g, S(size * rnd(1.15, 0.8), 14, 10), mat(colors[i % colors.length]), Math.cos(a) * r, 0.2 + f * (h - 0.42), Math.sin(a) * r);
    }
  };
  deco(40, 0.034, BALLS, (c) => std(c, 0.18, 0.55));
  deco(70, 0.011, ['#c4161c'], (c) => std(c, 0.4));
  for (let i = 0; i < 12; i++) { const a = i * 2.9 + 1, f = i / 13, r = rad * (1 - f) ** 0.85 + 0.03; put(g, R(0.08, 0.03, 0.03, 0.01), std('#d4a12a', 0.35, 0.5), Math.cos(a) * r, 0.3 + f * 1.6, Math.sin(a) * r, 0, -a, 0.4); }
  // purple stocking
  put(g, R(0.07, 0.15, 0.03, 0.014), std('#4b2fa8', 0.8), -0.3, 1.32, 0.2, 0, -0.6, 0.2); put(g, R(0.11, 0.055, 0.03, 0.014), std('#4b2fa8', 0.8), -0.27, 1.25, 0.23, 0, -0.6, 0.1); put(g, R(0.085, 0.035, 0.036, 0.01), std('#f0ede6', 0.9), -0.315, 1.4, 0.2, 0, -0.6, 0.2);
  const star = new THREE.Shape();
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.045 : 0.11; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  put(g, new THREE.ExtrudeGeometry(star, { depth: 0.015, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.01, bevelSegments: 1 }), std('#d9dce2', 0.2, 0.8), 0, h - 0.02, 0);
  return g;
}

// Snow-dusted pine garland with baubles and mini watches hanging on ribbons.
export function pineGarland(len) {
  const g = new THREE.Group(), a = [], b = [], s = [];
  const n = Math.round(len * 300);
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + (i / n) * len, y = Math.sin(x * 5) * 0.025, an = rnd(Math.PI * 2);
    const e = [x, y + rnd(0.05, -0.05), rnd(0.05), rnd(0.7, -0.7), Math.sin(an), Math.abs(Math.cos(an)) * 0.9 + 0.1, rnd(0.17, 0.09), rnd(0.014, 0.009)];
    (i % 5 < 2 ? s : i % 2 ? a : b).push(e);
  }
  g.add(needles(a, '#35573c'), needles(b, '#5b7a60'), needles(s, '#e4eae4', 0.95, true));
  // the pattern repeats along the rope, about three to a metre
  const PAT = ['#cfd2d6', 'w#e08a1c', '#d4a12a', 'w#1d1f22', '#b8151c', 'w#c2cf1e', '#cfd2d6', 'w#eceef0', '#d4a12a', 'w#eceef0'];
  const hang = Array.from({ length: Math.max(PAT.length, Math.round(len * 3.4)) }, (_, i) => PAT[i % PAT.length]);
  hang.forEach((c, i) => {
    const x = -len / 2 + 0.06 + (i / (hang.length - 1)) * (len - 0.12);
    if (c[0] === 'w') {
      const col = c.slice(1);
      rod(g, [x, -0.04, 0.08], [x, -0.14, 0.08], 0.002, std('#b8151c'));
      for (const sx of [-1, 1]) put(g, R(0.035, 0.018, 0.012, 0.005), std('#c4161c', 0.6), x + sx * 0.02, -0.12, 0.085, 0, 0, sx * 0.4);
      put(g, R(0.018, 0.15, 0.006, 0.003), std(col, 0.8), x, -0.2, 0.085); put(g, C(0.019, 0.019, 0.01), std('#23262a', 0.3, 0.6), x, -0.19, 0.092, Math.PI / 2);
    } else { rod(g, [x, -0.04, 0.08], [x, -0.11, 0.08], 0.0015, std('#d4a12a')); put(g, S(0.042, 20, 14), std(c, 0.14, 0.7), x, -0.15, 0.085); }
  });
  return g;
}

// Silver-green tinsel rope through the given points.
export function tinsel(points, r = 0.06) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const n = Math.round(curve.getLength() * 420), a = [], b = [], p = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    curve.getPointAt(i / n, p);
    (i % 5 < 2 ? a : b).push([p.x, p.y, p.z, rnd(1, -1), rnd(1, -1), rnd(1, -1), r * rnd(1.15, 0.8), 0.006]);
  }
  const g = new THREE.Group();
  g.add(needles(a, '#e6ece9', 0.35), needles(b, '#3d5347', 0.6));
  return g;
}

export function snowflake(r = 0.07) {
  const g = new THREE.Group(), w = std('#f4f7fb', 0.5, 0, '#9fb4d8', 0.35);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    put(g, B(r, 0.008, 0.005), w, c * r / 2, s * r / 2, 0, 0, 0, a);
    for (const k of [-0.7, 0.7]) put(g, B(r * 0.36, 0.007, 0.005), w, c * r * 0.66 + Math.cos(a + k) * r * 0.16, s * r * 0.66 + Math.sin(a + k) * r * 0.16, 0, 0, 0, a + k);
  }
  return g;
}

// Standing figure. look: 'red' (gift, black belt), 'fur' (red coat, grey fur), 'sweater'.
export function santa(look = 'red') {
  const g = new THREE.Group(), sweater = look === 'sweater', fur = look === 'fur';
  const red = std('#b3161c', 0.85), white = std('#f2efe9', 0.95), grey = std('#8d9199', 0.95), black = std('#17181a', 0.55), skin = std('#e7b797', 0.7), gold = std('#cfa63a', 0.35, 0.5);
  const trim = fur || sweater ? grey : white, legs = sweater ? std('#232427', 0.9) : red, coat = sweater ? std('#eae5da', 0.95) : red;
  for (const s of [-1, 1]) {
    put(g, C(0.052, 0.046, 0.3, 14), legs, s * 0.065, 0.2); put(g, R(0.085, 0.06, 0.15, 0.025), black, s * 0.068, 0.03, 0.025); put(g, C(0.062, 0.062, 0.05, 14), trim, s * 0.065, 0.085);
  }
  put(g, new THREE.LatheGeometry([[0.15, 0], [0.158, 0.04], [0.14, 0.16], [0.135, 0.26], [0.115, 0.36], [0.06, 0.42], [0, 0.43]].map(([a, b]) => new THREE.Vector2(a, b)), 24), coat, 0, 0.32);
  put(g, new THREE.TorusGeometry(0.15, 0.022, 8, 28), trim, 0, 0.335, 0, Math.PI / 2);
  if (sweater) for (const [y, c, r] of [[0.42, '#b3161c', 0.154], [0.46, '#232427', 0.15], [0.52, '#b3161c', 0.145], [0.58, '#3d6b4a', 0.142], [0.63, '#b3161c', 0.135]]) put(g, C(r, r, 0.022, 28), std(c, 0.95), 0, y);
  else { put(g, R(0.04, 0.34, 0.02, 0.01), trim, 0, 0.52, 0.135, -0.1); if (!fur) { put(g, C(0.147, 0.15, 0.035, 28), black, 0, 0.5); put(g, R(0.06, 0.05, 0.02, 0.006), gold, 0, 0.5, 0.148); } }
  for (const s of [-1, 1]) { // arms bent forward
    const up = s > 0 ? 0.16 : 0.02;
    rod(g, [s * 0.11, 0.68, 0], [s * 0.18, 0.55, 0.05], 0.042, coat); rod(g, [s * 0.18, 0.55, 0.05], [s * 0.13, 0.5 + up, 0.15], 0.036, coat);
    put(g, S(0.043, 12, 10), trim, s * 0.135, 0.5 + up, 0.145); put(g, S(0.032, 12, 10), sweater || fur ? skin : white, s * 0.125, 0.51 + up, 0.175);
  }
  put(g, S(0.076, 20, 16), skin, 0, 0.82, 0.01); put(g, S(0.014, 10, 8), std('#d98f78', 0.7), 0, 0.815, 0.086);
  for (const s of [-1, 1]) { put(g, S(0.007, 8, 6), black, s * 0.026, 0.835, 0.08); put(g, R(0.032, 0.01, 0.012, 0.004), white, s * 0.027, 0.855, 0.078, 0, 0, -s * 0.2); put(g, R(0.05, 0.016, 0.02, 0.007), white, s * 0.024, 0.795, 0.088, 0, 0, -s * 0.35); }
  const beard = put(g, S(0.078, 18, 14), white, 0, 0.755, 0.045); beard.scale.set(0.95, 1.25, 0.62);
  if (sweater || fur) { put(g, S(0.09, 18, 12), trim, 0, 0.87, -0.012).scale.set(1, 0.9, 0.95); if (fur) put(g, new THREE.ConeGeometry(0.06, 0.12, 14), red, 0, 0.97); }
  else { put(g, S(0.088, 18, 12), white, 0, 0.86, -0.022).scale.set(1, 1, 0.8); }
  if (sweater) { const sack = std('#b58d5a', 0.9); put(g, C(0.05, 0.065, 0.2, 12), sack, 0.2, 0.5, 0.06, 0, 0, 0.1); put(g, R(0.13, 0.17, 0.05, 0.02), sack, -0.17, 0.58, 0.13, 0, 0.3, 0.15); }
  else {
    const gift = new THREE.Group(); put(gift, B(0.13, 0.15, 0.1), fur ? std('#8a1f25', 0.6) : std('#cbb35c', 0.35, 0.35)); put(gift, B(0.134, 0.022, 0.104), std('#c4161c', 0.4)); put(gift, B(0.022, 0.154, 0.104), std('#c4161c', 0.4));
    gift.position.set(fur ? 0.02 : 0.2, fur ? 0.66 : 0.76, 0.19); gift.rotation.z = fur ? 0 : -0.35; gift.scale.setScalar(fur ? 0.7 : 1); g.add(gift);
  }
  return g;
}

// ── equipment ───────────────────────────────────────────
// Tacx-style smart bike, side profile traced from the photo. Handlebar at -x.
// Tacx NEO Bike Plus, modelled from Garmin's side photo. Metres; x runs from
// the saddle (−) to the tablet (+), y up, z across; the feet stand on y = 0.
// Black hexagonal flywheel housing with the cream flywheel showing on both
// sides, a V frame (seat tube and the forward column), a slim leg front and
// back on crosswise feet (the rear one topped in Tacx blue), drop bars with
// blue shifter tips, and a tablet arm with two fans either side of the tablet.
export function smartBike() {
  const g = new THREE.Group();
  const frame = std('#141518', 0.55, 0.2), gloss = std('#0b0c0e', 0.22, 0.4), satin = std('#26282c', 0.4, 0.3);
  const blue = std('#1b9fe2', 0.35, 0.05), cream = std('#dcc6a6', 0.7), steel = std('#b9bdc2', 0.3, 0.8), rubber = std('#1c1d1f', 0.9);
  const poly = (pts, d, mat, z = 0, bevel = 0.012) => {
    const s = new THREE.Shape(); pts.forEach(([x, y], k) => s[k ? 'lineTo' : 'moveTo'](x, y));
    return put(g, new THREE.ExtrudeGeometry(s, { depth: d - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 6 }), mat, 0, 0, z - d / 2 + bevel);
  };
  // housing round the flywheel, seat tube, forward column
  poly([[-0.46, 0.42], [-0.405, 0.585], [-0.18, 0.655], [-0.07, 0.665], [0.04, 0.46], [0.06, 0.3], [-0.1, 0.2], [-0.33, 0.175], [-0.46, 0.28]], 0.17, frame);
  poly([[-0.185, 0.6], [-0.07, 0.62], [-0.083, 0.865], [-0.172, 0.865]], 0.095, frame, 0, 0.008);
  poly([[-0.01, 0.43], [0.085, 0.33], [0.25, 0.8], [0.155, 0.83]], 0.115, frame, 0, 0.01);
  // legs and feet
  poly([[-0.0, 0.33], [0.1, 0.25], [0.5, 0.045], [0.5, 0.012], [0.37, 0.012]], 0.08, frame, 0, 0.008);
  poly([[-0.41, 0.26], [-0.28, 0.19], [-0.47, 0.045], [-0.57, 0.045]], 0.09, frame, 0, 0.008);
  put(g, R(0.15, 0.045, 0.62, 0.012), frame, -0.53, 0.024, 0); put(g, R(0.13, 0.012, 0.6, 0.004), blue, -0.53, 0.05, 0);
  put(g, R(0.13, 0.04, 0.5, 0.012), frame, 0.45, 0.022, 0);
  for (const [x, w] of [[-0.53, 0.3], [0.45, 0.24]]) for (const s of [-1, 1]) put(g, C(0.02, 0.022, 0.012, 12), rubber, x, 0.006, s * w);
  // flywheel windows, hub, little ports, logos: both sides
  for (const s of [-1, 1]) {
    put(g, C(0.108, 0.108, 0.01, 48), cream, -0.22, 0.43, s * 0.086, Math.PI / 2);
    put(g, new THREE.TorusGeometry(0.11, 0.008, 8, 48), gloss, -0.22, 0.43, s * 0.088);
    put(g, C(0.045, 0.045, 0.012, 32), gloss, -0.22, 0.43, s * 0.094, Math.PI / 2);
    put(g, C(0.012, 0.012, 0.01, 12), steel, -0.22, 0.43, s * 0.1, Math.PI / 2);
    for (const [x, y] of [[-0.41, 0.34], [-0.09, 0.53]]) put(g, C(0.014, 0.014, 0.006, 16), gloss, x, y, s * 0.087, Math.PI / 2);
    const logo = put(g, new THREE.PlaneGeometry(0.12, 0.036), texMat('tacx', () => brandTex('Tacx', '#25a8e0', { w: 256, h: 84 })), 0.3, 0.15, s * 0.0415, 0, s < 0 ? Math.PI : 0, 0);
    logo.rotation.z = s < 0 ? 0.5 : -0.5; logo.castShadow = false;
    // crank and pedal, the two sides opposite
    const ang = s > 0 ? -0.75 : Math.PI - 0.75, L = 0.17, ex = -0.22 + Math.cos(ang) * L, ey = 0.43 + Math.sin(ang) * L;
    put(g, R(L + 0.04, 0.038, 0.022, 0.012), satin, -0.22 + Math.cos(ang) * L / 2, 0.43 + Math.sin(ang) * L / 2, s * 0.112, 0, 0, ang);
    put(g, C(0.03, 0.03, 0.03, 20), gloss, -0.22, 0.43, s * 0.11, Math.PI / 2);
    put(g, C(0.009, 0.009, 0.06, 10), steel, ex, ey, s * 0.14, Math.PI / 2);
    put(g, R(0.095, 0.022, 0.075, 0.008), gloss, ex, ey, s * 0.185);
  }
  // saddle on its slide rail, with the clamp lever below
  rod(g, [-0.128, 0.86, 0], [-0.134, 0.94, 0], 0.024, gloss);
  put(g, R(0.22, 0.034, 0.05, 0.008), gloss, -0.2, 0.952, 0); put(g, R(0.06, 0.05, 0.07, 0.01), satin, -0.13, 0.93, 0);
  put(g, C(0.016, 0.016, 0.05, 12), satin, -0.27, 0.92, 0.04, Math.PI / 2); put(g, R(0.03, 0.05, 0.012, 0.006), satin, -0.27, 0.9, 0.07);
  const sad = new THREE.Shape(); sad.moveTo(-0.14, -0.02); sad.quadraticCurveTo(0, -0.03, 0.06, -0.075); sad.quadraticCurveTo(0.13, -0.085, 0.14, -0.03); sad.lineTo(0.14, 0.03); sad.quadraticCurveTo(0.13, 0.085, 0.06, 0.075); sad.quadraticCurveTo(0, 0.03, -0.14, 0.02);
  put(g, new THREE.ExtrudeGeometry(sad, { depth: 0.02, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.014, bevelSegments: 3 }), std('#1f2023', 0.65), -0.17, 0.99, 0, -Math.PI / 2, Math.PI, 0);
  // stem, bar, hoods and drops
  rod(g, [0.2, 0.81, 0], [0.235, 0.94, 0], 0.03, gloss); put(g, R(0.1, 0.04, 0.06, 0.01), gloss, 0.255, 0.95, 0);
  rod(g, [0.26, 0.955, -0.2], [0.26, 0.955, 0.2], 0.016, frame);
  for (const s of [-1, 1]) {
    rod(g, [0.26, 0.955, s * 0.2], [0.35, 0.955, s * 0.205], 0.016, frame);
    tube(g, [[0.35, 0.955, s * 0.205], [0.41, 0.94, s * 0.21], [0.43, 0.88, s * 0.21], [0.4, 0.83, s * 0.21], [0.33, 0.825, s * 0.21]], 0.015, frame, 24);
    put(g, R(0.035, 0.085, 0.032, 0.012), gloss, 0.375, 0.985, s * 0.205, 0, 0, -0.35);
    put(g, R(0.016, 0.07, 0.02, 0.006), satin, 0.395, 0.92, s * 0.205, 0, 0, 0.2); put(g, R(0.018, 0.02, 0.022, 0.006), blue, 0.402, 0.876, s * 0.205, 0, 0, 0.2);
  }
  const coil = []; for (let k = 0; k < 80; k++) { const t = k / 79, a2 = k * 0.85; coil.push([0.27 - t * 0.05 + Math.cos(a2) * 0.008, 0.93 - t * 0.12, 0.06 + Math.sin(a2) * 0.008]); }
  tube(g, coil, 0.0025, frame, 240);
  // tablet arm, tablet facing the rider, and a fan either side
  rod(g, [0.27, 0.96, 0], [0.51, 1.06, 0], 0.018, gloss); put(g, R(0.05, 0.05, 0.05, 0.01), gloss, 0.51, 1.07, 0);
  const tab = new THREE.Group(); tab.position.set(0.535, 1.13, 0); tab.rotation.z = -0.28; g.add(tab);
  put(tab, R(0.014, 0.18, 0.27, 0.01), gloss, 0, 0, 0);
  const scr = put(tab, new THREE.PlaneGeometry(0.25, 0.16), texMat('neo-ride', () => canvasTex(256, 164, (c2, w, h) => {
    const sky = c2.createLinearGradient(0, 0, 0, h * 0.55); sky.addColorStop(0, '#9fc3e6'); sky.addColorStop(1, '#e4eef5'); c2.fillStyle = sky; c2.fillRect(0, 0, w, h);
    c2.fillStyle = '#5d8a3a'; c2.fillRect(0, h * 0.5, w, h * 0.5); c2.fillStyle = '#3f6a2a'; for (let x = 0; x < w; x += 18) c2.fillRect(x, h * 0.36 - (x % 36), 14, h * 0.18 + (x % 36));
    c2.fillStyle = '#6c6e70'; c2.beginPath(); c2.moveTo(w * 0.47, h * 0.52); c2.lineTo(w * 0.53, h * 0.52); c2.lineTo(w * 0.85, h); c2.lineTo(w * 0.15, h); c2.fill();
    c2.strokeStyle = '#f2f2f2'; c2.lineWidth = 3; c2.setLineDash([10, 10]); c2.beginPath(); c2.moveTo(w * 0.5, h * 0.54); c2.lineTo(w * 0.5, h); c2.stroke();
    c2.fillStyle = 'rgba(20,22,26,.75)'; c2.fillRect(8, 8, 58, 70); c2.fillStyle = '#fff'; c2.font = '600 15px Barlow'; ['248 W', '92 rpm', '31.4'].forEach((s2, k) => c2.fillText(s2, 13, 28 + k * 20));
  }), { lit: true, transparent: false }), -0.008, 0, 0, 0, -Math.PI / 2, 0); scr.castShadow = false;
  for (const s of [-1, 1]) {
    rod(g, [0.51, 1.07, 0], [0.53, 1.09, s * 0.2], 0.012, gloss);
    const fan = new THREE.Group(); fan.position.set(0.53, 1.09, s * 0.205); g.add(fan);
    put(fan, C(0.068, 0.068, 0.055, 32), gloss, 0, 0, 0, 0, 0, Math.PI / 2);
    put(fan, new THREE.TorusGeometry(0.06, 0.007, 8, 32), satin, -0.029, 0, 0, 0, Math.PI / 2, 0);
    const grille = put(fan, new THREE.CircleGeometry(0.058, 32), texMat('fan-grille', () => canvasTex(128, 128, (c2, w) => {
      c2.fillStyle = '#121315'; c2.fillRect(0, 0, w, w); c2.strokeStyle = '#3a3c40'; c2.lineWidth = 3;
      for (const r of [14, 26, 38, 50, 61]) { c2.beginPath(); c2.arc(64, 64, r, 0, 7); c2.stroke(); }
      for (let k = 0; k < 8; k++) { const t = (k / 8) * Math.PI * 2; c2.beginPath(); c2.moveTo(64, 64); c2.lineTo(64 + Math.cos(t) * 62, 64 + Math.sin(t) * 62); c2.stroke(); }
      c2.fillStyle = '#26282c'; c2.beginPath(); c2.arc(64, 64, 11, 0, 7); c2.fill();
    }), { lit: true, transparent: false }), -0.0285, 0, 0, 0, -Math.PI / 2, 0); grille.castShadow = false;
  }
  return g;
}

export function stool() {
  const g = new THREE.Group(), chrome = std('#c9ccd0', 0.15, 0.95), pad = std('#3a3a3c', 0.65);
  for (let x = 0; x < 3; x++) for (let z = 0; z < 3; z++) put(g, R(0.142, 0.07, 0.125, 0.02, 3), pad, (x - 1) * 0.136, 0.75, (z - 1) * 0.12);
  put(g, B(0.38, 0.03, 0.33), std('#1d1e20', 0.7), 0, 0.715); put(g, C(0.028, 0.028, 0.35), chrome, 0, 0.53); put(g, C(0.04, 0.04, 0.4), chrome, 0, 0.22); put(g, C(0.2, 0.22, 0.02, 36), chrome, 0, 0.012);
  put(g, new THREE.TorusGeometry(0.15, 0.011, 8, 32), chrome, 0, 0.32, 0.06, Math.PI / 2);
  return g;
}

export function officeChair() {
  const g = new THREE.Group(), blk = std('#1b1c1e', 0.6), mesh = std('#46474a', 0.95);
  put(g, R(0.48, 0.07, 0.46, 0.03), std('#2a2b2d', 0.9), 0, 0.48); put(g, C(0.03, 0.03, 0.32), blk, 0, 0.28);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; rod(g, [0, 0.12, 0], [Math.cos(a) * 0.28, 0.07, Math.sin(a) * 0.28], 0.018, blk); put(g, S(0.03, 10, 8), blk, Math.cos(a) * 0.28, 0.03, Math.sin(a) * 0.28); }
  for (const s of [-1, 1]) { put(g, R(0.03, 0.5, 0.03, 0.012), blk, s * 0.22, 0.83, -0.22, -0.12); put(g, R(0.05, 0.03, 0.26, 0.012), blk, s * 0.27, 0.7, 0); rod(g, [s * 0.26, 0.5, -0.02], [s * 0.27, 0.69, -0.02], 0.014, blk); }
  for (let i = 0; i < 7; i++) put(g, B(0.43, 0.05, 0.01), mesh, 0, 0.62 + i * 0.067, -0.195 - i * 0.008, -0.12);
  put(g, R(0.47, 0.035, 0.035, 0.015), blk, 0, 1.08, -0.253);
  return g;
}

export function airConditioner(w = 0.95) {
  const g = new THREE.Group(), body = std('#6f6d68', 0.35, 0.45), dark = std('#1d1e20', 0.5, 0.2);
  put(g, R(w, 0.2, 0.2, 0.02), body, 0, 0.22, 0.1); put(g, R(w, 0.13, 0.19, 0.03), std('#3c3d3f', 0.45, 0.3), 0, 0.075, 0.095);
  put(g, B(w * 0.88, 0.07, 0.012), dark, 0, 0.065, 0.188); for (let i = 0; i < 3; i++) put(g, B(w * 0.87, 0.005, 0.02), body, 0, 0.045 + i * 0.02, 0.192, 0.5);
  for (let i = 0; i < 12; i++) put(g, B(0.004, 0.06, 0.012), std('#3c3d3f', 0.45, 0.3), -w * 0.4 + i * w * 0.073, 0.065, 0.19);
  return g;
}

// Body-composition scale leaning on its stand. kind: graphite, gold, glass, brown
export function bodyScale(kind) {
  const g = new THREE.Group(), t = new THREE.Group(); g.add(t); t.rotation.x = -0.22;
  const lcd = std('#7fae86', 0.3, 0, '#5d9a6a', 0.35), pad = std('#d9d6cc', 0.2, 0.75), wh = std('#e6e8ea', 0.4);
  const [w, h] = { graphite: [0.36, 0.28], gold: [0.32, 0.29], glass: [0.36, 0.3], brown: [0.3, 0.16] }[kind];
  if (kind === 'graphite') { put(t, R(w, h, 0.025, 0.012), std('#34383f', 0.18, 0.35), 0, h / 2); put(t, B(0.1, 0.05, 0.004), lcd, 0.03, h - 0.045, 0.013); put(t, B(0.035, 0.06, 0.003), wh, 0.02, h - 0.13, 0.0135); }
  if (kind === 'gold') {
    put(t, R(w, h * 0.9, 0.03, 0.014), std('#b59e78', 0.35, 0.5), 0, h * 0.45); put(t, R(w * 0.94, 0.02, 0.03, 0.009), std('#17181a', 0.3), 0, h * 0.95, 0.01); put(t, R(0.16, 0.065, 0.04, 0.014), std('#1d1e20', 0.3), 0, h * 0.9, 0.012); put(t, B(0.12, 0.04, 0.004), lcd, 0, h * 0.91, 0.034);
    for (const [x, y] of [[-1, 0.62], [1, 0.62], [-1, 0.2], [1, 0.2]]) put(t, C(0.037, 0.037, 0.006, 28), pad, x * w * 0.31, h * y, 0.016, Math.PI / 2);
    put(t, B(0.035, 0.05, 0.003), wh, 0.01, h * 0.2, 0.016);
  }
  if (kind === 'glass') {
    put(t, R(w, h, 0.012, 0.006), new THREE.MeshPhysicalMaterial({ color: '#9fb1bd', roughness: 0.05, transparent: true, opacity: 0.35 }), 0, h / 2); put(t, R(w, 0.07, 0.03, 0.01), std('#101114', 0.2), 0, h - 0.03); put(t, R(w, 0.075, 0.03, 0.01), std('#101114', 0.2), 0, 0.037);
    for (const s of [-1, 1]) put(t, R(0.016, h * 0.8, 0.035, 0.008), std('#e2e4e6', 0.3, 0.4), s * w * 0.5, h * 0.5); put(t, B(0.06, 0.07, 0.003), wh, 0.02, h * 0.36, 0.01);
  }
  if (kind === 'brown') {
    put(t, R(w, h, 0.02, 0.008), std('#3d2425', 0.2, 0.3), 0, h / 2); put(t, B(0.08, 0.035, 0.004), lcd, 0, h - 0.03, 0.011); for (let i = 0; i < 4; i++) put(t, B(0.013, 0.016, 0.004), wh, -0.035 + i * 0.023, h * 0.52, 0.011);
    for (const [x, y] of [[-1, 0.83], [1, 0.83], [-1, 0.2], [1, 0.2]]) put(t, R(0.06, 0.042, 0.005, 0.004), pad, x * w * 0.39, h * y, 0.012);
  }
  for (const s of [-1, 1]) put(g, R(0.02, 0.03, 0.02, 0.005), std('#dfe6ee', 0.1), s * w * 0.3, 0.015, 0.02);
  return g;
}

export function physicianScale() {
  const g = new THREE.Group(), blk = std('#17181a', 0.5, 0.3);
  put(g, R(0.42, 0.06, 0.46, 0.015), blk, 0, 0.03, 0.05); put(g, R(0.07, 1.2, 0.045, 0.015), std('#c4c6c8', 0.3, 0.6), 0, 0.65, -0.14); put(g, R(0.05, 1.18, 0.02, 0.005), blk, 0, 0.65, -0.112);
  const h = new THREE.Group(); put(h, R(0.27, 0.14, 0.05, 0.014), std('#d6d3c2', 0.5)); put(h, B(0.14, 0.045, 0.004), std('#93a88d', 0.3), -0.02, 0.02, 0.027); for (let i = 0; i < 8; i++) put(h, B(0.016, 0.014, 0.004), std('#8d9096', 0.6), -0.07 + (i % 4) * 0.028, -0.025 - Math.floor(i / 4) * 0.02, 0.027);
  h.position.set(0, 1.3, -0.11); h.rotation.x = -0.45; g.add(h);
  return g;
}

// Trolling motor: folded mount on the floor, shaft leaning across the cabinet.
export function trollingMotor(w) {
  const g = new THREE.Group(), blk = std('#17191d', 0.42, 0.25), dk = std('#24272c', 0.55, 0.2), navy = std('#141b33', 0.3, 0.35);
  put(g, R(0.46, 0.09, 0.12, 0.02), blk, 0.1, 0.06, 0.02); put(g, R(0.2, 0.14, 0.13, 0.03), dk, 0.12, 0.16, 0); put(g, C(0.03, 0.035, 0.07), blk, 0.14, 0.26, 0, 0, 0, -0.3);
  const t = put(g, new THREE.PlaneGeometry(0.15, 0.026), texMat('gw', () => brandTex('GARMIN', '#ffffff', { w: 384, h: 72 })), 0.11, 0.055, 0.082); t.castShadow = false;
  rod(g, [0.28, 0.19, 0.03], [0.46, 0.06, 0.1], 0.05, blk); put(g, S(0.052, 18, 14), dk, 0.46, 0.06, 0.1); put(g, R(0.06, 0.02, 0.12, 0.008), blk, 0.4, 0.05, 0.14, 0, 0.5, 0);
  for (let i = 0; i < 3; i++) put(g, R(0.17, 0.016, 0.05, 0.008), dk, -0.22, 0.07, 0.04, i * 2.1, 0.2, 0.4);
  put(g, C(0.035, 0.045, 0.16), blk, -0.12, 0.07, 0.03, 0, 0, Math.PI / 2);
  tube(g, [[-0.1, 0.1, 0.06], [-0.04, 0.2, 0.08], [0.0, 0.27, 0.04], [0.06, 0.25, 0.05], [0.04, 0.12, 0.1], [0.0, 0.03, 0.12]], 0.008, blk);
  tube(g, [[-0.08, 0.16, 0.02], [0.02, 0.19, 0.05], [0.05, 0.15, 0.07], [-0.03, 0.13, 0.08], [-0.1, 0.16, 0.03]], 0.009, dk);
  rod(g, [w / 2 - 0.05, 0.1, -0.08], [-w / 2 + 0.27, 1.23, -0.1], 0.021, navy); rod(g, [0.06, 0.66, -0.092], [0.13, 0.585, -0.092], 0.032, blk);
  const head = new THREE.Group(); put(head, R(0.25, 0.1, 0.12, 0.04, 4), navy); put(head, R(0.22, 0.03, 0.125, 0.012), blk, 0, -0.045); const l = put(head, new THREE.PlaneGeometry(0.13, 0.024), texMat('gw', () => null), 0.01, 0.0, 0.0615); l.castShadow = false;
  head.position.set(-w / 2 + 0.25, 1.28, -0.08); head.rotation.z = 0.75; g.add(head);
  return g;
}

export function plant() {
  const g = new THREE.Group(), l = [];
  put(g, C(0.035, 0.028, 0.045, 16), std('#a9adb2', 0.8), 0, 0.023);
  for (let i = 0; i < 150; i++) { const a = rnd(Math.PI * 2), e = rnd(1.4, -0.1); l.push([0, 0.06, 0, Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), rnd(0.062, 0.045), 0.006]); }
  g.add(needles(l, '#4fae2f')); return g;
}

// Fake greenery under the scales at the bottom of each cabinet.
export function greenery(w, d) {
  const a = [], b = [], g = new THREE.Group();
  for (let i = 0; i < w * d * 1500; i++) {
    const x = rnd(w / 2, -w / 2), z = rnd(d / 2, -d / 2), e = rnd(1.1, 0.15), t = rnd(Math.PI * 2);
    (i % 3 ? a : b).push([x, 0, z, Math.cos(t) * Math.cos(e), Math.sin(e), Math.sin(t) * Math.cos(e), rnd(0.085, 0.04), 0.011]);
  }
  g.add(needles(a, '#2f6b2a'), needles(b, '#6aa33c'));
  for (let i = 0; i < 4; i++) put(g, S(0.011, 8, 6), std('#c4161c', 0.4), rnd(w / 2, -w / 2), 0.06, d / 2 - 0.02);
  return g;
}

export function counterPrinter() {
  const g = new THREE.Group(), blk = std('#111215', 0.35, 0.1);
  put(g, R(0.2, 0.2, 0.24, 0.02), blk, 0, 0.1); put(g, R(0.17, 0.03, 0.12, 0.01), std('#1f2126', 0.3), 0, 0.205, 0.02, 0.15); put(g, B(0.09, 0.015, 0.08), std('#e9ebee', 0.7), 0, 0.226, 0.06, 0.4);
  put(g, S(0.004, 8, 6), std('#3ac0ff', 0.4, 0, '#3ac0ff', 3), 0.07, 0.16, 0.12);
  return g;
}
export function calculator() {
  const g = new THREE.Group(); g.rotation.x = 0.16;
  put(g, R(0.17, 0.025, 0.2, 0.008), std('#a9adb3', 0.5, 0.2), 0, 0.028); put(g, B(0.13, 0.004, 0.035), std('#56624f', 0.3), 0, 0.042, -0.07);
  for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) put(g, R(0.019, 0.01, 0.015, 0.003), std(c === 0 && r < 3 ? '#c4312c' : c > 3 ? '#2c55b8' : '#f0f1f2', 0.6), -0.063 + c * 0.0252, 0.044, -0.03 + r * 0.0235);
  return g;
}
export function cardTerminal() {
  const g = new THREE.Group(); put(g, R(0.085, 0.03, 0.17, 0.01), std('#1d2230', 0.4), 0, 0.035, 0, 0.35); put(g, B(0.065, 0.004, 0.07), std('#2c4a8a', 0.2, 0, '#22407c', 0.6), 0, 0.064, -0.035, 0.35); return g;
}
export function hygrometer() {
  const g = new THREE.Group(); put(g, R(0.105, 0.115, 0.022, 0.012), std('#f1f2f2', 0.5)); put(g, B(0.08, 0.075, 0.003), std('#55705a', 0.4), 0, 0.012, 0.011);
  const t = put(g, new THREE.PlaneGeometry(0.06, 0.06), texMat('hyg', () => brandTex('23.2', '#1c2a1e', { w: 128, h: 64 })), 0, 0.012, 0.0135); t.castShadow = false; return g;
}
export function figurine(c = '#ece4d6') { const g = new THREE.Group(); put(g, C(0.012, 0.028, 0.06, 12), std(c, 0.7), 0, 0.03); put(g, S(0.018, 12, 10), std(c, 0.7), 0, 0.075); for (const s of [-1, 1]) put(g, S(0.016, 10, 8), std(c, 0.7), s * 0.024, 0.05, -0.01).scale.set(1, 1.3, 0.4); return g; }

// Folding backpack stool on the shelf behind the desk.
export function campStool() {
  const g = new THREE.Group(), blk = std('#1b1c1f', 0.5), cloth = std('#5d5a52', 0.95);
  for (const z of [-0.1, 0.1]) { rod(g, [-0.17, 0.01, z], [0.17, 0.42, z], 0.009, blk); rod(g, [0.17, 0.01, z], [-0.17, 0.42, z], 0.009, blk); }
  put(g, R(0.36, 0.015, 0.24, 0.006), std('#28334f', 0.9), 0, 0.42); put(g, R(0.21, 0.28, 0.16, 0.03), cloth, 0, 0.22); return g;
}

export function trailCam() { const g = new THREE.Group(), tan = std('#8b7a5c', 0.8); put(g, R(0.11, 0.14, 0.07, 0.014), tan, 0, 0.07); for (const s of [-1, 1]) put(g, R(0.02, 0.15, 0.085, 0.008), std('#6f6048', 0.8), s * 0.053, 0.075); put(g, C(0.017, 0.017, 0.012), std('#111', 0.2), 0, 0.095, 0.036, Math.PI / 2); put(g, B(0.05, 0.02, 0.004), std('#15171a', 0.3), 0, 0.045, 0.036); return g; }
export function thermalScope() { const g = new THREE.Group(), blk = std('#17181a', 0.5); put(g, C(0.04, 0.04, 0.15), blk, 0, 0.045, 0, Math.PI / 2); put(g, C(0.048, 0.044, 0.04), blk, 0, 0.045, 0.085, Math.PI / 2); put(g, C(0.034, 0.034, 0.005), std('#3a4a66', 0.1, 0.6), 0, 0.045, 0.106, Math.PI / 2); put(g, R(0.07, 0.03, 0.1, 0.01), blk, 0.05, 0.06, -0.02); return g; }
export function foamRoll() { const g = new THREE.Group(); put(g, C(0.075, 0.075, 0.5, 28), std('#1b1c1f', 0.4), 0, 0.075, 0, 0, 0, Math.PI / 2); put(g, C(0.05, 0.05, 0.505, 20), std('#2b2d31', 0.8), 0, 0.075, 0, 0, 0, Math.PI / 2); return g; }
export function bottle() { const g = new THREE.Group(), blk = std('#14161b', 0.35); put(g, C(0.036, 0.036, 0.15), blk, 0, 0.075); put(g, C(0.022, 0.036, 0.03), blk, 0, 0.165); put(g, C(0.016, 0.02, 0.03), blk, 0, 0.19); put(g, C(0.0365, 0.0365, 0.05), std('#e4e7ea', 0.5), 0, 0.07); return g; }
export function dashCam() { const g = new THREE.Group(), blk = std('#111214', 0.35); put(g, R(0.065, 0.045, 0.025, 0.006), blk, 0, 0.0225); put(g, C(0.01, 0.01, 0.01), std('#33405a', 0.1, 0.5), -0.015, 0.022, 0.014, Math.PI / 2); put(g, C(0.005, 0.005, 0.02), blk, 0, 0.055); put(g, S(0.012, 12, 10), blk, 0, 0.073); return g; }

// Fishfinder on its bail mount (also a purchasable product).
export function fishfinder() {
  const g = new THREE.Group(), blk = std('#1a1c1f', 0.5); put(g, R(0.24, 0.135, 0.05, 0.014), blk, 0, 0.1); put(g, R(0.2, 0.02, 0.06, 0.008), blk, 0, 0.012); for (const s of [-1, 1]) put(g, R(0.012, 0.1, 0.03, 0.005), blk, s * 0.122, 0.06);
  put(g, new THREE.PlaneGeometry(0.165, 0.105), new THREE.MeshStandardMaterial({ color: '#000', emissive: '#fff', emissiveMap: sonarTex(), emissiveIntensity: 0.9, roughness: 0.1 }), -0.028, 0.1, 0.0255);
  for (let i = 0; i < 8; i++) put(g, R(0.016, 0.012, 0.006, 0.003), std('#4a4e54', 0.6), 0.074 + (i % 2) * 0.022, 0.14 - Math.floor(i / 2) * 0.025, 0.026);
  return g;
}
