import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { canvasTex } from './textures.js';
import { brandTex } from './art.js';

// The shop assistant: a stylised figure in the store uniform, sculpted in code
// (signed distance fields turned into meshes) and rigged with a few bones.
// Units are metres. The figure stands on y = 0 and faces +z, so its right hand
// is on −x.

// ── sculpting ───────────────────────────────────────────
const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const ease = (k) => k * k * (3 - 2 * k);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
const ball = (x, y, z, cx, cy, cz, r) => Math.hypot(x - cx, y - cy, z - cz) - r;
const egg = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.hypot(a, b, c), k1 = Math.hypot(a / rx, b / ry, c / rz);
  const deep = -Math.min(rx, ry, rz); // the estimate overshoots near the middle
  return k1 < 1e-6 ? deep : Math.max(deep, (k0 * (k0 - 1)) / k1);
};
const limb = (x, y, z, a, b, ra, rb) => {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * ux + py * uy + pz * uz) / (ux * ux + uy * uy + uz * uz), 0, 1);
  return Math.hypot(px - ux * t, py - uy * t, pz - uz * t) - lerp(ra, rb, t);
};
const chain = (x, y, z, pts, k) => { // pts: [x, y, z, r]
  let d = 1;
  for (let i = 1; i < pts.length; i++) d = smin(d, limb(x, y, z, pts[i - 1], pts[i], pts[i - 1][3], pts[i][3]), k);
  return d;
};
const curve = (rows, y) => { // rows: [y, …values], rising y
  if (y <= rows[0][0]) return rows[0].slice(1);
  for (let i = 1; i < rows.length; i++) if (y <= rows[i][0]) {
    const k = ease((y - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]));
    return rows[i].slice(1).map((v, j) => lerp(rows[i - 1][j + 1], v, k));
  }
  return rows.at(-1).slice(1);
};

// Surface nets: mesh the zero level of f inside the box [lo, hi].
function sculpt(f, lo, hi, cell, exact = false) {
  const n = [0, 1, 2].map((i) => Math.ceil((hi[i] - lo[i]) / cell) + 1), [nx, ny, nz] = n;
  const v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k), Q = 4, far = cell * Q * 1.9;
  for (let k = 0; k < nz; k += Q) for (let j = 0; j < ny; j += Q) for (let i = 0; i < nx; i += Q) {
    const h = (Q - 1) / 2, c = f(lo[0] + (i + h) * cell, lo[1] + (j + h) * cell, lo[2] + (k + h) * cell);
    const skip = Math.abs(c) > far; // nowhere near the surface: no need to look closer
    for (let c3 = k; c3 < Math.min(k + Q, nz); c3++) for (let b = j; b < Math.min(j + Q, ny); b++) for (let a = i; a < Math.min(i + Q, nx); a++)
      v[at(a, b, c3)] = skip ? c : f(lo[0] + a * cell, lo[1] + b * cell, lo[2] + c3 * cell);
  }
  const ids = new Int32Array(v.length).fill(-1), pos = [], idx = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = at(i, j, k), s0 = v[o] < 0, dy = nx, dz = nx * ny;
    if (s0 === v[o + 1] < 0 && s0 === v[o + dy] < 0 && s0 === v[o + dy + 1] < 0 && s0 === v[o + dz] < 0 && s0 === v[o + dz + 1] < 0 && s0 === v[o + dz + dy] < 0 && s0 === v[o + dz + dy + 1] < 0) continue; // all inside or all outside
    let sx = 0, sy = 0, sz = 0, m = 0;
    for (let e = 0; e < 12; e++) {
      const ax = e >> 2, p = e & 1, q = (e >> 1) & 1;
      const a = ax === 0 ? [0, p, q] : ax === 1 ? [p, 0, q] : [p, q, 0], b = [...a]; b[ax] = 1;
      const va = v[at(i + a[0], j + a[1], k + a[2])], vb = v[at(i + b[0], j + b[1], k + b[2])];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      sx += a[0] + (b[0] - a[0]) * t; sy += a[1] + (b[1] - a[1]) * t; sz += a[2] + (b[2] - a[2]) * t; m++;
    }
    if (!m) continue;
    ids[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + sx / m) * cell, lo[1] + (j + sy / m) * cell, lo[2] + (k + sz / m) * cell);
  }
  const quad = (a, b, c, d, flip) => { if (Math.min(a, b, c, d) < 0) return; flip ? idx.push(a, c, b, a, d, c) : idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const s = v[at(i, j, k)] < 0;
    if (s !== v[at(i + 1, j, k)] < 0) quad(ids[at(i, j - 1, k - 1)], ids[at(i, j, k - 1)], ids[at(i, j, k)], ids[at(i, j - 1, k)], !s);
    if (s !== v[at(i, j + 1, k)] < 0) quad(ids[at(i - 1, j, k - 1)], ids[at(i - 1, j, k)], ids[at(i, j, k)], ids[at(i, j, k - 1)], !s);
    if (s !== v[at(i, j, k + 1)] < 0) quad(ids[at(i - 1, j - 1, k)], ids[at(i, j - 1, k)], ids[at(i, j, k)], ids[at(i - 1, j, k)], !s);
  }
  const nor = new Float32Array(pos.length), e = cell * 0.6;
  if (exact) for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    const gx = f(x + e, y, z) - f(x - e, y, z), gy = f(x, y + e, z) - f(x, y - e, z), gz = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(gx, gy, gz) || 1;
    nor[i] = gx / l; nor[i + 1] = gy / l; nor[i + 2] = gz / l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  g.setIndex(idx);
  if (!exact) g.computeVertexNormals();
  return g;
}
const eachVertex = (g, fn) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) fn(p.getX(i), p.getY(i), p.getZ(i), i); return g; };
const paint = (g, fn) => {
  const a = new Float32Array(g.attributes.position.count * 3), c = new THREE.Color();
  eachVertex(g, (x, y, z, i) => { fn(c, x, y, z); c.toArray(a, i * 3); });
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
// w(x, y, z) → [[bone, weight], …] (up to four)
const weigh = (g, w) => {
  const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  eachVertex(g, (x, y, z, i) => w(x, y, z).forEach(([b, k], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = k; }));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
};
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const tube = (pts, r, seg = 24, sides = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p))), seg, r, sides);

// ── body shapes ─────────────────────────────────────────
const PIVOT = [0, 1.432, -0.012];      // where the head turns
const HEAD = [0, 1.568, 0.012];        // centre of the skull
const SHOULDER = [0.163, 1.352, -0.008], UPPER = 0.262, FORE = 0.235;

// y → half width, half depth, depth centre
const TORSO = [
  [0.9, 0.152, 0.1, -0.005], [0.98, 0.148, 0.098, -0.003], [1.08, 0.13, 0.088, 0.002], [1.17, 0.136, 0.1, 0.008], [1.25, 0.146, 0.112, 0.012],
  [1.32, 0.148, 0.098, 0.002], [1.37, 0.13, 0.076, -0.008], [1.41, 0.082, 0.058, -0.012], [1.45, 0.05, 0.048, -0.012],
];
const torso = (x, y, z, grow = 0) => {
  const [w, d, c] = curve(TORSO, y), a = Math.abs(x) / (w + grow), b = Math.abs(z - c) / (d + grow);
  return ((a ** 2.5 + b ** 2.5) ** 0.4 - 1) * Math.min(w, d) * 0.8;
};
const shoulders = (x, y, z, r) => limb(Math.abs(x), y, z, [0.03, 1.392, -0.012], [0.145, 1.362, -0.008], r + 0.004, r);
const sweater = (x, y, z) => smax(smin(torso(x, y, z), shoulders(x, y, z, 0.044), 0.04), y - 1.404 + (z + 0.012) * 0.42, 0.008);
const gap = (y) => (y < 1.12 ? -0.01 : 0.004 + 0.056 * ease(clamp((y - 1.12) / 0.3, 0, 1)));   // the open zip
const vest = (x, y, z) => {
  const crease = 0.0022 * Math.sin(y * 70 + x * 26) * smooth(1.2 - y, 0, 0.16) + 0.0014 * Math.sin(y * 41 - x * 55);
  let d = smin(torso(x, y, z, 0.017), shoulders(x, y, z, 0.056), 0.035) + crease;
  d = smax(d, 0.952 - y, 0.02); d = smax(d, y - 1.415, 0.012);
  d = smax(d, Math.abs(x) - 0.171, 0.018);                                                      // armholes
  const flare = 0.078 + (y - 1.4) * 0.42, ring = Math.abs(Math.hypot(x, (z + 0.008) * 1.1) - flare) - 0.0052; // stand-up collar
  d = smin(d, smax(smax(ring, y - 1.482 + Math.max(0, z) * 0.25, 0.006), 1.385 - y, 0.006), 0.012);
  return z > 0 ? smax(d, (gap(y) - Math.abs(x)) * 0.93, 0.005) : d;
};
// first hit from the front, to lay seams and prints on the cloth
const front = (f, x, y, from = 0.2) => { let z = from; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < 0.0004) break; z -= Math.max(d * 0.8, 0.0006); } return z; };

const skinHead = (x0, y, z) => {
  const x = Math.abs(x0);
  let d = smin(egg(x, y, z, 0, 0.03, -0.014, 0.073, 0.086, 0.09), egg(x, y, z, 0, -0.026, 0.022, 0.0585, 0.084, 0.066), 0.03);
  d = smin(d, ball(x, y, z, 0, -0.09, 0.054, 0.0195), 0.035);                    // chin
  d = smin(d, ball(x, y, z, 0.034, -0.026, 0.053, 0.027), 0.03);                 // cheeks
  d = smin(d, egg(x, y, z, 0.024, 0.027, 0.068, 0.024, 0.009, 0.0125), 0.026);    // brow
  d = smax(d, -egg(x, y, z, 0.031, 0.006, 0.099, 0.021, 0.0115, 0.0125), 0.016); // eye sockets
  d = smin(d, egg(x, y, z, 0.031, 0.0045, 0.0715, 0.0165, 0.0105, 0.0115), 0.006);
  d = smin(d, limb(x, y, z, [0, 0.014, 0.083], [0, -0.028, 0.0985], 0.0052, 0.0086), 0.014); // nose
  d = smin(d, egg(x, y, z, 0.0092, -0.0335, 0.0885, 0.0068, 0.0055, 0.0085), 0.007);
  d = smin(d, egg(x, y, z, 0.006, -0.0572, 0.0835, 0.0155, 0.0042, 0.0075), 0.006); // lips
  d = smin(d, egg(x, y, z, 0, -0.0668, 0.083, 0.0155, 0.0052, 0.008), 0.006);
  d = smin(d, egg(x, y, z, 0.073, -0.006, -0.008, 0.008, 0.026, 0.016), 0.008);   // ears
  return smin(d, limb(x, y, z, [0, -0.07, -0.018], [0, -0.2, -0.026], 0.0395, 0.054), 0.03); // neck
};

// a smooth run of points through a lock, with a loose wave towards the ends
const flow = (pts, n, wave = 0) => {
  const c = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(p[0], p[1], p[2])));
  return Array.from({ length: n + 1 }, (_, i) => { const t = i / n, p = c.getPoint(t), q = t * (pts.length - 1), j = Math.min(pts.length - 2, Math.floor(q)), w = wave * smooth(t, 0.4, 0.9); return [p.x + Math.sin(t * 15) * w, p.y, p.z + Math.cos(t * 12) * w * 0.4, lerp(pts[j][3], pts[j + 1][3], ease(q - j))]; });
};
// Hair: long, parted in the middle, one side in front of the shoulder.
const LOCK_R = flow([[-0.03, 0.104, 0.012, 0.024], [-0.071, 0.05, 0.026, 0.023], [-0.083, -0.03, 0.026, 0.024], [-0.089, -0.11, 0.032, 0.03], [-0.1, -0.19, 0.082, 0.034], [-0.101, -0.29, 0.126, 0.037], [-0.092, -0.39, 0.122, 0.034], [-0.08, -0.475, 0.108, 0.019]], 15, 0.007);
const LOCK_L = flow([[0.03, 0.104, 0.012, 0.024], [0.071, 0.05, 0.024, 0.023], [0.083, -0.03, 0.02, 0.024], [0.087, -0.11, 0.004, 0.028], [0.092, -0.175, -0.04, 0.034], [0.082, -0.27, -0.112, 0.034], [0.07, -0.39, -0.122, 0.02]], 12, 0.004);
const BACK = flow([[0, 0, -0.04, 0.078], [0, -0.1, -0.062, 0.078], [0, -0.2, -0.094, 0.064], [-0.01, -0.33, -0.116, 0.046], [-0.01, -0.44, -0.112, 0.012]], 8);
const hairShape = (x, y, z) => {
  let d = egg(x, y, z, 0, 0.032, -0.017, 0.083, 0.097, 0.1);
  d = smin(d, chain(x, y, z, BACK, 0.003), 0.03);
  d = smax(d, -egg(x, y, z, 0, -0.04, 0.1, 0.0655, 0.1155, 0.082), 0.01); // the face
  d = smin(d, x < 0 ? chain(x, y, z, LOCK_R, 0.003) : chain(x, y, z, LOCK_L, 0.003), 0.016);
  if (y > 0.05) d += 0.0045 * Math.exp(-((x / 0.0042) ** 2));              // the parting
  return d + 0.0005 * Math.sin(x * 330 + y * 12 + Math.sin(y * 11) * 1.2) * Math.cos(z * 290 + y * 9);
};

const handShape = (x, y, z) => { // right hand: fingers to −y, palm to +z, thumb on −x
  let d = smin(egg(x, y, z, 0, -0.048, 0, 0.036, 0.046, 0.0135), limb(x, y, z, [0, 0.004, 0], [0, -0.03, 0], 0.0215, 0.022), 0.02);
  for (const [x0, l] of [[-0.0265, 0.066], [-0.0088, 0.074], [0.0088, 0.069], [0.0255, 0.053]]) d = smin(d, limb(x, y, z, [x0 * 0.92, -0.075, 0], [x0 * 1.12, -0.088 - l, 0.003], 0.0088, 0.0066), 0.006);
  d = smin(d, limb(x, y, z, [-0.022, -0.03, 0.006], [-0.047, -0.064, 0.012], 0.0125, 0.0095), 0.014);
  return smin(d, limb(x, y, z, [-0.047, -0.064, 0.012], [-0.056, -0.094, 0.012], 0.009, 0.0072), 0.006);
};

// ── the face, drawn flat and projected from the front ───
const SKIN = '#dcae92';
function faceTex({ blink = false, talk = false } = {}) {
  const W = 1280, K = W / 0.22, HH = Math.round(0.27 * K), X = (x) => (x + 0.11) * K, Y = (y) => (0.135 - y) * K;
  return canvasTex(W, HH, (g) => {
    const soft = (x, y, rx, ry, color) => {
      g.save(); g.translate(X(x), Y(y)); g.scale(rx * K, ry * K);
      const s = g.createRadialGradient(0, 0, 0, 0, 0, 1); s.addColorStop(0, color); s.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
      g.fillStyle = s; g.beginPath(); g.arc(0, 0, 1, 0, 7); g.fill(); g.restore();
    };
    const path = (pts) => { g.beginPath(); pts.forEach((p, i) => (i === 0 ? g.moveTo(X(p[0]), Y(p[1])) : p.length === 4 ? g.quadraticCurveTo(X(p[0]), Y(p[1]), X(p[2]), Y(p[3])) : g.lineTo(X(p[0]), Y(p[1])))); };
    g.fillStyle = SKIN; g.fillRect(0, 0, W, HH);
    soft(0, 0.055, 0.06, 0.035, 'rgba(255,226,206,.3)'); soft(0, -0.01, 0.012, 0.045, 'rgba(255,232,216,.4)'); soft(0, -0.09, 0.024, 0.016, 'rgba(255,226,206,.25)');
    
    for (const s of [-1, 1]) {
      soft(s * 0.04, -0.028, 0.026, 0.019, 'rgba(222,116,98,.34)');                 // blush
      soft(s * 0.031, 0.007, 0.025, 0.016, 'rgba(150,86,66,.3)');                   // around the eye
      soft(s * 0.0125, -0.028, 0.007, 0.012, 'rgba(160,92,70,.26)'); soft(s * 0.0062, -0.0388, 0.0042, 0.0022, 'rgba(84,36,28,.8)');
      soft(s * 0.0295, -0.055, 0.006, 0.006, 'rgba(150,82,62,.36)');
      const e = (x, y) => [s * x, y];
      const upper = [e(0.0165, 0.0012), [...e(0.0225, 0.0102), ...e(0.0318, 0.0106)], [...e(0.0415, 0.0104), ...e(0.0478, 0.0042)]];
      const lower = [[...e(0.0405, -0.0052), ...e(0.0312, -0.0054)], [...e(0.0225, -0.0052), ...e(0.0165, 0.0012)]];
      if (!blink) {
        path([...upper, ...lower]); g.save(); g.fillStyle = '#f1e9e3'; g.fill(); g.clip();
        const ix = s * 0.0317, iy = 0.0032;
        g.fillStyle = '#1c0f0a'; g.beginPath(); g.arc(X(ix), Y(iy), 0.0078 * K, 0, 7); g.fill();
        const ir = g.createRadialGradient(X(ix), Y(iy - 0.002), 0, X(ix), Y(iy), 0.007 * K); ir.addColorStop(0, '#6b3f24'); ir.addColorStop(1, '#2c180f');
        g.fillStyle = ir; g.beginPath(); g.arc(X(ix), Y(iy), 0.0069 * K, 0, 7); g.fill();
        g.fillStyle = '#080403'; g.beginPath(); g.arc(X(ix), Y(iy), 0.003 * K, 0, 7); g.fill();
        g.fillStyle = 'rgba(255,255,255,.95)'; g.beginPath(); g.arc(X(ix - 0.0022), Y(iy + 0.0028), 0.0014 * K, 0, 7); g.fill();
        g.fillStyle = 'rgba(60,28,20,.38)'; g.fillRect(X(s * 0.032 - 0.02), Y(0.0125), 0.04 * K, 0.0064 * K); // lid shadow
        soft(s * 0.0172, 0.001, 0.003, 0.003, 'rgba(205,120,105,.8)'); g.restore();
        g.lineCap = 'round'; g.lineJoin = 'round'; path(upper); g.strokeStyle = '#1b100c'; g.lineWidth = 0.0015 * K; g.stroke();
        path([e(0.045, 0.0072), [...e(0.048, 0.0058), ...e(0.0505, 0.0074)]]); g.lineWidth = 0.0011 * K; g.stroke();
        path([e(0.0478, 0.0042), lower[0]]); g.strokeStyle = 'rgba(60,30,22,.45)'; g.lineWidth = 0.0007 * K; g.stroke();
        path([e(0.0185, 0.0092), [...e(0.027, 0.0152), ...e(0.0345, 0.0145)], [...e(0.043, 0.0132), ...e(0.0478, 0.0085)]]); g.strokeStyle = 'rgba(110,58,42,.5)'; g.lineWidth = 0.0009 * K; g.stroke();
        for (let i = 0; i < 7; i++) { const k = i / 6, x = lerp(0.031, 0.0475, k), y = lerp(0.0104, 0.0048, k ** 2.2); path([e(x, y), [...e(x + 0.0012, y + 0.0022), ...e(x + 0.001 + k * 0.0026, y + 0.0028)]]); g.strokeStyle = '#1b100c'; g.lineWidth = 0.0006 * K; g.stroke(); }
      } else {
        path([...upper, ...lower]); g.fillStyle = '#cf9a80'; g.fill();
        path([e(0.0165, 0.0005), [...e(0.0225, -0.0052), ...e(0.0312, -0.0054)], [...e(0.0405, -0.0052), ...e(0.0492, 0.0045)]]); g.strokeStyle = '#1b100c'; g.lineWidth = 0.002 * K; g.lineCap = 'round'; g.stroke();
      }
      path([e(0.0142, 0.0268), [...e(0.027, 0.0305), ...e(0.0385, 0.0302)], [...e(0.0475, 0.0285), ...e(0.0545, 0.0212)], [...e(0.046, 0.0258), ...e(0.0385, 0.0262)], [...e(0.027, 0.0262), ...e(0.0148, 0.0222)]]); // brow
      g.fillStyle = 'rgba(62,38,28,.72)'; g.shadowColor = 'rgba(62,38,28,.75)'; g.shadowBlur = 12; g.fill(); g.shadowBlur = 0;
    }
    // lips with a light smile
    const drop = talk ? 0.0055 : 0, c = 0.026;
    path([[-c, -0.0565], [-0.013, -0.0548, -0.0055, -0.0532], [0, -0.0556, 0.0055, -0.0532], [0.013, -0.0548, c, -0.0565], [0.0135, -0.0728 - drop, 0, -0.0734 - drop], [-0.0135, -0.0728 - drop, -c, -0.0565]]);
    g.fillStyle = '#c67b70'; g.fill(); soft(0, -0.0685 - drop, 0.009, 0.0028, 'rgba(255,214,205,.5)');
    if (talk) {
      path([[-0.0185, -0.0598], [0, -0.0612, 0.0185, -0.0598], [0.009, -0.0708, 0, -0.071], [-0.009, -0.0708, -0.0185, -0.0598]]); g.fillStyle = '#4d1a1a'; g.fill();
      path([[-0.0155, -0.0603], [0, -0.0615, 0.0155, -0.0603], [0.009, -0.0648, 0, -0.0652], [-0.009, -0.0648, -0.0155, -0.0603]]); g.fillStyle = '#f5efe9'; g.fill();
    } else {
      path([[-0.0285, -0.0545], [-0.015, -0.0637, 0, -0.0624], [0.015, -0.0637, 0.0285, -0.0545]]); g.strokeStyle = 'rgba(112,42,40,.85)'; g.lineWidth = 0.001 * K; g.lineCap = 'round'; g.stroke();
    }
  });
}

const clothTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${i % 2 ? '120,120,125' : '255,255,255'},.03)`; g.fillRect((i * 97) % w, (i * 61) % h, 2, 1); }
});
const ribTex = () => canvasTex(256, 32, (g, w, h) => { for (let i = 0; i < 64; i++) { g.fillStyle = i % 2 ? '#f6f4ef' : '#c9c6c0'; g.fillRect(i * 4, 0, 4, h); } });

// ── pose ────────────────────────────────────────────────
// wrist, way the elbow points, way the fingers point, way the palm faces, finger curl
const REST = {
  R: { at: V(-0.092, 1.012, 0.2), pole: V(-1, -0.25, -0.75), dir: V(0.82, -0.55, 0.1), palm: V(-0.1, -0.2, -1), curl: 0.5 },
  L: { at: V(0.09, 1.0, 0.172), pole: V(1, -0.25, -0.75), dir: V(-0.82, -0.55, 0.12), palm: V(0.1, -0.2, -1), curl: 0.42 },
};
const WAVE = { at: V(-0.335, 1.455, 0.13), pole: V(-0.75, -1, -0.25), dir: V(-0.08, 1, 0.05), palm: V(0.1, 0, 1), curl: 0.06 };

const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4();
const basis = (q, y, z) => { _y.copy(y).normalize(); _x.crossVectors(_y, z).normalize(); _z.crossVectors(_x, _y); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };

export class Seller {
  constructor({ x, z, yaw = 0 }) {
    this.root = new THREE.Group(); this.root.position.set(x, 0, z); this.root.rotation.y = yaw;
    this.body = new THREE.Group(); this.root.add(this.body);
    this.pos = new THREE.Vector2(x, z);
    this.home = yaw; this.yaw = yaw; this.look = { yaw: 0, pitch: 0 };
    this.t = 0; this.waveT = -1; this.lastWave = -1e9; this.near = true; this.blinkIn = 2; this.talkT = 0;
    this.#build();
    this.#pose(0, 0);
  }

  #add(parent, geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = false; parent.add(m); return m; }
  #skin(geo, mat, bones, binds) {
    const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = true; m.frustumCulled = false;
    this.body.add(m); m.bind(new THREE.Skeleton(bones, binds.map(([a, b, c]) => new THREE.Matrix4().makeTranslation(-a, -b, -c))), new THREE.Matrix4());
    return m;
  }

  #build() {
    const std = (o) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
    const cloth = clothTex(); cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping;
    const skin = std({ color: SKIN, roughness: 0.58 }), white = std({ color: '#efede8', map: cloth, roughness: 0.92 }), rib = std({ map: ribTex(), roughness: 0.95, side: THREE.DoubleSide });
    const black = std({ color: '#1b1c1f', map: cloth, roughness: 0.82 }), seam = std({ color: '#0b0b0d', roughness: 0.7 }), zip = std({ color: '#3b3d42', roughness: 0.35, metalness: 0.6 });
    const pants = std({ color: '#141417', roughness: 0.9 }), red = std({ color: '#9c1222', roughness: 0.2 }), silver = std({ color: '#d9dbe0', roughness: 0.2, metalness: 0.9 });
    const { body } = this;

    // torso, vest and trousers
    const wrapUV = (g) => eachVertex(g, (x, y, z, i) => g.attributes.uv.setXY(i, Math.atan2(x, z) * 1.6, y * 8));
    this.chest = new THREE.Group(); body.add(this.chest);
    this.#add(this.chest, wrapUV(sculpt(sweater, [-0.2, 0.93, -0.14], [0.2, 1.45, 0.15], 0.008)), white);
    this.#add(this.chest, wrapUV(sculpt(vest, [-0.2, 0.935, -0.16], [0.2, 1.495, 0.17], 0.0058)), black);
    const neck = new THREE.TorusGeometry(0.07, 0.0088, 10, 48); neck.rotateX(Math.PI / 2 + 0.38); neck.scale(1.02, 1, 0.92); neck.translate(0, 1.4, -0.006);
    const nuv = neck.attributes.uv; for (let i = 0; i < nuv.count; i++) nuv.setX(i, nuv.getX(i) * 2); rib.map.wrapS = THREE.RepeatWrapping;
    this.#add(this.chest, neck, rib, false);
    const onVest = (pts, off = 0.0006) => pts.map(([x, y]) => [x, y, front(vest, x, y) + off]);
    const line = (x0, y0, x1, y1, n = 10) => Array.from({ length: n + 1 }, (_, i) => [lerp(x0, x1, i / n), lerp(y0, y1, i / n)]);
    const zips = [tube(onVest(line(0, 0.957, 0, 1.112)), 0.0022, 24)];
    for (const s of [-1, 1]) zips.push(tube(Array.from({ length: 15 }, (_, i) => { const y = 1.115 + i * 0.0195, x = s * (gap(y) + 0.004); return [x, y, front(vest, x, y) + 0.0004]; }), 0.0019, 40));
    const pull = new THREE.BoxGeometry(0.006, 0.026, 0.003); pull.translate(0.002, 1.098, front(vest, 0.002, 1.098) + 0.003);
    this.#add(this.chest, mergeGeometries([...zips, pull].map((g) => g.toNonIndexed())), zip, false);
    const seams = [];
    for (const s of [-1, 1]) seams.push(tube(onVest(line(s * 0.066, 1.262, s * 0.152, 1.262)), 0.0012, 20), tube(onVest(line(s * 0.066, 1.262, s * 0.062, 1.06)), 0.0012, 20), tube(onVest(line(s * 0.008, 1.06, s * 0.148, 1.052)), 0.0012, 24), tube(onVest(line(s * 0.118, 1.02, s * 0.126, 0.972)), 0.0016, 12));
    this.#add(this.chest, mergeGeometries(seams), seam, false);
    const logo = (x0, w) => { // printed name, laid on the cloth
      const g = new THREE.PlaneGeometry(w, w * 0.2, 14, 3), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const x = x0 + p.getX(i), y = 1.292 + p.getY(i); p.setXYZ(i, x, y, front(vest, x, y) + 0.0016); }
      g.computeVertexNormals(); return g;
    };
    const print = brandTex('GARMIN', '#ffffff', { w: 512, h: 102, weight: 700 });
    this.#add(this.chest, logo(0.092, 0.1), new THREE.MeshBasicMaterial({ map: print, transparent: true, color: '#e9ebee' }), false);

    const legs = (x, y, z) => {
      let d = smax(torso(x, Math.max(y, 0.9), z, 0.004), y - 1.0, 0.01);
      d = smax(d, 0.84 - y, 0.05);
      return smin(d, chain(Math.abs(x), y, z, [[0.076, 0.88, -0.008, 0.083], [0.08, 0.52, 0, 0.062], [0.082, 0.07, -0.012, 0.053]], 0.03), 0.03);
    };
    this.#add(body, sculpt(legs, [-0.2, 0.0, -0.13], [0.2, 1.02, 0.13], 0.011), pants);
    const shoe = (x, y, z) => smax(smin(egg(Math.abs(x), y, z, 0.085, 0.035, 0.06, 0.042, 0.042, 0.115), egg(Math.abs(x), y, z, 0.083, 0.05, -0.03, 0.037, 0.055, 0.05), 0.03), 0.004 - y, 0.006);
    this.#add(body, sculpt(shoe, [-0.14, -0.01, -0.1], [0.14, 0.12, 0.19], 0.008), std({ color: '#e9e8e4', roughness: 0.6 }));

    // head
    this.head = new THREE.Group(); this.head.position.set(...PIVOT); body.add(this.head);
    const inHead = new THREE.Group(); inHead.position.set(HEAD[0] - PIVOT[0], HEAD[1] - PIVOT[1], HEAD[2] - PIVOT[2]); this.head.add(inHead);
    const headGeo = sculpt(skinHead, [-0.1, -0.235, -0.12], [0.1, 0.13, 0.125], 0.003, true);
    eachVertex(headGeo, (x, y, z, i) => headGeo.attributes.uv.setXY(i, (x + 0.11) / 0.22, (y + 0.135) / 0.27));
    paint(headGeo, (c, x, y, z) => c.setScalar(1).lerp(new THREE.Color('#d39d86'), 0.5 * smooth(-y, 0.085, 0.125) * (1 - smooth(z, 0.02, 0.06))));
    this.faces = { open: faceTex(), blink: faceTex({ blink: true }), talk: faceTex({ talk: true }) };
    this.faceMat = std({ map: this.faces.open, roughness: 0.52, vertexColors: true });
    this.#add(inHead, headGeo, this.faceMat);
    const studs = [-1, 1].map((s) => { const g = new THREE.SphereGeometry(0.0032, 10, 8); g.translate(s * 0.079, -0.029, 0); return g; });
    this.#add(inHead, mergeGeometries(studs), silver, false);

    // hair: a sculpted volume with loose strands on top; it follows the head
    // near the face and rests on the shoulders further down
    const tone = (c, y, n) => c.set('#21150f').lerp(new THREE.Color('#62412d'), clamp(smooth(-y, 0.02, 0.42) * 0.75 + n, 0, 1));
    const hair = sculpt(hairShape, [-0.16, -0.51, -0.185], [0.15, 0.145, 0.19], 0.0062);
    paint(hair, (c, x, y, z) => tone(c, y, 0.05 * Math.sin(x * 420 + y * 6)));
    const strands = [], rand = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
    const strand = (path, n, spread) => {
      const c = new THREE.CatmullRomCurve3(path.map((p) => V(p[0], p[1], p[2])));
      for (let i = 0; i < n; i++) {
        const a = rand() * 6.283, w = rand() * 6.283, end = 0.82 + rand() * 0.18, pts = [];
        for (let k = 0; k <= 12; k++) {
          const t = (k / 12) * end, p = c.getPoint(t), q = t * (path.length - 1), j = Math.min(path.length - 2, Math.floor(q));
          const r = lerp(path[j][3], path[j + 1][3], q - j) * spread, b = a + Math.sin(t * 5 + w) * 0.35;
          pts.push([p.x + Math.cos(b) * r, p.y, p.z + Math.sin(b) * r]);
        }
        const g = tube(pts, 0.0008 + rand() * 0.0009, 20, 3), lift = rand() * 0.22;
        strands.push(paint(g, (col, x, y) => tone(col, y, lift)));
      }
    };
    strand(LOCK_R, 170, 1.02); strand(LOCK_L, 76, 1.0); strand(BACK.slice(1), 56, 1.02);
    const hairGeo = mergeGeometries([hair, ...strands]); hairGeo.translate(...HEAD);
    weigh(hairGeo, (x, y) => { const k = smooth(y - HEAD[1], -0.3, -0.09); return [[0, 1 - k], [1, k]]; });
    const still = new THREE.Object3D(); body.add(still);
    this.#skin(hairGeo, std({ vertexColors: true, roughness: 0.66, envMapIntensity: 0.6 }), [still, this.head], [[0, 0, 0], PIVOT]);

    // arms: a soft sleeve, ribbed cuff and a hand with bending fingers
    this.arms = {};
    for (const [key, s] of [['R', -1], ['L', 1]]) {
      const bone = () => { const o = new THREE.Object3D(); body.add(o); return o; };
      const up = bone(), fore = bone(), hand = bone(), f1 = new THREE.Object3D(), f2 = new THREE.Object3D();
      f1.position.y = -0.084; f2.position.y = -0.034; hand.add(f1); f1.add(f2);
      const L = UPPER + FORE, rows = 56, seg = 32, ring = [[0, 0.05], [0.06, 0.0545], [0.16, 0.052], [0.26, 0.05], [0.34, 0.051], [0.415, 0.0515], [0.444, 0.044], [0.452, 0.031], [L, 0.029]];
      const sleeve = new THREE.CylinderGeometry(1, 1, 1, seg, rows, true);
      eachVertex(sleeve, (x, y, z, i) => {
        const t = (0.5 - y) * (0.452 + 0.04) - 0.04, a = Math.atan2(x, z);
        const bend = Math.exp(-(((t - UPPER) / 0.07) ** 2)), cuff = Math.exp(-(((t - 0.41) / 0.05) ** 2));
        const fold = (0.0042 * bend + 0.0036 * cuff) * Math.sin(t * 135 + Math.sin(a + s) * 2.6) * (0.55 + 0.45 * Math.sin(a * 2 + t * 25)) + 0.0017 * Math.sin(a * 3 + t * 34) + 0.0014 * Math.sin(a * 2 - t * 52 + s);
        const r = t < 0 ? Math.sqrt(Math.max(0, 1 - (t / 0.04) ** 2)) * 0.05 : curve(ring, t)[0] + fold * smooth(t, 0, 0.05);
        sleeve.attributes.position.setXYZ(i, Math.sin(a) * r, -t, Math.cos(a) * r);
        sleeve.attributes.uv.setXY(i, (a / 6.283) * 3, t * 6);
      });
      sleeve.computeVertexNormals();
      // close the seam in the shading where the cylinder wraps around
      const nn = sleeve.attributes.normal; for (let r = 0; r <= rows; r++) { const a = r * (seg + 1), b = a + seg, n = V(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize(); nn.setXYZ(a, n.x, n.y, n.z); nn.setXYZ(b, n.x, n.y, n.z); }
      const bend = (x, y) => { const k = smooth(-y, UPPER - 0.055, UPPER + 0.055); return [[0, 1 - k], [1, k]]; };
      const armBind = [[0, 0, 0], [0, -UPPER, 0]];
      this.#skin(weigh(sleeve, bend), white, [up, fore], armBind);
      const cuff = new THREE.CylinderGeometry(0.0345, 0.0315, 0.056, 28, 1, true); cuff.translate(0, -0.4705, 0);
      this.#skin(weigh(cuff, () => [[1, 1]]), rib, [up, fore], armBind);

      const side = (g) => { if (s > 0) { g.scale(-1, 1, 1); const ix = g.index.array; for (let i = 0; i < ix.length; i += 3) [ix[i], ix[i + 1]] = [ix[i + 1], ix[i]]; } return g; };
      const handBind = [[0, 0, 0], [0, -0.084, 0], [0, -0.118, 0]];
      const wHand = (x, y) => { // the thumb stays with the palm
        if (x * -s < -0.0395 && y > -0.106) return [[0, 1]];
        const a = smooth(-y, 0.074, 0.094), b = smooth(-y, 0.11, 0.126); return [[0, 1 - a], [1, a * (1 - b)], [2, a * b]];
      };
      this.#skin(weigh(side(sculpt(handShape, [-0.072, -0.178, -0.034], [0.05, 0.04, 0.036], 0.0029, true)), wHand), skin, [hand, f1, f2], handBind);
      const nails = [[-0.0297, 0.066], [-0.0099, 0.074], [0.0099, 0.069], [0.0286, 0.053]].map(([x, l]) => { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(0.0048, 0.0082, 0.0022); g.translate(x, -0.0865 - l, -0.0036); return g; });
      const tn = new THREE.SphereGeometry(1, 10, 8); tn.scale(0.0052, 0.0085, 0.0024); tn.translate(-0.0555, -0.092, 0.0055); nails.push(tn);
      this.#skin(weigh(side(mergeGeometries(nails)), wHand), red, [hand, f1, f2], handBind);
      const band = new THREE.TorusGeometry(0.0092, 0.0012, 6, 20); band.rotateX(Math.PI / 2); band.translate(0.009, -0.1, 0.001);
      this.#skin(weigh(side(band), wHand), silver, [hand, f1, f2], handBind);
      this.arms[key] = { s, up, fore, hand, f1, f2 };
    }
  }

  #arm(key, at, pole, dir, palm, curl) {
    const a = this.arms[key], S = V(a.s * SHOULDER[0], SHOULDER[1], SHOULDER[2]);
    const d = at.clone().sub(S), l = Math.min(d.length(), (UPPER + FORE) * 0.985); d.normalize();
    const cos = clamp((UPPER * UPPER + l * l - FORE * FORE) / (2 * UPPER * l), -1, 1);
    const out = pole.clone().addScaledVector(d, -pole.dot(d)).normalize();
    const elbow = S.clone().addScaledVector(d, cos * UPPER).addScaledVector(out, Math.sqrt(1 - cos * cos) * UPPER);
    const wrist = S.clone().addScaledVector(d, l);
    a.up.position.copy(S); basis(a.up.quaternion, S.clone().sub(elbow), out.clone().negate());
    a.fore.position.copy(elbow); basis(a.fore.quaternion, elbow.clone().sub(wrist), out.clone().negate());
    a.hand.position.copy(wrist); basis(a.hand.quaternion, dir.clone().negate(), palm);
    a.f1.rotation.x = -curl; a.f2.rotation.x = -curl * 1.2;
  }

  // k: 0 hands folded … 1 hand up; swing: −1 … 1
  #pose(k, swing) {
    const breath = Math.sin(this.t * 1.7), b = breath * 0.0025;
    const mix = (p, w) => p.clone().lerp(w, k), r = REST.R;
    const at = mix(r.at, WAVE.at); at.z += Math.sin(k * Math.PI) * 0.1; at.x += swing * 0.035 * k - Math.sin(k * Math.PI) * 0.06; at.y += b;
    const dir = mix(r.dir, WAVE.dir); dir.x += swing * 0.36 * k - Math.sin(k * Math.PI) * 0.5;
    const palm = mix(r.palm, WAVE.palm); palm.x += Math.sin(k * Math.PI) * 0.9;
    this.#arm('R', at, mix(r.pole, WAVE.pole), dir, palm, lerp(r.curl, WAVE.curl, k));
    this.#arm('L', REST.L.at.clone().add(V(0, b, 0)), REST.L.pole, REST.L.dir, REST.L.palm, REST.L.curl);
    this.chest.scale.set(1, 1, 1 + breath * 0.006);
  }

  wave(talk = 1.6) { this.waveT = 0; this.talkT = talk; this.lastWave = this.t; }
  get waving() { return this.waveT >= 0; }
  mouth(v = V()) { return v.set(0, 0.2, 0).applyMatrix4(this.head.matrixWorld); } // just above the face, for the speech bubble

  // Returns true when the visitor has just come close (after being away).
  update(dt, visitor) {
    this.t += dt;
    const dx = visitor.x - this.pos.x, dz = visitor.y - this.pos.y, dist = Math.hypot(dx, dz);
    // turn towards the visitor: the body a little, the head the rest
    const want = Math.atan2(dx, dz); let off = Math.atan2(Math.sin(want - this.home), Math.cos(want - this.home));
    if (Math.abs(off) > 1.9) off = 0; // someone behind: keep facing the shop
    const a = 1 - Math.exp(-dt * 2.6);
    this.yaw += (this.home + clamp(off * 0.6, -0.6, 0.6) - this.yaw) * a;
    this.root.rotation.y = this.yaw + Math.sin(this.t * 0.45) * 0.015;
    const b = 1 - Math.exp(-dt * 5);
    this.look.yaw += (clamp(this.home + off - this.yaw, -0.5, 0.5) - this.look.yaw) * b;
    this.look.pitch += (clamp(-0.06 / Math.max(dist, 0.8), -0.1, 0.1) - this.look.pitch) * b;

    let k = 0, swing = 0;
    if (this.waveT >= 0) {
      this.waveT += dt; const T = this.waveT;
      k = ease(clamp(T / 0.55, 0, 1)) * (1 - ease(clamp((T - 2.5) / 0.7, 0, 1)));
      swing = Math.sin((T - 0.45) * 2 * Math.PI * 1.9) * smooth(T, 0.4, 0.7);
      if (T > 3.2) this.waveT = -1;
    }
    this.#pose(k, swing);
    this.body.rotation.z = -0.025 * k + Math.sin(this.t * 0.6) * 0.006;
    this.head.rotation.set(this.look.pitch + Math.sin(this.t * 0.8) * 0.008 + (this.talkT > 0 ? Math.sin(this.t * 7) * 0.018 : 0), this.look.yaw, 0.07 * k + Math.sin(this.t * 0.5) * 0.012, 'YXZ');

    // blinking and talking
    this.blinkIn -= dt; if (this.blinkIn < -0.13) this.blinkIn = 1.8 + Math.random() * 3.4;
    if (this.talkT > 0) this.talkT -= dt;
    const map = this.blinkIn < 0 ? this.faces.blink : this.talkT > 0 && Math.sin(this.t * 21) + Math.sin(this.t * 13) > 0.1 ? this.faces.talk : this.faces.open;
    if (this.faceMat.map !== map) this.faceMat.map = map;

    if (dist > 3.4) this.near = false;
    if (!this.near && dist < 2.5) { this.near = true; return true; }
    return false;
  }
}
