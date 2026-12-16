import * as THREE from 'three';
import photoUrl from './assets/seller.jpg';

// The shop assistant, made the way early-2000s open-world games made their
// people: a low-poly body traced from a photo, wrapped in one small texture
// repainted from it in broad strokes and few tones, then lit per corner by the
// shop's own lamps. Units are metres; it stands on y = 0 and faces +z, so
// its right hand is on −x.

const clamp = THREE.MathUtils.clamp, lerp = THREE.MathUtils.lerp, smooth = THREE.MathUtils.smoothstep;
const ease = (k) => k * k * (3 - 2 * k);
const V = (x, y, z) => new THREE.Vector3(x, y, z);
// rows: [key, …values] with a rising key, joined by straight lines
const table = (rows) => (k, j = 1) => {
  if (k <= rows[0][0]) return rows[0][j];
  for (let i = 1; i < rows.length; i++) if (k <= rows[i][0]) return lerp(rows[i - 1][j], rows[i][j], (k - rows[i - 1][0]) / (rows[i][0] - rows[i - 1][0]));
  return rows.at(-1)[j];
};

// ── photo space ─────────────────────────────────────────
// Outlines below are in pixels of the original 1500 × 2000 photo. The texture
// holds the part from (200, 480), 860 × 1420 px.
const CROP = { x: 200, y: 480, w: 860, h: 1420 }, M = 1 / 1690;
const X = (px) => (px - 625) * M, Y = (py) => 1.455 + (905 - py) * M;
const U = (px) => (px - CROP.x) / CROP.w, W = (py) => 1 - (py - CROP.y) / CROP.h;

export async function loadSellerPhoto() {
  const img = new Image(); img.src = photoUrl;
  try { await img.decode(); return img; } catch { return null; } // the shop opens even if the picture does not load
}
// One frame of the texture: eyes open, eyes shut, or mouth open.
function frameTex(img, mood) {
  const c = document.createElement('canvas'); c.width = img?.width ?? 4; c.height = img?.height ?? 4;
  if (!img) return new THREE.CanvasTexture(c);
  const g = c.getContext('2d'), s = img.width / CROP.w;
  g.drawImage(img, 0, 0);
  const copy = (x, y, w, h, x2, y2, w2 = w, h2 = h) => g.drawImage(img, (x - CROP.x) * s, (y - CROP.y) * s, w * s, h * s, x2, y2, w2, h2);
  g.setTransform(s, 0, 0, s, -CROP.x * s, -CROP.y * s); // draw in photo pixels
  if (mood === 'blink') for (const [x0, x1, y] of [[527, 584, 723], [637, 702, 723]]) {
    g.save(); g.beginPath(); g.ellipse((x0 + x1) / 2, y - 11, (x1 - x0) / 2, 13, 0, 0, 7); g.clip(); copy(x0, 691, x1 - x0, 8, x0, 696, x1 - x0, 32); g.restore();
    g.strokeStyle = '#2a1812'; g.lineWidth = 3.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0 + 2, y - 8); g.quadraticCurveTo((x0 + x1) / 2, y + 5, x1 - 2, y - 8); g.stroke();
  }
  if (mood === 'talk') {
    g.save(); g.beginPath(); g.ellipse(617, 856, 50, 24, 0, 0, 7); g.clip(); copy(560, 838, 114, 40, 560, 847); g.restore();
    g.fillStyle = '#3d1615'; g.beginPath(); g.ellipse(617, 842, 34, 6, 0, 0, 7); g.fill();
    g.fillStyle = '#cfc0b2'; g.beginPath(); g.ellipse(617, 839.6, 23, 2.8, 0, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

// ── low-poly building ───────────────────────────────────
const P = (px, py, z, u = px, v = py) => [X(px), Y(py), z, U(u), W(v)];
// Join rows of points (top to bottom, left to right) into a surface.
function sheet(rows, closed = false) {
  const n = rows[0].length, pos = [], uv = [], idx = [];
  for (const r of rows) for (const p of r) { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); }
  for (let r = 0; r < rows.length - 1; r++) for (let c = 0; c < (closed ? n : n - 1); c++) {
    const a = r * n + c, b = r * n + ((c + 1) % n), d = a + n, e = b + n; idx.push(a, d, b, b, d, e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  return g;
}
const join = (list) => {
  const pos = [], uv = [], idx = []; let o = 0;
  for (const g of list) { pos.push(...g.attributes.position.array); uv.push(...g.attributes.uv.array); for (const i of g.index.array) idx.push(i + o); o += g.attributes.position.count; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
};
// Shading baked into the corners, like the old engines did: sides and back fall off.
const bake = (g, { side = 0.78, back = 0.6, tint = [1, 1, 1] } = {}) => {
  g.computeVertexNormals(); const n = g.attributes.normal, a = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) { const z = n.getZ(i), k = (z > 0 ? lerp(side, 1, Math.min(1, z * 1.7)) : lerp(side, back, -z)) * (1 + 0.08 * Math.min(0, n.getY(i))); for (let j = 0; j < 3; j++) a[i * 3 + j] = k * tint[j]; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
};
// w(x, y, z) → [[bone, weight], …]
const weigh = (g, w) => {
  const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) w(p.getX(i), p.getY(i), p.getZ(i)).forEach(([b, k], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = k; });
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return g;
};

// ── traced outlines ─────────────────────────────────────
const PIVOT = [X(640), Y(955), -0.012];            // where the head turns
const SHOULDER = { R: [-0.181, 1.354, -0.012], L: [0.177, 1.354, -0.014] }, UPPER = 0.25, FORE = 0.24;

// face: y → left edge, right edge, middle, depth
const face = table([[560, 520, 720, 614, 0.07], [600, 498, 735, 613, 0.083], [650, 490, 745, 612, 0.089], [700, 492, 746, 611, 0.087], [740, 496, 747, 610, 0.085], [780, 503, 744, 611, 0.085], [820, 516, 734, 615, 0.084], [850, 530, 722, 617, 0.082], [870, 547, 711, 619, 0.079], [888, 572, 690, 621, 0.073], [900, 596, 663, 623, 0.066], [906, 612, 644, 625, 0.061]]);
const bump = (px, py, x, y, sx, sy, h) => h * Math.exp(-(((px - x) / sx) ** 2) - (((py - y) / sy) ** 2));
const noseH = table([[692, 0.002], [712, 0.005], [740, 0.012], [770, 0.0215], [782, 0.019], [794, 0.006], [804, 0]]), noseW = table([[700, 13], [745, 15], [780, 23]]);
const faceZ = (px, py) => {
  const l = face(py, 1), r = face(py, 2), m = face(py, 3), u = clamp(px < m ? (px - m) / (m - l) : (px - m) / (r - m), -1, 1);
  let z = face(py, 4) * Math.sqrt(1 - Math.abs(u) ** 2.5) - 0.004;
  z += noseH(py) * Math.exp(-(((px - 610) / noseW(py)) ** 2));
  // eyes sit in sockets under a soft brow; the bridge of the nose stays high between them
  z += bump(px, py, 556, 716, 30, 17, -0.0085) + bump(px, py, 669, 716, 30, 17, -0.0085) + bump(px, py, 552, 684, 38, 11, 0.0032) + bump(px, py, 672, 684, 38, 11, 0.0032);
  z += bump(px, py, 611, 716, 11, 20, 0.003);
  // nose wings and the dip under the nose
  z += bump(px, py, 591, 784, 9, 9, 0.0055) + bump(px, py, 631, 784, 9, 9, 0.0055) + bump(px, py, 612, 812, 9, 8, -0.0018);
  // upper and lower lip with the mouth line between, a dip under the lip, the chin
  z += bump(px, py, 615, 829, 30, 8, 0.0062) + bump(px, py, 617, 850, 26, 9, 0.0072) + bump(px, py, 616, 840, 34, 3, -0.0026);
  z += bump(px, py, 618, 866, 26, 6, -0.0028) + bump(px, py, 621, 884, 26, 13, 0.0058);
  // cheekbones, softer cheeks below them, the jaw turning back
  z += bump(px, py, 538, 768, 26, 24, 0.0062) + bump(px, py, 699, 768, 26, 24, 0.0062) + bump(px, py, 556, 820, 22, 22, -0.0022) + bump(px, py, 680, 820, 22, 22, -0.0022);
  z -= 0.006 * smooth(Math.abs(u), 0.72, 1) * smooth(py, 800, 880);
  return z;
};
// hair: y → outer left, inner left, inner right, outer right, depth at the back
const hair = table([[494, 590, 632, 632, 662, 0.03], [506, 552, 628, 628, 684, 0.058], [525, 520, 622, 622, 708, 0.08], [550, 494, 616, 616, 734, 0.094], [575, 479, 608, 622, 752, 0.102], [600, 469, 553, 668, 764, 0.107], [625, 462, 526, 692, 776, 0.11], [655, 456, 509, 711, 786, 0.112], [690, 453, 501, 734, 796, 0.112], [730, 452, 500, 746, 802, 0.111], [770, 448, 504, 745, 806, 0.108], [810, 434, 515, 737, 808, 0.104], [845, 420, 531, 725, 812, 0.1], [875, 408, 552, 722, 820, 0.097], [905, 398, 570, 722, 828, 0.095]]);
const hairRows = [494, 506, 525, 550, 575, 600, 625, 655, 690, 730, 770, 810, 845, 875, 905];
// the long lock in front: y → left, right, distance in front of the chest
const lock = [[790, 444, 506, -0.014], [835, 428, 535, 0], [870, 408, 552, 0.004], [905, 388, 566, 0.012], [950, 350, 545, 0.02], [1000, 326, 515, 0.024], [1060, 318, 500, 0.026], [1130, 324, 468, 0.028], [1200, 332, 450, 0.028], [1280, 330, 440, 0.028], [1350, 328, 430, 0.027], [1410, 325, 444, 0.026], [1455, 327, 472, 0.022], [1490, 345, 474, 0.018], [1525, 382, 450, 0.013], [1556, 430, 444, 0.006]];
// torso: y → left, right, part of the photo that really shows the vest (left, right), depth front, depth back
const torso = table([[878, 606, 694, 612, 690, 0.043, 0.05], [908, 600, 706, 606, 702, 0.0445, 0.052], [934, 572, 744, 576, 740, 0.047, 0.056], [958, 470, 790, 480, 785, 0.05, 0.062], [982, 400, 848, 520, 838, 0.062, 0.076], [1010, 338, 892, 345, 880, 0.076, 0.086], [1060, 332, 890, 345, 878, 0.096, 0.094], [1110, 336, 868, 350, 856, 0.11, 0.098], [1160, 340, 850, 350, 838, 0.121, 0.1], [1250, 343, 840, 352, 826, 0.126, 0.1], [1350, 348, 834, 355, 818, 0.12, 0.096], [1440, 354, 830, 360, 812, 0.114, 0.092], [1520, 362, 826, 432, 772, 0.111, 0.092], [1590, 368, 822, 446, 728, 0.111, 0.095], [1650, 374, 816, 486, 700, 0.112, 0.098]]);
const torsoRows = [878, 908, 934, 958, 982, 1010, 1035, 1060, 1085, 1110, 1135, 1160, 1185, 1210, 1250, 1300, 1350, 1400, 1440, 1480, 1520, 1590, 1650];
// the front is rounded, with a chest and the waist drawn in below it
const torsoZ = (px, py) => {
  const l = torso(py, 1), r = torso(py, 2), m = (l + r) / 2, u = clamp((px - m) / ((r - l) / 2), -1, 1);
  const chest = 0.019 * (Math.exp(-(((px - (m - 92)) / 64) ** 2) - (((py - 1150) / 62) ** 2)) + Math.exp(-(((px - (m + 92)) / 64) ** 2) - (((py - 1150) / 62) ** 2)));
  const waist = 1 - 0.13 * Math.exp(-(((py - 1400) / 90) ** 2));
  return (torso(py, 5) * (1 - Math.abs(u) ** 2.6) ** 0.45) * waist + chest * (1 - Math.abs(u) ** 2);
};
// the back: shoulder blades high up, the small of the back curving in
const backZ = (py, u) => {
  const blades = 0.012 * Math.exp(-(((py - 1090) / 70) ** 2)) * Math.exp(-(((Math.abs(u) - 0.45) / 0.3) ** 2));
  const small = 1 - 0.16 * Math.exp(-(((py - 1420) / 100) ** 2));
  return (torso(py, 6) * (1 - Math.abs(u) ** 2.6) ** 0.45) * small + blades;
};
// the waist drawn in at the sides too (photo pixels)
// shoulders slope down to the arms instead of ending in square corners
const slope = (py, u) => py + 34 * smooth(Math.abs(u), 0.5, 1) * (1 - smooth(py, 1000, 1075));
const pinch = (py) => 16 * Math.exp(-(((py - 1400) / 80) ** 2));
// the clean sleeve (on the right of the photo): outer and inner edge from shoulder to cuff
const SLEEVE = [[-0.034, 0.012, 918, 1024, 884, 1078], [-0.018, 0.036, 924, 1028, 880, 1084], [-0.002, 0.048, 936, 1040, 872, 1100], [0.035, 0.054, 962, 1084, 862, 1150], [0.085, 0.052, 988, 1168, 858, 1215], [0.15, 0.049, 996, 1285, 846, 1312], [0.205, 0.046, 999, 1385, 842, 1398], [0.25, 0.045, 1010, 1466, 842, 1452], [0.295, 0.047, 988, 1536, 826, 1530], [0.345, 0.045, 940, 1628, 780, 1585], [0.395, 0.04, 880, 1708, 740, 1625], [0.43, 0.037, 818, 1782, 722, 1662], [0.442, 0.032, 754, 1768, 712, 1697], [0.49, 0.029, 706, 1796, 676, 1738]];
// folded hands: x → top, bottom
const FOLDED = [[430, 1811, 1820], [450, 1796, 1844], [480, 1773, 1858], [508, 1748, 1866], [530, 1768, 1878], [550, 1788, 1885], [570, 1780, 1872], [592, 1769, 1858], [616, 1755, 1872], [640, 1734, 1866], [662, 1758, 1856], [690, 1804, 1846], [704, 1824, 1836]];

// ── pose ────────────────────────────────────────────────
// wrist, way the elbow points, way the fingers point, way the palm faces, finger curl
const REST = {
  R: { at: V(X(468), Y(1772), 0.168), pole: V(-0.7, -0.2, -0.8), dir: V(0.82, -0.55, 0.1), palm: V(-0.1, -0.2, -1), curl: 0.45 },
  L: { at: V(X(684), Y(1775), 0.162), pole: V(0.7, -0.2, -0.8), dir: V(-0.82, -0.55, 0.12), palm: V(0.1, -0.2, -1), curl: 0.4 },
};
const WAVE = { at: V(-0.335, 1.45, 0.13), pole: V(-0.75, -1, -0.25), dir: V(-0.08, 1, 0.05), palm: V(0.1, 0, 1), curl: 0.06 };

const _x = V(), _y = V(), _z = V(), _m = new THREE.Matrix4();
const basis = (q, y, z) => { _y.copy(y).normalize(); _x.crossVectors(_y, z).normalize(); _z.crossVectors(_x, _y); return q.setFromRotationMatrix(_m.makeBasis(_x, _y, _z)); };

export class Seller {
  constructor({ x, z, yaw = 0 }, photo) {
    this.root = new THREE.Group(); this.root.position.set(x, 0, z); this.root.rotation.y = yaw;
    this.body = new THREE.Group(); this.root.add(this.body);
    this.pos = new THREE.Vector2(x, z);
    this.home = yaw; this.yaw = yaw; this.look = { yaw: 0, pitch: 0 };
    this.t = 0; this.waveT = -1; this.lastWave = -1e9; this.near = true; this.blinkIn = 2; this.talkT = 0;
    this.#build(photo);
    this.#pose(0, 0);
  }

  #add(parent, geo, mat, shadow = true) { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.receiveShadow = false; parent.add(m); return m; }
  #skin(geo, mat, bones, binds) {
    const m = new THREE.SkinnedMesh(geo, mat); m.castShadow = true; m.frustumCulled = false;
    this.body.add(m); m.bind(new THREE.Skeleton(bones, binds.map(([a, b, c]) => new THREE.Matrix4().makeTranslation(-a, -b, -c))), new THREE.Matrix4());
    return m;
  }

  #build(img) {
    const { body } = this;
    this.faces = { open: frameTex(img, 'open'), blink: frameTex(img, 'blink'), talk: frameTex(img, 'talk') };
    const mat = (o = {}) => new THREE.MeshLambertMaterial({ map: this.faces.open, vertexColors: true, color: new THREE.Color(1.75, 1.72, 1.7), ...o });
    const skinMat = mat({ color: new THREE.Color(2.75, 3.05, 3.9) }), photo = mat(), hairMat = mat({ side: THREE.DoubleSide });
    this.faceMat = mat({ color: new THREE.Color(3.2, 3.02, 2.9) });
    this.chest = new THREE.Group(); body.add(this.chest);

    // torso: the photo across the front, plain cloth from it around the back
    const cols = [-1, -0.86, -0.62, -0.36, -0.12, 0.12, 0.36, 0.62, 0.86, 1];
    const trunk = torsoRows.map((y) => {
      const l = torso(y, 1) + pinch(y), r = torso(y, 2) - pinch(y), a = torso(y, 3), b = torso(y, 4), m = (l + r) / 2, h = (r - l) / 2, row = [];
      for (const u of cols) { const px = m + u * h; row.push(P(px, slope(y, u), torsoZ(px, y), clamp(px, a, b), y)); }
      return row;
    });
    const rear = torsoRows.map((y) => {
      const l = torso(y, 1) + pinch(y), r = torso(y, 2) - pinch(y), m = (l + r) / 2, h = (r - l) / 2;
      return [1, 0.8, 0.55, 0.3, 0, -0.3, -0.55, -0.8, -1].map((u) => P(m + u * h, slope(y, u), -backZ(y, u), 700 + u * 80, clamp(y, 1200, 1560)));
    });
    this.#add(this.chest, bake(join([sheet(trunk), sheet(rear)])), photo);
    const ring = (n, fn) => Array.from({ length: n }, (_, i) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return fn(Math.sin(a), Math.cos(a)); });
    const neck = [[862, 56, 0.034, 0], [905, 60, 0.038, 0], [950, 72, 0.048, -0.002], [1000, 84, 0.052, -0.006]].map(([y, w, d, z]) => ring(10, (s, c) => P(648 + s * w, y, z + c * d, clamp(648 + s * w, 614, 716), clamp(y, 910, 985))));
    this.#add(this.chest, bake(sheet(neck, true)), photo, false);

    // trousers and shoes are out of the photo: plain dark cloth, white soles
    const plain = (hex) => new THREE.MeshLambertMaterial({ color: hex, vertexColors: true });
    const tube = (rows, n = 8) => sheet(rows.map(([x, y, z, w, d]) => ring(n, (s, c) => [x + s * w, y, z + c * d, 0, 0])), true);
    // a low trainer, heel to toe: the upper sits on a flat sole and closes at both ends
    const SHOE = [[-0.05, 0.004, 0.006, 0.03], [-0.047, 0.026, 0.032, 0.04], [-0.034, 0.037, 0.046, 0.046], [-0.005, 0.041, 0.052, 0.046], [0.03, 0.044, 0.038, 0.038],
      [0.07, 0.046, 0.028, 0.03], [0.105, 0.045, 0.023, 0.026], [0.135, 0.041, 0.019, 0.024], [0.155, 0.032, 0.015, 0.022], [0.166, 0.018, 0.01, 0.02], [0.17, 0.004, 0.004, 0.019]];
    const shoe = (x) => sheet(SHOE.map(([z, w, h, yc]) => ring(12, (sn, cs) => [x + sn * w, Math.max(0.013, yc + cs * h), z + 0.005, 0, 0])), true);
    const sole = (x) => sheet(SHOE.map(([z, w]) => ring(8, (sn, cs) => [x + sn * (w ? w + 0.004 : 0), 0.0065 + Math.sign(cs) * Math.min(1, Math.abs(cs) * 3) * 0.0065, z + 0.005, 0, 0])), true);
    // waist, then hips wider than the waist, the seat a little behind
    const cloth = [tube([[-0.016, 1.03, 0, 0.122, 0.092], [-0.015, 0.97, -0.006, 0.14, 0.1], [-0.012, 0.91, -0.012, 0.156, 0.108], [-0.008, 0.85, -0.012, 0.15, 0.104], [0, 0.79, -0.008, 0.124, 0.088]], 14)], feet = [], soles = [];
    for (const s of [-1, 1]) {
      // thigh, knee, calf (fuller behind), slim ankle
      cloth.push(tube([[s * 0.07, 0.88, -0.01, 0.07, 0.088], [s * 0.074, 0.74, -0.002, 0.066, 0.08], [s * 0.078, 0.6, 0.004, 0.056, 0.066], [s * 0.08, 0.5, 0.006, 0.05, 0.056], [s * 0.081, 0.42, -0.004, 0.052, 0.064],
        [s * 0.082, 0.32, -0.01, 0.054, 0.066], [s * 0.083, 0.2, -0.008, 0.046, 0.054], [s * 0.084, 0.11, -0.006, 0.04, 0.046], [s * 0.085, 0.075, -0.004, 0.042, 0.05]], 12));
      feet.push(shoe(s * 0.086)); soles.push(sole(s * 0.086));
    }
    this.#add(body, bake(join(cloth), { side: 0.7, back: 0.5 }), plain('#33333b')); this.#add(body, bake(join(feet)), plain('#e4e1db')); this.#add(body, bake(join(soles), { side: 0.85, back: 0.75 }), plain('#8f8b85'));

    // face
    this.head = new THREE.Group(); this.head.position.set(...PIVOT); body.add(this.head);
    const across = [-1, -0.92, -0.8, -0.66, -0.52, -0.4, -0.28, -0.18, -0.1, -0.04, 0, 0.04, 0.1, 0.18, 0.28, 0.4, 0.52, 0.66, 0.8, 0.92, 1];
    const front = [560, 590, 620, 648, 668, 684, 696, 706, 716, 726, 736, 746, 756, 766, 774, 781, 787, 794, 800, 808, 816, 823, 829, 835, 840, 845, 851, 858, 866, 874, 882, 890, 897, 903, 906].map((y) => across.map((u) => { const m = face(y, 3), px = u < 0 ? m + u * (m - face(y, 1)) : m + u * (face(y, 2) - m); return P(px, y, faceZ(px, y)); }));
    front.push(across.map((u) => P(632 + u * 78, 884, 0.008, 655 + u * 40, 925))); // under the chin
    const faceGeo = sheet(front); faceGeo.translate(-PIVOT[0], -PIVOT[1], -PIVOT[2]);
    this.#add(this.head, bake(faceGeo, { side: 0.86 }), this.faceMat);

    // hair: a shell around the head, the lock in front, a sweep over the other shoulder, a fall down the back
    const shell = hairRows.map((y) => {
      const lap = 7 * smooth(y, 600, 690), ol = hair(y, 1), il = hair(y, 2) + lap, ir = hair(y, 3) - lap, or = hair(y, 4), back = hair(y, 5), m = (ol + or) / 2, h = (or - ol) / 2, top = smooth(y, 494, 600);
      const dome = (px) => (0.03 + 0.07 * Math.sqrt(clamp((y - 490) / 110, 0, 1))) * Math.sqrt(Math.max(0, 1 - Math.abs((px - m) / h) ** 2.2)) - 0.006;
      const z = (px, lift) => lerp(dome(px), Math.max(faceZ(px, Math.max(y, 560)), -0.004) + lift, top);
      const row = [];
      for (const k of [1, 0.75, 0.5, 0.25, 0]) { const px = lerp(il, ol, k); row.unshift(P(px, y, k === 1 ? -0.012 : z(px, 0.007 + Math.sin(k * Math.PI) * 0.016), Math.max(px, ol + 5))); }
      row.reverse(); const left = row.slice().reverse(), right = [];
      for (const k of [0, 0.25, 0.5, 0.75, 1]) { const px = lerp(ir, or, k); right.push(P(px, y, k === 1 ? -0.012 : z(px, 0.007 + Math.sin(k * Math.PI) * 0.016), Math.min(px, or - 8))); }
      const behind = (us, a, b) => us.map((u) => P(m + u * h, y, -back * Math.sqrt(1 - u * u) - 0.012, lerp(a, b, 0.5 + Math.abs(u) * 0.35), Math.max(y, 530)));
      return { left, right, backR: behind([1, 0.86, 0.5, 0], ir, or), backL: behind([0, -0.5, -0.86, -1], il, ol) };
    });
    const parts = [sheet(shell.map((r) => r.left)), sheet(shell.map((r) => r.right)), sheet(shell.map((r) => r.backR)), sheet(shell.map((r) => r.backL))];
    parts.push(sheet([ring(8, () => P(630, 489, -0.012, 628, 500)), ring(8, (s, c) => P(626 + s * 36, 494, -0.014 + c * 0.03, 626 + s * 34, 506))], true));
    const chestZ = (px, y) => lerp(table([[790, 0.03], [835, 0.012], [870, 0.03], [905, 0.046], [950, 0.064], [1000, 0.08]])(y), torsoZ(Math.max(px, 400), y), smooth(y, 940, 1060));
    parts.push(sheet(lock.map(([y, l, r, f]) => {
      const row = [0, 0.18, 0.5, 0.82, 1].map((k) => { const px = lerp(l, r, k); return P(px, y, chestZ(px, y) + f * (0.25 + Math.sin(k * Math.PI)), clamp(px, l + 5, r - 3)); });
      row.push(P(lerp(l, r, 0.5), y, chestZ(lerp(l, r, 0.5), y) - 0.012, lerp(l, r, 0.4))); return row;
    }), true));
    parts.push(sheet([[850, 722, 814, -0.004], [900, 723, 828, 0.002], [930, 738, 846, 0.018], [960, 772, 868, 0.036], [985, 815, 886, 0.05], [1010, 862, 898, 0.056]].map(([y, a, b, z]) => [P(a, y, z + 0.006), P(lerp(a, b, 0.5), y, z + 0.018), P(b, y, z - 0.012, b - 5), P(lerp(a, b, 0.5), y, z - 0.04)]), true));
    parts.push(sheet([[890, 400, 826, -0.1], [960, 412, 820, -0.115], [1040, 430, 800, -0.125], [1130, 460, 780, -0.128], [1210, 500, 740, -0.124], [1260, 560, 680, -0.118]].map(([y, a, b, z]) => [0, 0.25, 0.5, 0.75, 1].map((k) => P(lerp(b, a, k), y, z + Math.abs(k - 0.5) * 0.09, lerp(340, 432, k), lerp(1150, 1430, (y - 890) / 370))))));
    const mane = weigh(bake(join(parts), { side: 0.85, back: 0.72 }), (x, y) => { const k = smooth(y, Y(1110), Y(900)); return [[0, 1 - k], [1, k]]; });
    const still = new THREE.Object3D(); body.add(still);
    this.#skin(mane, hairMat, [still, this.head], [[0, 0, 0], PIVOT]);

    // the folded hands, shown while the arms are at rest
    const folded = [];
    for (const side of [1, -1]) folded.push(sheet(FOLDED.map(([x, a, b]) => [0, 0.2, 0.5, 0.8, 1].map((k) => { const c = clamp((x - 430) / 274, 0, 1); return P(x, lerp(a, b, side > 0 ? k : 1 - k), 0.176 + Math.sin(c * Math.PI) * 0.014 + side * Math.sin(k * Math.PI) * 0.02, x, clamp(lerp(a, b, side > 0 ? k : 1 - k), a + 3, b - 3)); }))));
    this.folded = this.#add(body, bake(join(folded.map((g) => { const i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; return g; })), { side: 0.9 }), skinMat, false);

    // arms: sleeves from the photo; single hands appear for the wave
    this.arms = {};
    const bone = () => { const o = new THREE.Object3D(); body.add(o); return o; };
    for (const [key, s] of [['R', -1], ['L', 1]]) {
      const f1 = new THREE.Object3D(), f2 = new THREE.Object3D(), arm = { s, up: bone(), fore: bone(), hand: bone(), f1, f2 };
      f1.position.y = -0.084; f2.position.y = -0.034; arm.hand.add(f1); f1.add(f2); this.arms[key] = arm;
      const r = REST[key]; this.#arm(key, r.at, r.pole, r.dir, r.palm, r.curl);
      // which way is "towards the camera" for each half of the arm in the photo pose
      const facing = (o) => { const v = V(0, 0, 1).applyQuaternion(o.quaternion.clone().invert()); return Math.atan2(v.x, v.z); };
      const a0 = facing(arm.up), a1 = facing(arm.fore);
      const sleeve = sheet(SLEEVE.map(([t, rad, ox, oy, ix, iy]) => ring(12, (sn, cs) => {
        const a = Math.atan2(sn, cs) + lerp(a0, a1, smooth(t, UPPER - 0.06, UPPER + 0.06)), k = lerp(0.12, 0.95, (sn * s + 1) / 2);
        return [Math.sin(a) * rad, -t, Math.cos(a) * rad, U(lerp(ix, ox, k)), W(lerp(iy, oy, k))];
      })), true);
      const bend = (x, y) => { const k = smooth(-y, UPPER - 0.05, UPPER + 0.05); return [[0, 1 - k], [1, k]]; };
      this.#skin(weigh(bake(sleeve, { side: 0.95, back: 0.88 }), bend), photo, [arm.up, arm.fore], [[0, 0, 0], [0, -UPPER, 0]]);

      // an open hand: a flat palm, four square fingers and a thumb, skin from the photo
      const skinUV = (g) => { const p = g.attributes.position, q = g.attributes.uv; for (let i = 0; i < p.count; i++) q.setXY(i, U(478 + p.getX(i) * 420), W(1818 + p.getY(i) * 160)); return g; };
      const finger = (x0, x1, y0, y1, w, z = 0) => tube([[x0, y0, z, w, w * 0.95], [lerp(x0, x1, 0.5), lerp(y0, y1, 0.5), z + 0.001, w * 0.97, w * 0.9], [lerp(x0, x1, 0.9), lerp(y0, y1, 0.9), z + 0.002, w * 0.85, w * 0.78], [x1, y1, z + 0.002, w * 0.35, w * 0.35]], 6);
      const hand = [tube([[0, 0.012, 0, 0.025, 0.019], [0, -0.012, 0, 0.026, 0.0175], [0, -0.045, 0, 0.037, 0.0165], [0, -0.082, 0, 0.039, 0.0135], [0, -0.092, 0, 0.034, 0.008]])];
      for (const [x, l] of [[-0.0285, 0.064], [-0.0095, 0.072], [0.0095, 0.067], [0.0275, 0.052]]) hand.push(finger(x, x * 1.12, -0.078, -0.088 - l, 0.0092));
      hand.push(finger(-0.026, -0.058, -0.028, -0.092, 0.0115, 0.006));
      const nails = [[-0.0312, 0.061], [-0.0105, 0.069], [0.0105, 0.064], [0.0302, 0.049], [-0.0555, -0.001]].map(([x, l]) => { const g = new THREE.PlaneGeometry(0.0105, 0.014); g.rotateY(Math.PI); g.translate(x, -0.0805 - l, l < 0 ? -0.0045 : -0.0075); return g; });
      const flip = (g) => { if (s > 0) { g.scale(-1, 1, 1); const i = g.index.array; for (let k = 0; k < i.length; k += 3) [i[k], i[k + 1]] = [i[k + 1], i[k]]; } return g; };
      const grip = (x, y) => { // the thumb stays with the palm
        if (x * -s < -0.0395 && y > -0.1) return [[0, 1]];
        const a = smooth(-y, 0.074, 0.094), b = smooth(-y, 0.11, 0.126); return [[0, 1 - a], [1, a * (1 - b)], [2, a * b]];
      };
      const bones = [arm.hand, f1, f2], binds = [[0, 0, 0], [0, -0.084, 0], [0, -0.118, 0]];
      arm.open = [this.#skin(weigh(bake(flip(skinUV(join(hand))), { side: 0.8, back: 0.95 }), grip), skinMat, bones, binds), this.#skin(weigh(bake(flip(join(nails)), { back: 1 }), grip), new THREE.MeshLambertMaterial({ color: '#a3132a' }), bones, binds)];
    }
  }

  #arm(key, at, pole, dir, palm, curl) {
    const a = this.arms[key], S = V(...SHOULDER[key]);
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
    const busy = k > 0.04; this.folded.visible = !busy; this.folded.position.y = b;
    for (const key in this.arms) for (const m of this.arms[key].open) m.visible = busy;
  }

  wave(talk = 1.6) { this.waveT = 0; this.talkT = talk; this.lastWave = this.t; }
  get waving() { return this.waveT >= 0; }
  mouth(v = V()) { return v.set(0, 0.29, 0).applyMatrix4(this.head.matrixWorld); } // just above the face, for the speech bubble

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
    const shift = Math.sin(this.t * 0.31) * 0.6 + Math.sin(this.t * 0.17) * 0.4;   // weight from foot to foot
    this.body.rotation.z = -0.025 * k + Math.sin(this.t * 0.6) * 0.006 + shift * 0.007;
    this.body.position.x = shift * 0.006;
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
