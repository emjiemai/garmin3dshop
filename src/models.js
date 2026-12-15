import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { smartBike, fishfinder } from './decor.js';
import { watchFaceTex, fenixFaceTex, minuteRingTex, mapScreenTex, dataScreenTex, handheldScreenTex, monoScreenTex, canvasTex, FONT } from './textures.js';

// Every model is built facing +z with its base resting on y = 0, so the
// store can drop it on any stand and rotate it toward the aisle.

const matCache = new Map();
function std(color, rough = 0.5, metal = 0) {
  const k = `${color}|${rough}|${metal}`;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal }));
  return matCache.get(k);
}
const metal = (c) => std(c, 0.32, 0.75);
const plastic = (c) => std(c, 0.55, 0.05);
const rubber = (c) => std(c, 0.85, 0);
const STAND = () => std('#f3f4f6', 0.35, 0);

function screenMat(tex, glow = 1) {
  return new THREE.MeshStandardMaterial({ color: '#050505', emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: glow, roughness: 0.06, metalness: 0.1 });
}

// Products on the shelves are seen from half a metre away or more, so they are
// built with far fewer sides on curves and rounded edges than the close-up
// 3D viewer (hires) uses. Set by buildProduct.
let lo = true;
const seg = (n, min = 6) => (lo ? Math.max(min, Math.round(n * 0.45)) : n);

const box = (w, h, d, r, mat, n = 3) => {
  const rr = Math.min(r, w / 2, h / 2, d / 2) * 0.999;
  if (lo && rr <= 0.0012) return new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  return new THREE.Mesh(new RoundedBoxGeometry(w, h, d, lo ? 1 : n, rr), mat);
};

function cyl(rt, rb, h, mat, n = 32) {
  if (lo) n = Math.max(8, Math.min(n, Math.round(Math.max(rt, rb) * 700)));
  return new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, n), mat);
}

// A wrist band as a thick arc around the x axis, gap at the back (-z).
function bandArc(radius, thick, width, mat, gap = 0.42) {
  const s = new THREE.Shape();
  s.absarc(0, 0, radius + thick, gap, Math.PI * 2 - gap, false);
  s.absarc(0, 0, radius, Math.PI * 2 - gap, gap, true);
  const geo = new THREE.ExtrudeGeometry(s, { depth: width, bevelEnabled: false, curveSegments: seg(40, 12) });
  geo.rotateY(Math.PI / 2);
  geo.translate(-width / 2, 0, 0);
  return new THREE.Mesh(geo, mat);
}

// Display cuff + base plate the watch hangs on.
function cuff(radius, width) {
  const g = new THREE.Group();
  const c = cyl(radius * 0.5, radius * 0.5, width * 0.8, STAND(), 24);
  c.rotation.z = Math.PI / 2;
  g.add(c);
  const neck = box(0.016, radius + 0.01, 0.02, 0.004, STAND());
  neck.position.y = -(radius + 0.01) / 2;
  g.add(neck);
  return g;
}

// White puck stand with a security clip, as on the shop counters.
function puck(r = 0.0235, h = 0.026) {
  const g = new THREE.Group();
  const base = cyl(r, r * 1.04, h, STAND(), 36); base.position.y = h / 2; g.add(base);
  const seam = cyl(r * 1.045, r * 1.045, 0.0008, std('#b9bcc0', 0.6), 36); seam.position.y = h * 0.62; g.add(seam);
  const clip = box(0.04, 0.005, 0.007, 0.002, STAND()); clip.position.set(0, 0.083, 0.012); g.add(clip);
  return g;
}

function buildWatch(p, seed) {
  const L = p.look;
  if (L.model === 'fenix8') return buildFenix8(p, seed);
  const r = L.size / 2000;
  const caseT = 0.0135;
  const Rb = 0.027, bt = 0.0032, bw = r * 0.95;
  const wrist = new THREE.Group();

  wrist.add(bandArc(Rb, bt, bw, rubber(L.strap)));
  const head = new THREE.Group();
  head.position.z = Rb + bt + caseT / 2 - 0.001;
  wrist.add(head);

  const tex = watchFaceTex(L, seed, faceRes);
  const glow = L.face === 'mip' ? 0.55 : L.face === 'classic' ? 0.8 : 1.0;

  if (L.shape === 'rugged') {
    const c = box(r * 2.1, r * 2.1, caseT * 1.25, r * 0.42, plastic(L.case), 4);
    head.add(c);
    const scr = new THREE.Mesh(new THREE.CircleGeometry(r * 0.74, seg(48, 20)), screenMat(tex, glow));
    scr.position.set(-r * 0.08, -r * 0.08, caseT * 0.64);
    head.add(scr);
    const sub = new THREE.Mesh(new THREE.CircleGeometry(r * 0.27, seg(32, 12)), screenMat(watchFaceTex({ ...L, face: 'mip' }, seed + 3, faceRes / 2), 0.7));
    sub.position.set(r * 0.62, r * 0.62, caseT * 0.645);
    head.add(sub);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.27, 0.0012, seg(8, 4), seg(32, 12)), metal('#888c92'));
    ring.position.copy(sub.position);
    head.add(ring);
  } else if (L.shape === 'square') {
    const w = r * 1.75, h = r * 2.05;
    head.add(box(w, h, caseT, r * 0.32, metal(L.case), 4));
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.86), screenMat(tex, glow));
    scr.position.z = caseT / 2 + 0.0002;
    head.add(scr);
  } else {
    const c = cyl(r, r * 0.95, caseT, metal(L.case), 48);
    c.rotation.x = Math.PI / 2;
    head.add(c);
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(r * 0.94, L.rugged ? 0.0028 : 0.0018, seg(12, 4), seg(56, 20)), metal(L.bezel));
    bezel.position.z = caseT / 2;
    head.add(bezel);
    const scr = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, seg(56, 20)), screenMat(tex, glow));
    scr.position.z = caseT / 2 + 0.0004;
    head.add(scr);
    if (L.rugged) {
      for (let i = 0; i < 4; i++) {
        const a = Math.PI / 4 + (i * Math.PI) / 2;
        const sc = cyl(0.0012, 0.0012, 0.001, metal('#d7dade'), 10);
        sc.rotation.x = Math.PI / 2;
        sc.position.set(Math.cos(a) * r * 0.94, Math.sin(a) * r * 0.94, caseT / 2 + 0.0022);
        head.add(sc);
      }
    }
  }
  // side buttons
  const btnAngles = L.shape === 'square' ? [0.35, -0.35] : [0.52, 0, -0.52, Math.PI - 0.52, Math.PI + 0.52];
  for (const a of btnAngles) {
    const b = cyl(0.0019, 0.0019, 0.004, metal('#9a9ea4'), 12);
    const rr = (L.shape === 'square' ? r * 0.88 : L.shape === 'rugged' ? r * 1.05 : r) + 0.0016;
    b.position.set(Math.cos(a) * rr, Math.sin(a) * rr * (L.shape === 'square' ? 1.15 : 1), 0);
    b.rotation.z = a - Math.PI / 2;
    head.add(b);
  }

  const S = 1.5;
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(wrist);
  tilt.add(cuff(Rb, bw));
  wrist.rotation.x = -0.42; // face tilts up toward the shopper
  tilt.position.y = Rb + 0.026;
  g.add(tilt);
  g.add(puck());
  g.scale.setScalar(S);
  return g;
}

// ── fēnix 8, built from photos of the shop's display unit ─────────────────
// Seen from above: a thick raised titanium bezel with the screen set down
// inside it, short angled shoulders at the four corners carrying exposed
// screws, the strap leaving from under a straight edge at 12 and 6. From the
// side: silver top plate, a dark recessed band with the buttons (3 left,
// 2 right), silver corner guards, and a narrower dark back. On display the
// strap is wrapped round a white hexagonal card that sits on the counter puck.
const F8 = { sA: Math.asin(0.6), corner: [[0.8, 0.84], [0.7, 0.98], [0.5, 1.05]] };
function fenixOutline(r, k = 1) {
  const s = new THREE.Shape(), P = (x, y) => [x * r * k, y * r * k], a = F8.sA;
  s.moveTo(...P(0.8, -0.6));
  s.absarc(0, 0, r * k, -a, a, false);
  for (const [x, y] of F8.corner) s.lineTo(...P(x, y));
  for (const [x, y] of [...F8.corner].reverse()) s.lineTo(...P(-x, y));
  s.absarc(0, 0, r * k, Math.PI - a, Math.PI + a, false);
  for (const [x, y] of F8.corner) s.lineTo(...P(-x, -y));
  for (const [x, y] of [...F8.corner].reverse()) s.lineTo(...P(x, -y));
  return s;
}
// one corner guard: the part of the outline outside the round case
function fenixGuard(r, sx, sy) {
  const s = new THREE.Shape(), P = (x, y) => [x * r * sx, y * r * sy], yc = Math.sqrt(1 - 0.45 * 0.45);
  const pts = [[0.8, 0.6], ...F8.corner, [0.45, 1.05], [0.45, yc]];
  if (sx * sy < 0) pts.reverse(); // keep the winding the same after mirroring
  s.moveTo(...P(...pts[0]));
  for (const p of pts.slice(1)) s.lineTo(...P(...p));
  return s;
}
const slabOf = (shape, z0, z1, mat, bevel = 0) => {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: z1 - z0 - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: lo ? 1 : 2, curveSegments: seg(48, 18) });
  geo.translate(0, 0, z0 + bevel);
  return new THREE.Mesh(geo, mat);
};
const disc = (rad, z0, z1, mat, n = 48) => { const c = cyl(rad, rad, z1 - z0, mat, n); c.rotation.x = Math.PI / 2; c.position.z = (z0 + z1) / 2; return c; };
// convex polygon grown outward by d (points counter-clockwise)
function grow(pts, d) {
  const n = pts.length, lines = pts.map((p, i) => {
    const q = pts[(i + 1) % n], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    return [p[0] + (dy / l) * d, p[1] - (dx / l) * d, dx, dy];
  });
  return lines.map((L1, i) => {
    const L0 = lines[(i + n - 1) % n], den = L0[2] * L1[3] - L0[3] * L1[2];
    const t = ((L1[0] - L0[0]) * L1[3] - (L1[1] - L0[1]) * L1[2]) / den;
    return [L0[0] + L0[2] * t, L0[1] + L0[3] * t];
  });
}

function buildFenix8(p, seed) {
  const L = p.look, r = L.size / 2000;
  const ti = std(L.bezel, 0.42, 0.85), tiBright = std('#c9cdd1', 0.2, 0.95), dark = std(L.case, 0.45, 0.3), black = std('#101113', 0.55, 0.15);
  const head = new THREE.Group();
  // case, from the wrist up
  head.add(disc(r * 0.8, 0, 0.0022, black));                                    // back
  head.add(slabOf(fenixOutline(r, 0.86), 0.0016, 0.0054, dark, 0.0011));         // lower case, tapered
  head.add(disc(r * 0.955, 0.005, 0.0097, dark, 56));                            // recessed button band
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) head.add(slabOf(fenixGuard(r, sx, sy), 0.0042, 0.0099, ti, 0.0005));
  head.add(slabOf(fenixOutline(r), 0.0095, 0.0119, ti, 0.0005));                 // top plate
  // raised bezel: flat brushed top, polished chamfers, steep inner wall
  const z0 = 0.0118;
  const prof = [[0.86, 0], [0.86, 0.0013], [0.878, 0.0022], [0.905, 0.0027], [0.965, 0.0027], [0.993, 0.0019], [1.0, 0.0008], [1.0, 0]].map(([x, y]) => new THREE.Vector2(x * r, y));
  const lathe = new THREE.LatheGeometry(prof, seg(80, 32)); lathe.rotateX(Math.PI / 2); lathe.translate(0, 0, z0);
  head.add(new THREE.Mesh(lathe, ti));
  for (const rad of [0.905, 0.965]) { const e = new THREE.Mesh(new THREE.TorusGeometry(r * rad, 0.00022, 3, seg(80, 32)), tiBright); e.position.z = z0 + 0.0027; head.add(e); }
  // screws on the corner shoulders
  for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) {
    const x = sx * r * 0.66, y = sy * r * 0.87;
    const head1 = disc(0.0013, 0.0119, 0.0124, tiBright, 12); head1.position.x = x; head1.position.y = y; head.add(head1);
    const slot = box(0.0018, 0.0004, 0.0002, 0, black); slot.position.set(x, y, 0.0125); slot.rotation.z = 0.7 * sx * sy; head.add(slot);
  }
  // set-down screen and printed minute ring, lens on top (close up only)
  const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.79, r * 0.862, seg(80, 32), 1), new THREE.MeshStandardMaterial({ map: minuteRingTex(faceRes, 0.79 / 0.862), roughness: 0.45 }));
  ring.position.z = z0 + 0.0012; head.add(ring);
  const sm = new THREE.MeshBasicMaterial({ map: fenixFaceTex(faceRes) });   // AMOLED: lit from within, so room light does not grey it
  const scr = new THREE.Mesh(new THREE.CircleGeometry(r * 0.79, seg(80, 32)), sm);
  scr.position.z = z0 + 0.0011; head.add(scr);
  if (!lo) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(r * 0.862, 80), new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.05, transparent: true, opacity: 0.06, envMapIntensity: 0.15, depthWrite: false }));
    lens.position.z = z0 + 0.0016; head.add(lens);
  }
  // buttons in the dark band: three on the left, two on the right
  const zb = 0.0074;
  for (const deg of [150, 180, 210, 30, -30]) {
    const a = THREE.MathUtils.degToRad(deg);
    const b = new THREE.Group(); b.position.z = zb; b.rotation.z = a - Math.PI / 2; head.add(b);  // local +y points out
    const well = cyl(0.0035, 0.0035, 0.0009, black, 16); well.position.y = r * 0.955; b.add(well);
    const stem = cyl(0.0017, 0.0017, r * 0.09, black, 12); stem.position.y = r * 1.0; b.add(stem);
    const cap = cyl(0.003, 0.003, 0.0024, ti, 24); cap.position.y = r * 1.045 + 0.0012; b.add(cap);
    const grip = new THREE.Mesh(new THREE.TorusGeometry(0.003, 0.0003, 4, seg(24, 12)), tiBright); grip.rotation.x = Math.PI / 2; grip.position.y = r * 1.045 + 0.0004; b.add(grip);
    const face = cyl(0.0025, 0.0025, 0.0002, tiBright, 24); face.position.y = r * 1.045 + 0.0025; b.add(face);
  }
  // LED torch at 12 o'clock
  const torch = box(r * 0.3, 0.0018, 0.0032, 0.0006, black); torch.position.set(0, r * 0.95, zb); head.add(torch);
  const lamp = box(r * 0.22, 0.0004, 0.0018, 0.0003, std('#d9e0e6', 0.12, 0.3)); lamp.position.set(0, r * 0.95 + 0.001, zb); head.add(lamp);

  // strap round the display card (cross-section in y/z, width along x)
  const sw = r * 0.92, bt = 0.0034, a = r * 1.06, hw = r * 1.34, hh = r * 0.6;
  const hex = [[a, hh], [-a, hh], [-hw, 0], [-a, -hh], [a, -hh], [hw, 0]];   // counter-clockwise in (y, z)
  const toShape = (pts) => pts.map(([y, z]) => new THREE.Vector2(-z, y));   // shape x = -z, shape y = y
  const along = (shape, width, mat) => {
    const geo = new THREE.ExtrudeGeometry(shape, { depth: width, bevelEnabled: false });
    geo.rotateY(Math.PI / 2); geo.translate(-width / 2, 0, 0);               // shape (x, y) -> world (z, y)
    return new THREE.Mesh(geo, mat);
  };
  const rub = rubber(L.strap), wrist = new THREE.Group();
  const loop = new THREE.Shape(toShape(grow(hex, bt))); loop.holes.push(new THREE.Path(toShape(hex).reverse()));
  wrist.add(along(loop, sw, rub));
  wrist.add(along(new THREE.Shape(toShape(hex)), sw * 1.3, std('#eceef0', 0.85)));
  for (const y of [-r * 0.3, r * 0.08]) { const kp = box(sw * 1.1, 0.0036, 0.0048, 0.0014, rub); kp.position.set(0, y, -hh - bt * 0.5); wrist.add(kp); }
  // strap roots running up under the top plate at 12 and 6
  for (const sy of [1, -1]) { const root = box(sw, r * 0.14, 0.0062, 0.001, rub); root.position.set(0, sy * r * 0.99, hh + bt + 0.0031); wrist.add(root); }
  head.position.z = hh + bt;
  wrist.add(head);

  // on the counter puck, face tilted up toward the shopper
  const S = 1.5, g = new THREE.Group(), tilt = new THREE.Group();
  wrist.rotation.x = -0.42;
  tilt.add(wrist);
  const neck = box(0.016, 0.03, 0.02, 0.004, STAND()); neck.position.y = -hh - 0.012; tilt.add(neck);
  tilt.position.y = hh + bt + 0.026;
  g.add(tilt); g.add(puck());
  g.scale.setScalar(S);
  return g;
}

function tiltedStand(w, d, angle) {
  const g = new THREE.Group();
  const back = box(w, 0.006, d, 0.002, STAND());
  back.position.y = 0.003;
  g.add(back);
  const brace = box(w * 0.5, d * 0.7, 0.006, 0.002, STAND());
  brace.position.set(0, d * 0.32, -d * 0.18);
  brace.rotation.x = -angle;
  g.add(brace);
  return g;
}

function buildBike(p, seed) {
  const L = p.look;
  const dev = new THREE.Group();
  dev.add(box(L.w, L.h, 0.02, 0.007, plastic(L.body), 4));
  const tex = L.screen === 'map' ? mapScreenTex(seed) : dataScreenTex(L.accent);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(L.w * 0.84, L.h * 0.74), screenMat(tex, 0.95));
  scr.position.set(0, L.h * 0.06, 0.0101);
  dev.add(scr);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(L.w * 0.4, L.w * 0.07), new THREE.MeshBasicMaterial({ map: textTex('GARMIN'), transparent: true }));
  logo.position.set(0, -L.h * 0.4, 0.0102);
  dev.add(logo);
  for (const sx of [-1, 1]) {
    const b = box(0.004, 0.012, 0.008, 0.0015, rubber('#3a3d42'));
    b.position.set(sx * (L.w / 2 + 0.001), -L.h * 0.3, 0);
    dev.add(b);
  }
  return onStand(dev, L.h, 0.3, 1.4);
}

function onStand(dev, h, angle, S) {
  const g = new THREE.Group();
  dev.rotation.x = -angle;
  dev.position.set(0, Math.cos(angle) * h / 2 + 0.008, 0.0);
  g.add(tiltedStand(0.07, h * 0.9, angle));
  g.add(dev);
  g.scale.setScalar(S);
  return g;
}

function onPuck(dev, h, angle, S) {
  const g = new THREE.Group();
  const base = cyl(0.03, 0.031, 0.035, STAND(), 36); base.position.y = 0.0175; g.add(base);
  const neck = box(0.03, 0.05, 0.02, 0.005, STAND()); neck.position.set(0, 0.05, -0.016); neck.rotation.x = -angle; g.add(neck);
  dev.rotation.x = -angle;
  dev.position.set(0, 0.03 + (Math.cos(angle) * h) / 2, -0.004);
  g.add(dev);
  g.scale.setScalar(S);
  return g;
}

// Launch monitor on its tripod.
function buildLaunch() {
  const g = new THREE.Group(), blk = plastic('#1a1c1f');
  const b = box(0.088, 0.07, 0.03, 0.008, blk, 4); b.position.y = 0.125; g.add(b);
  const front = box(0.08, 0.062, 0.002, 0.001, std('#24272b', 0.25)); front.position.set(0, 0.125, 0.0155); g.add(front);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.036, 0.0068), new THREE.MeshBasicMaterial({ map: textTex('GARMIN'), transparent: true })); logo.position.set(0, 0.103, 0.017); g.add(logo);
  for (const [x, z] of [[-0.05, 0.03], [0.05, 0.03], [0, -0.05]]) {
    const d = new THREE.Vector3(x, -0.085, z), leg = cyl(0.0065, 0.005, d.length(), blk, 12);
    leg.position.set(x / 2, 0.046, z / 2); leg.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d.normalize()); g.add(leg);
  }
  const hub = cyl(0.011, 0.011, 0.02, blk, 16); hub.position.y = 0.084; g.add(hub);
  g.scale.setScalar(1.15);
  return g;
}

// Rugged vehicle navigator.
function buildTablet() {
  const dev = new THREE.Group(), w = 0.17, h = 0.105;
  dev.add(box(w, h, 0.024, 0.01, rubber('#1b1d20'), 4));
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.86, h * 0.8), screenMat(canvasTex(512, 300, (g, W, H) => {
    g.fillStyle = '#31512e'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 30; i++) { g.fillStyle = i % 2 ? '#3d6337' : '#274425'; g.beginPath(); g.ellipse((i * 97) % W, (i * 61) % H, 60, 30, i, 0, 7); g.fill(); }
    g.strokeStyle = '#c44ad0'; g.lineWidth = 11; g.lineJoin = 'round'; g.beginPath(); g.moveTo(60, H); g.lineTo(150, 190); g.lineTo(260, 210); g.lineTo(330, 110); g.lineTo(W, 60); g.stroke();
    g.fillStyle = '#1f62c4'; g.fillRect(0, 0, W, 46); g.fillStyle = '#fff'; g.font = `600 32px ${FONT}`; g.fillText('0.4 km', 16, 34); g.fillRect(40, H - 48, 130, 32); g.fillStyle = '#111'; g.fillText('32 km/h', 50, H - 22);
  }), 0.95));
  scr.position.z = 0.0125; dev.add(scr);
  return onStand(dev, h, 0.28, 1.15);
}

function buildHandheld(p) {
  const L = p.look;
  const gps = L.variant === 'gpsmap';
  const w = gps ? 0.065 : 0.054, h = gps ? 0.165 : 0.103, d = gps ? 0.035 : 0.033;
  const dev = new THREE.Group();
  dev.add(box(w, h, d, 0.011, rubber(L.body), 4));
  for (const sx of [-1, 1]) {
    const tr = box(0.006, h * 0.8, d * 0.8, 0.003, rubber(L.trim));
    tr.position.x = sx * (w / 2);
    dev.add(tr);
  }
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, gps ? h * 0.42 : h * 0.5), screenMat(handheldScreenTex(), 0.9));
  scr.position.set(0, h * (gps ? 0.2 : 0.17), d / 2 + 0.0004);
  dev.add(scr);
  if (gps) {
    const keyMat = rubber('#4a4e55');
    for (let i = 0; i < 6; i++) {
      const k = box(0.014, 0.008, 0.004, 0.002, keyMat);
      k.position.set(((i % 3) - 1) * 0.019, -0.03 - Math.floor(i / 3) * 0.014, d / 2);
      dev.add(k);
    }
    const pad = cyl(0.011, 0.011, 0.004, keyMat, 24);
    pad.rotation.x = Math.PI / 2;
    pad.position.set(0, -0.064, d / 2);
    dev.add(pad);
    const ant = cyl(0.0085, 0.0085, 0.045, rubber('#26282c'), 20);
    ant.position.set(w * 0.28, h / 2 + 0.02, -0.002);
    dev.add(ant);
    const cap = new THREE.Mesh(new THREE.SphereGeometry(0.0085, seg(16, 8), seg(10, 6)), rubber('#26282c'));
    cap.position.set(w * 0.28, h / 2 + 0.043, -0.002);
    dev.add(cap);
  } else {
    const k = box(0.03, 0.01, 0.004, 0.003, rubber(L.trim));
    k.position.set(0, -h * 0.3, d / 2);
    dev.add(k);
  }
  return onPuck(dev, h, 0.24, 1.12);
}

function buildMessenger(p) {
  const L = p.look;
  const dev = new THREE.Group();
  dev.add(box(L.w, L.h, 0.026, 0.013, rubber(L.body), 4));
  const face = box(L.w * 0.82, L.h * 0.62, 0.004, 0.006, plastic('#1b1d20'));
  face.position.set(0, -L.h * 0.08, 0.013);
  dev.add(face);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(L.w * 0.6, L.w * 0.42), screenMat(monoScreenTex(p.id === 'messengerplus'), 0.8));
  scr.position.set(0, 0, 0.0155);
  dev.add(scr);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.008, 0.0028, seg(10, 4), seg(24, 8)), plastic('#1b1d20'));
  loop.position.set(-L.w * 0.25, L.h / 2 + 0.004, 0);
  dev.add(loop);
  if (p.id === 'inreachmini2') {
    const ant = box(0.014, 0.018, 0.018, 0.006, plastic(L.body));
    ant.position.set(L.w * 0.22, L.h / 2 + 0.005, 0);
    dev.add(ant);
  }
  return onPuck(dev, L.h, 0.24, 1.3);
}

function buildRadar(p) {
  const dev = new THREE.Group();
  dev.add(box(0.04, 0.1, 0.032, 0.014, plastic(p.look.body), 4));
  const lens = box(0.03, 0.05, 0.004, 0.006, new THREE.MeshStandardMaterial({ color: '#4a0000', emissive: '#ff1e1e', emissiveIntensity: 1.6, roughness: 0.2 }));
  lens.position.set(0, 0.012, 0.016);
  dev.add(lens);
  const radar = box(0.03, 0.022, 0.003, 0.005, plastic('#0d0d0f'));
  radar.position.set(0, -0.03, 0.016);
  dev.add(radar);
  return onStand(dev, 0.1, 0.12, 1.3);
}

function buildHrm() {
  const g = new THREE.Group();
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.006, seg(8, 4), seg(64, 24)), rubber('#1d1f22'));
  strap.rotation.x = Math.PI / 2;
  strap.scale.set(1, 0.62, 0.35);
  strap.position.y = 0.004;
  g.add(strap);
  const pod = box(0.065, 0.016, 0.036, 0.008, plastic('#26282c'), 4);
  pod.position.set(0, 0.01, 0.062);
  g.add(pod);
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.007), new THREE.MeshBasicMaterial({ map: textTex('GARMIN'), transparent: true }));
  logo.rotation.x = -Math.PI / 2;
  logo.position.set(0, 0.0185, 0.062);
  g.add(logo);
  g.scale.setScalar(1.3);
  return g;
}

function buildScale() {
  const g = new THREE.Group();
  const top = box(0.3, 0.024, 0.3, 0.012, new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.08, metalness: 0.1 }), 4);
  top.position.y = 0.014;
  g.add(top);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.05), screenMat(canvasTex(256, 128, (c, w, h) => {
    c.fillStyle = '#000'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#fff'; c.font = `600 70px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText('72.4 kg', w / 2, h / 2);
  }), 1));
  scr.rotation.x = -Math.PI / 2;
  scr.position.set(0, 0.0265, -0.07);
  g.add(scr);
  return g;
}

function buildBand(p) {
  const Rb = 0.027, bw = 0.022;
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  const band = bandArc(Rb, 0.0032, bw, rubber(p.look.strap), 0.18);
  band.rotation.x = -0.4;
  tilt.add(band);
  const buckle = box(bw * 1.15, 0.004, 0.012, 0.0015, metal('#c4c8cd'));
  buckle.position.set(0, Math.sin(-0.4) * 0 + Rb * 0.38, Rb * 0.93);
  buckle.rotation.x = -0.4 - 1.2;
  tilt.add(buckle);
  tilt.add(cuff(Rb, bw));
  tilt.position.y = Rb + 0.026;
  g.add(tilt);
  g.add(puck());
  g.scale.setScalar(1.6);
  return g;
}

const textCache = new Map();
function textTex(s) {
  if (!textCache.has(s)) {
    textCache.set(s, canvasTex(256, 48, (c, w, h) => {
      c.fillStyle = '#e8eaed'; c.font = `700 40px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText(s, w / 2, h / 2 + 2);
    }));
  }
  return textCache.get(s);
}

const BUILDERS = { watch: buildWatch, bike: buildBike, handheld: buildHandheld, messenger: buildMessenger, radar: buildRadar, hrm: buildHrm, scale: buildScale, band: buildBand, launch: buildLaunch, tablet: buildTablet, fish: () => fishfinder(), trainer: () => smartBike() };

let faceRes = 256;
export function buildProduct(p, seed = 0, { hires = false } = {}) {
  faceRes = hires ? 512 : 256;
  lo = !hires;
  const g = mergeByMaterial(BUILDERS[p.look.kind](p, seed));
  g.traverse((o) => {
    if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.pid = p.id; }
  });
  g.userData.pid = p.id;
  return g;
}

// Collapse a model to one mesh per material. `skip` keeps chosen branches live.
// A plain-coloured surface (no pictures, not see-through) differs from its
// neighbours only by colour. Its colour is written into the geometry, so every
// surface with the same finish shares one material and is drawn in one go.
const PLAIN_MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'alphaMap', 'aoMap', 'lightMap', 'bumpMap', 'displacementMap'];
const finishes = new Map();
function plainFinish(m) {
  if (!m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.vertexColors || m.transparent || m.opacity < 1 || m.wireframe || m.alphaTest > 0) return null;
  if (PLAIN_MAPS.some((k) => m[k]) || m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) return null;
  // finishes this close look the same, so they share a material (glossy ones stay exact)
  const q = (v) => (v < 0.2 ? v.toFixed(2) : (Math.round(v * 10) / 10).toFixed(1));
  const key = [q(m.roughness), q(m.metalness), m.emissive.getHexString(), m.emissiveIntensity, m.envMapIntensity, m.side, m.flatShading, m.polygonOffset, m.polygonOffsetFactor, m.depthWrite, m.toneMapped].join('|');
  if (!finishes.has(key)) {
    const f = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: +q(m.roughness), metalness: +q(m.metalness), emissive: m.emissive, emissiveIntensity: m.emissiveIntensity,
      envMapIntensity: m.envMapIntensity, side: m.side, flatShading: m.flatShading, polygonOffset: m.polygonOffset, polygonOffsetFactor: m.polygonOffsetFactor, depthWrite: m.depthWrite, toneMapped: m.toneMapped });
    finishes.set(key, f);
  }
  return finishes.get(key);
}

export function mergeByMaterial(root, skip = () => false) {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), drop = [];
  const visit = (o) => {
    if (o !== root && skip(o)) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material)) {
      const plain = plainFinish(o.material), mat = plain || o.material;
      const key = `${mat.uuid}|${o.castShadow}|${o.renderOrder}`;
      if (!groups.has(key)) groups.set(key, { mat, cast: o.castShadow, order: o.renderOrder, geos: [] });
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const keep = plain ? ['position', 'normal'] : mat.vertexColors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv'];
      for (const n of Object.keys(geo.attributes)) if (!keep.includes(n)) geo.deleteAttribute(n);
      if (!geo.attributes.normal) geo.computeVertexNormals();
      if (plain) {
        const c = o.material.color, n = geo.attributes.position.count, col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
        geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      geo.clearGroups(); geo.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld));
      groups.get(key).geos.push(geo); drop.push(o);
    }
    for (const c of o.children) visit(c);
  };
  visit(root);
  for (const o of drop) o.removeFromParent();
  for (const { mat, cast, order, geos } of groups.values()) {
    // pieces must carry the same attributes to be joined: fill any gap with zeros
    const size = {};
    for (const g of geos) for (const [n, a] of Object.entries(g.attributes)) size[n] = a.itemSize;
    for (const g of geos) for (const n in size) if (!g.attributes[n]) g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * size[n]), size[n]));
    const m = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos) : geos[0], mat);
    m.castShadow = cast; m.receiveShadow = true; m.renderOrder = order; root.add(m);
  }
  return root;
}
