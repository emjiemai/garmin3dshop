import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { smartBike } from './decor.js';
import { hasPhoto, photoProduct, photoCard, watchTraits, solidDevice } from './photos.js';
import { watchFaceTex, fenixFaceTex, minuteRingTex, mapScreenTex, dataScreenTex, handheldScreenTex, strikerScreenTex, monoScreenTex, canvasTex, FONT } from './textures.js';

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
// Display furniture (pucks, necks, holder blocks) is tagged, so a product taken
// off the counter flies to the cart on its own and its stand stays behind.
const stand = (o) => { o.userData.stand = true; return o; };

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
function puck(r = 0.0235, h = 0.026, clip = true) {
  const g = new THREE.Group();
  const base = cyl(r, r * 1.04, h, STAND(), 36); base.position.y = h / 2; g.add(base);
  const seam = cyl(r * 1.045, r * 1.045, 0.0008, std('#b9bcc0', 0.6), 36); seam.position.y = h * 0.62; g.add(seam);
  if (clip) { const c = box(0.04, 0.005, 0.007, 0.002, STAND()); c.position.set(0, 0.083, 0.012); g.add(c); }
  return stand(g);
}

// What each line really carries: how many buttons and where (Forerunner, fēnix
// and co. have three on the left and two on the right; Venu and vívoactive two
// on the right; Lily none), and whether the case is polymer or metal.
function watchSpec(id) {
  const five = /^(fr|fenix|enduro|epix|tactix|instinct)|^approachs70/.test(id);
  const deg = id === 'lily2' ? [] : id === 'vivomove' ? [0] : id === 'approachs12' ? [30, -30, 150, 210] : five ? [30, -30, 150, 180, 210] : [35, -35];
  return { buttons: deg.map((d) => (d * Math.PI) / 180), polymer: /^(fr|instinct)|^approachs1|^approachs44|^venusq2|^va6/.test(id) };
}

// A turned case: sensor dome on the back, side bulging to full width at the
// middle, chamfer up to the bezel seat. Built round the z axis (face toward +z).
function lathe(pts, mat, n = 64) {
  const geo = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), seg(n, 24));
  geo.rotateX(Math.PI / 2);
  return new THREE.Mesh(geo, mat);
}
function roundedRect(w, h, rad) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + rad, y); s.lineTo(x + w - rad, y); s.quadraticCurveTo(x + w, y, x + w, y + rad); s.lineTo(x + w, y + h - rad); s.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  s.lineTo(x + rad, y + h); s.quadraticCurveTo(x, y + h, x, y + h - rad); s.lineTo(x, y + rad); s.quadraticCurveTo(x, y, x + rad, y);
  return s;
}

// The strap as it sits on a shop display: flat under the case, round the
// corners of a white wrist block and closed at the back by its buckle.
function displayStrap(halfY, halfZ, thick, width, mat) {
  const outer = roundedRect(halfY * 2 + thick * 2, halfZ * 2 + thick * 2, 0.011 + thick);
  outer.holes.push(roundedRect(halfY * 2, halfZ * 2, 0.011));
  const geo = new THREE.ExtrudeGeometry(outer, { depth: width, bevelEnabled: false, curveSegments: seg(10, 4) });
  geo.translate(0, 0, -width / 2); geo.rotateY(Math.PI / 2); geo.rotateX(Math.PI / 2); // loop now runs in the y–z plane
  return new THREE.Mesh(geo, mat);
}

function buildWatch(p, seed) {
  const L = p.look;
  if (L.model === 'fenix8') return buildFenix8(p, seed);
  const spec = watchSpec(p.id);
  const r = L.size / 2000, T = 0.0125; // case radius, case thickness
  const bw = Math.min(0.022, r * 0.92), bt = 0.0026; // strap width and thickness
  // a real colourway: a satin finish, so the colour read off the photo shows as it does there
  const caseMat = L.dial ? std(L.case, 0.4, 0.25) : spec.polymer ? plastic(L.case) : metal(L.case), bezelMat = L.dial ? std(L.bezel, 0.32, 0.4) : metal(L.bezel);
  // a real colourway brings its own screen, cut from its photo
  const tex = L.dial ?? watchFaceTex(L, seed, faceRes);
  const glow = L.dial ? 0.95 : L.face === 'mip' ? 0.55 : L.face === 'classic' ? 0.8 : 1.0;
  // a photo dial already carries its light: shown unlit, so the room cannot grey it
  const faceMat = L.dial ? new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: '#ededed' }) : null;

  // display block and strap: the case sits on the flat top run of the strap
  const halfY = r + 0.003, halfZ = 0.019;
  const wrist = new THREE.Group();
  // the strap wraps the block, hiding it, the way the shop's holders are dressed
  const blockMat = STAND(), BLOCK = 0.86;
  const block = stand(new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(halfY * 2, halfZ * 2, 0.011), { depth: bw * BLOCK, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.0015, bevelSegments: 1, curveSegments: seg(10, 4) }), blockMat));
  block.geometry.translate(0, 0, -bw * BLOCK / 2); block.geometry.rotateY(Math.PI / 2); block.geometry.rotateX(Math.PI / 2);
  wrist.add(block);
  const strapMat = rubber(L.strap);
  wrist.add(displayStrap(halfY, halfZ, bt, bw, strapMat));
  // buckle and keeper at the back
  const buckleMat = metal(/^#[0-3]/.test(L.strap) ? '#3a3d42' : '#b4b8bd');
  const buckle = box(bw + 0.004, 0.0016, 0.012, 0.0006, buckleMat); buckle.position.set(0, -0.004, -(halfZ + bt + 0.0006)); buckle.rotation.x = Math.PI / 2; wrist.add(buckle);
  const keeper = box(bw + 0.003, 0.004, bt * 2.4, 0.0012, strapMat); keeper.position.set(0, 0.006, -(halfZ + bt * 0.9)); wrist.add(keeper);

  const head = new THREE.Group();
  head.position.z = halfZ + bt + T / 2 + 0.0012;
  wrist.add(head);

  if (L.shape === 'square') {
    const w = r * 1.72, h = r * 2.02;
    const c = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(w, h, w * 0.26), { depth: T * 0.8, bevelEnabled: true, bevelThickness: T * 0.1, bevelSize: 0.0012, bevelSegments: seg(3, 2), curveSegments: seg(12, 6) }), caseMat);
    c.geometry.translate(0, 0, -T * 0.4); head.add(c);
    const glass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(w * 0.95, h * 0.95, w * 0.23), seg(12, 6)), std('#08090b', 0.08, 0.4));
    glass.position.z = T / 2 + 0.0004; head.add(glass);
    const scr = new THREE.Mesh(new THREE.ShapeGeometry(roundedRect(w * 0.84, h * 0.84, w * 0.18), seg(12, 6)), (faceMat ?? screenMat(tex, glow)));
    const uv = scr.geometry.attributes.uv, pos = scr.geometry.attributes.position;
    for (let k = 0; k < uv.count; k++) uv.setXY(k, pos.getX(k) / (w * 0.84) + 0.5, pos.getY(k) / (h * 0.84) + 0.5);
    scr.position.z = T / 2 + 0.0006; head.add(scr);
    for (const y of [0.3, -0.3]) { const b = box(0.0028, 0.0055, 0.003, 0.0011, metal('#9a9ea4')); b.position.set(w / 2 + 0.0006, y * h, -T * 0.05); head.add(b); }
    // lugs: the case simply runs out to the strap at top and bottom
    for (const s of [-1, 1]) { const lug = box(bw + 0.003, 0.006, T * 0.62, 0.0018, caseMat); lug.position.set(0, s * (h / 2 + 0.0012), -T * 0.2); head.add(lug); }
  } else if (L.shape === 'rugged') {
    const c = box(r * 2.1, r * 2.1, T * 1.25, r * 0.42, spec.polymer ? plastic(L.case) : caseMat, 4);
    head.add(c);
    if (L.dial) { // the photo's screen already shows the little round window
      const scr = new THREE.Mesh(new THREE.CircleGeometry(r * 0.88, seg(48, 20)), (faceMat ?? screenMat(tex, glow)));
      scr.position.z = T * 0.64; head.add(scr);
    } else {
    const scr = new THREE.Mesh(new THREE.CircleGeometry(r * 0.74, seg(48, 20)), (faceMat ?? screenMat(tex, glow)));
    scr.position.set(-r * 0.08, -r * 0.08, T * 0.64); head.add(scr);
    const sub = new THREE.Mesh(new THREE.CircleGeometry(r * 0.27, seg(32, 12)), screenMat(watchFaceTex({ ...L, face: 'mip' }, seed + 3, faceRes / 2), 0.7));
    sub.position.set(r * 0.62, r * 0.62, T * 0.645); head.add(sub);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.27, 0.0012, seg(8, 4), seg(32, 12)), metal('#888c92'));
    ring.position.copy(sub.position); head.add(ring);
    }
    for (const s of [-1, 1]) { const lug = box(bw + 0.004, 0.007, T * 0.8, 0.002, plastic(L.case)); lug.position.set(0, s * (r * 1.05 + 0.002), -T * 0.15); head.add(lug); }
    for (const a2 of spec.buttons) { const b = box(0.0055, 0.0032, 0.004, 0.0012, plastic(L.bezel)); b.position.set(Math.cos(a2) * (r * 1.05 + 0.0008), Math.sin(a2) * r * 0.75, 0); b.rotation.z = a2 - Math.PI / 2; head.add(b); }
  } else {
    // turned case, raised bezel ring, screen set down inside it
    head.add(lathe([[0.0001, -T / 2 - 0.0016], [r * 0.4, -T / 2 - 0.0015], [r * 0.48, -T / 2 - 0.0004], [r * 0.8, -T / 2], [r * 0.95, -T / 2 + 0.0014], [r, -T * 0.1], [r, T * 0.12], [r * 0.975, T / 2 - 0.0012], [r * 0.95, T / 2]], caseMat));
    const ri = r * 0.865, bh = L.rugged ? 0.0024 : 0.0014;
    head.add(lathe([[r * 0.955, T / 2 - 0.0003], [r * 0.958, T / 2 + bh * 0.7], [r * 0.93, T / 2 + bh], [ri + 0.0006, T / 2 + bh * 0.9], [ri, T / 2 + 0.0002]], bezelMat));
    const scr = new THREE.Mesh(new THREE.CircleGeometry(ri, seg(56, 20)), (faceMat ?? screenMat(tex, glow)));
    scr.position.z = T / 2 + 0.0002; head.add(scr);
    if (L.rugged) for (let k = 0; k < 4; k++) { // the exposed screws of the rugged bezels
      const a2 = Math.PI / 4 + (k * Math.PI) / 2, sc = cyl(0.0011, 0.0011, 0.0008, metal('#d7dade'), 10);
      sc.rotation.x = Math.PI / 2; sc.position.set(Math.cos(a2) * r * 0.91, Math.sin(a2) * r * 0.91, T / 2 + bh + 0.0001); head.add(sc);
    }
    // lugs: one solid block per end, tucked toward the back, angled down to the strap
    for (const s of [-1, 1]) {
      const lug = box(bw + 0.004, 0.0075, T * 0.6, 0.0022, caseMat);
      lug.position.set(0, s * (r * 0.93 + 0.0028), -T * 0.18); lug.rotation.x = s * 0.18; head.add(lug);
    }
    // short, nearly flush pushers where the real watch has them
    const btnMat = spec.polymer ? plastic('#3a3d42') : metal('#9a9ea4');
    for (const a2 of spec.buttons) {
      const b = box(0.0052, 0.0026, 0.0032, 0.0011, btnMat);
      b.position.set(Math.cos(a2) * (r + 0.0004), Math.sin(a2) * (r + 0.0004), -T * 0.02); b.rotation.z = a2 - Math.PI / 2; head.add(b);
    }
  }

  const S = 1.5;
  const g = new THREE.Group();
  const tilt = new THREE.Group();
  tilt.add(wrist);
  wrist.rotation.x = -0.42; // face tilts up toward the shopper
  tilt.position.y = halfZ + 0.03;
  const neck = stand(box(0.014, 0.03, 0.014, 0.004, STAND())); neck.position.y = -0.016; tilt.add(neck);
  g.add(tilt);
  g.add(puck(undefined, undefined, false)); // the strap block holds the watch: no clip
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
  // a real colourway's screen from its photo already carries the minute ring
  if (!L.dial) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r * 0.79, r * 0.862, seg(80, 32), 1), new THREE.MeshStandardMaterial({ map: minuteRingTex(faceRes, 0.79 / 0.862), roughness: 0.45 }));
    ring.position.z = z0 + 0.0012; head.add(ring);
  }
  const sm = new THREE.MeshBasicMaterial({ map: L.dial ?? fenixFaceTex(faceRes) });   // AMOLED: lit from within, so room light does not grey it
  const scr = new THREE.Mesh(new THREE.CircleGeometry(r * (L.dial ? 0.862 : 0.79), seg(80, 32)), sm);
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
  wrist.add(stand(along(new THREE.Shape(toShape(hex)), sw * 1.3, std('#eceef0', 0.85))));
  for (const y of [-r * 0.3, r * 0.08]) { const kp = box(sw * 1.1, 0.0036, 0.0048, 0.0014, rub); kp.position.set(0, y, -hh - bt * 0.5); wrist.add(kp); }
  // strap roots running up under the top plate at 12 and 6
  for (const sy of [1, -1]) { const root = box(sw, r * 0.14, 0.0062, 0.001, rub); root.position.set(0, sy * r * 0.99, hh + bt + 0.0031); wrist.add(root); }
  head.position.z = hh + bt;
  wrist.add(head);

  // on the counter puck, face tilted up toward the shopper
  const S = 1.5, g = new THREE.Group(), tilt = new THREE.Group();
  wrist.rotation.x = -0.42;
  tilt.add(wrist);
  const neck = stand(box(0.016, 0.03, 0.02, 0.004, STAND())); neck.position.y = -hh - 0.012; tilt.add(neck);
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
  return stand(g);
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
  const base = stand(cyl(0.03, 0.031, 0.035, STAND(), 36)); base.position.y = 0.0175; g.add(base);
  const neck = stand(box(0.03, 0.05, 0.02, 0.005, STAND())); neck.position.set(0, 0.05, -0.016); neck.rotation.x = -angle; g.add(neck);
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

// Small printed words (GARMIN, GPSMAP …): cut out rather than see-through, so
// they bake into the shop's merged meshes like any other surface.
const labelMats = new Map();
const labelMat = (s) => { if (!labelMats.has(s)) labelMats.set(s, new THREE.MeshBasicMaterial({ map: textTex(s), alphaTest: 0.4 })); return labelMats.get(s); };
const label = (s, w, h, x, y, z) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), labelMat(s)); m.position.set(x, y, z); return m; };

// GPSMAP 67 / 67i, from Garmin's photos: black rubber body with grip ridges
// down the sides and an olive back cover, a wide rounded antenna block on the
// top left, the 3" screen in a gloss black face, and a keypad of six buttons
// round a rocker. The 67i adds a red ring round the rocker and the red SOS cap
// on the right side. L.trim is the back cover on the 67, the red on the 67i.
let hhScreen;
const handheldScreen = () => (hhScreen ??= screenMat(handheldScreenTex(), 0.9)); // one material for every handheld
function buildGpsmap(p) {
  const L = p.look, inreach = p.id === 'gpsmap67i';
  const w = 0.062, h = 0.132, d = 0.033;
  const bodyMat = rubber(L.body), keyMat = rubber('#2e3034'), accent = inreach ? rubber(L.trim) : keyMat;
  const dev = new THREE.Group();
  dev.add(box(w, h, d, 0.011, bodyMat, 4));
  // gloss face with the screen and its two words
  const face = box(w * 0.88, h * 0.56, 0.002, 0.006, std('#0c0d0f', 0.18, 0.2)); face.position.set(0, h * 0.2, d / 2); dev.add(face);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.68, h * 0.43), handheldScreen());
  scr.position.set(0, h * 0.2, d / 2 + 0.0012); dev.add(scr);
  dev.add(label('GPSMAP', w * 0.2, w * 0.04, 0, h * 0.2 + h * 0.235, d / 2 + 0.0012));
  dev.add(label('GARMIN', w * 0.3, w * 0.055, 0, h * 0.2 - h * 0.245, d / 2 + 0.0012));
  // keypad: rocker in the middle, three buttons each side
  const ky = -h * 0.24;
  const ring = cyl(0.0108, 0.0108, 0.003, accent, 28); ring.rotation.x = Math.PI / 2; ring.position.set(0, ky, d / 2 + 0.0008); dev.add(ring);
  const rock = cyl(0.0082, 0.0082, 0.0036, keyMat, 28); rock.rotation.x = Math.PI / 2; rock.position.set(0, ky, d / 2 + 0.0012); dev.add(rock);
  const mid = cyl(0.0032, 0.0032, 0.004, rubber('#1a1b1e'), 16); mid.rotation.x = Math.PI / 2; mid.position.set(0, ky, d / 2 + 0.0016); dev.add(mid);
  for (const sx of [-1, 1]) for (const [dy, ww] of [[0.014, 0.0115], [0.0, 0.0115], [-0.016, 0.014]]) {
    const k = box(ww, 0.0062, 0.003, 0.0022, keyMat); k.position.set(sx * 0.0205, ky + dy, d / 2 + 0.0006); k.rotation.z = sx * (dy < 0 ? -0.18 : 0.08); dev.add(k);
  }
  // grip ridges down both sides of the lower half
  for (const sx of [-1, 1]) for (let k = 0; k < 7; k++) { const r = box(0.0024, 0.0028, d * 0.62, 0.001, bodyMat); r.position.set(sx * (w / 2 + 0.0004), -h * 0.42 + k * 0.0105, 0); dev.add(r); }
  // back cover (olive on the 67), antenna block, SOS cap on the 67i
  const back = box(w * 0.78, h * 0.72, 0.004, 0.006, inreach ? bodyMat : rubber(L.trim)); back.position.set(0, -h * 0.06, -d / 2 - 0.0012); dev.add(back);
  const ant = box(0.026, 0.036, 0.024, 0.0095, bodyMat, 4); ant.position.set(-w / 2 + 0.0165, h / 2 + 0.012, -0.0025); dev.add(ant);
  if (inreach) { const sos = box(0.0042, 0.013, 0.012, 0.0018, accent); sos.position.set(w / 2 + 0.0012, h * 0.22, 0); dev.add(sos); }
  const group = onPuck(dev, h, 0.24, 1.12);
  return group;
}

// Alpha 300 handheld with the TT 25 collar beside it. The handheld: a tall
// black body, a 3.5" touchscreen over most of the face, a row of keys under
// it, a stubby GPS antenna and the long flexible VHF whip on top. The collar:
// an orange strap loop with the black GPS unit, its LED and its own whip.
function buildAlpha(p) {
  const L = p.look, w = 0.066, h = 0.15, d = 0.034;
  const body = rubber(L.body), keyMat = rubber('#34373c'), gloss = std('#0c0d0f', 0.18, 0.2), orange = rubber(L.trim);
  const dev = new THREE.Group();
  dev.add(box(w, h, d, 0.012, body, 4));
  const face = box(w * 0.9, h * 0.66, 0.002, 0.006, gloss); face.position.set(0, h * 0.12, d / 2); dev.add(face);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.78, h * 0.56), handheldScreen()); scr.position.set(0, h * 0.13, d / 2 + 0.0012); dev.add(scr);
  dev.add(label('GARMIN', w * 0.3, w * 0.055, 0, h * 0.12 - h * 0.31, d / 2 + 0.0012));
  for (const [x, y] of [[-0.02, -0.29], [0, -0.29], [0.02, -0.29], [-0.02, -0.4], [0, -0.4], [0.02, -0.4]]) { const k = box(0.014, 0.0085, 0.003, 0.0025, keyMat); k.position.set(x, h * y, d / 2 + 0.0006); dev.add(k); }
  for (const sx of [-1, 1]) for (let k = 0; k < 6; k++) { const r = box(0.0024, 0.0028, d * 0.6, 0.001, body); r.position.set(sx * (w / 2 + 0.0004), -h * 0.4 + k * 0.011, 0); dev.add(r); }
  // antennas: a stubby GPS block and the long whip that bends back a little
  const gps = box(0.022, 0.03, 0.022, 0.008, body, 4); gps.position.set(-w / 2 + 0.014, h / 2 + 0.012, -0.003); dev.add(gps);
  const base = cyl(0.0065, 0.0075, 0.02, body, 16); base.position.set(w / 2 - 0.013, h / 2 + 0.01, -0.003); dev.add(base);
  const whip = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(w / 2 - 0.013, h / 2 + 0.018, -0.003), new THREE.Vector3(w / 2 - 0.012, h / 2 + 0.1, -0.006), new THREE.Vector3(w / 2 - 0.006, h / 2 + 0.17, -0.02)), 16, 0.0028, 8), body);
  dev.add(whip); const tip = cyl(0.0042, 0.0042, 0.008, body, 12); tip.position.set(w / 2 - 0.006, h / 2 + 0.172, -0.02); dev.add(tip);
  const g = new THREE.Group();
  const hand = onPuck(dev, h, 0.2, 1.0); hand.position.x = -0.045; g.add(hand);
  // the collar, lying on the shelf to the right
  const col = new THREE.Group(); col.position.set(0.06, 0, 0.01); col.rotation.y = -0.5; g.add(col);
  const strap = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.024, 40, 1, true), new THREE.MeshStandardMaterial({ color: L.trim, roughness: 0.8, side: THREE.DoubleSide }));
  strap.scale.z = 0.82; strap.position.y = 0.012; col.add(strap);
  const buckle = box(0.016, 0.026, 0.008, 0.002, std('#9ea2a7', 0.3, 0.8)); buckle.position.set(-0.047, 0.013, 0); buckle.rotation.y = Math.PI / 2; col.add(buckle);
  const unit = box(0.05, 0.034, 0.03, 0.008, body, 4); unit.position.set(0.05, 0.02, 0); col.add(unit);
  const led = cyl(0.003, 0.003, 0.002, new THREE.MeshBasicMaterial({ color: '#52ff7a', toneMapped: false }), 10); led.rotation.z = Math.PI / 2; led.position.set(0.066, 0.026, 0.006); col.add(led);
  { const lb = label('GARMIN', 0.03, 0.0055, 0.0661, 0.016, 0); lb.rotation.y = Math.PI / 2; col.add(lb); }
  const cw = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0.05, 0.03, -0.012), new THREE.Vector3(0.06, 0.006, -0.06), new THREE.Vector3(0.09, 0.005, -0.12), new THREE.Vector3(0.13, 0.005, -0.15)]), 20, 0.0022, 8), body);
  col.add(cw);
  return g;
}

function buildHandheld(p) {
  const L = p.look;
  if (L.variant === 'gpsmap') return buildGpsmap(p);
  if (L.variant === 'alpha') return buildAlpha(p);
  const w = 0.054, h = 0.103, d = 0.033;
  const dev = new THREE.Group();
  dev.add(box(w, h, d, 0.011, rubber(L.body), 4));
  for (const sx of [-1, 1]) {
    const tr = box(0.006, h * 0.8, d * 0.8, 0.003, rubber(L.trim));
    tr.position.x = sx * (w / 2);
    dev.add(tr);
  }
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.8, h * 0.5), handheldScreen());
  scr.position.set(0, h * 0.17, d / 2 + 0.0004);
  dev.add(scr);
  const k = box(0.03, 0.01, 0.004, 0.003, rubber(L.trim));
  k.position.set(0, -h * 0.3, d / 2);
  dev.add(k);
  return onPuck(dev, h, 0.24, 1.12);
}

// STRIKER Vivid 7sv, from Garmin's photo: landscape black body, a gloss frame
// round the 7" screen with GARMIN above it, a key column on the right (− +,
// back, four-way pad with OK, menu, two small keys) and the U-bracket below.
let strikerScreen;
function buildStriker() {
  const W = 0.25, H = 0.136, D = 0.03, black = plastic('#1b1c1f'), keyMat = rubber('#3a3d42');
  const dev = new THREE.Group();
  dev.add(box(W, H, D, 0.012, black, 4));
  const hump = box(W * 0.56, 0.012, D * 0.9, 0.005, black); hump.position.set(W * 0.08, H / 2, 0); dev.add(hump);
  const back = box(W * 0.78, H * 0.72, 0.03, 0.012, black); back.position.z = -D / 2 - 0.012; dev.add(back);
  const sx = -W * 0.11;
  const frame = box(W * 0.73, H * 0.84, 0.002, 0.005, std('#0b0c0e', 0.14, 0.25)); frame.position.set(sx, 0, D / 2); dev.add(frame);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.63, W * 0.63 * (292 / 512)), (strikerScreen ??= screenMat(strikerScreenTex(), 0.95)));
  scr.position.set(sx, -H * 0.04, D / 2 + 0.0012); dev.add(scr);
  dev.add(label('GARMIN', 0.034, 0.0064, sx, H * 0.36, D / 2 + 0.0012));
  // key column
  const kx = W * 0.375, key = (w, h, x, y, m = keyMat) => { const b = box(w, h, 0.003, Math.min(w, h) * 0.35, m); b.position.set(x, y, D / 2 + 0.0008); dev.add(b); };
  key(0.012, 0.0065, kx - 0.008, H * 0.3); key(0.012, 0.0065, kx + 0.008, H * 0.3);
  key(0.026, 0.0068, kx, H * 0.19);
  key(0.026, 0.026, kx - 0.004, H * 0.02, rubber('#2e3034'));
  const ok = cyl(0.0045, 0.0045, 0.002, keyMat, 16); ok.rotation.x = Math.PI / 2; ok.position.set(kx - 0.004, H * 0.02, D / 2 + 0.0026); dev.add(ok);
  key(0.0065, 0.02, kx + 0.016, H * 0.02);
  key(0.026, 0.0068, kx, -H * 0.16);
  key(0.012, 0.0065, kx - 0.008, -H * 0.27); key(0.012, 0.0065, kx + 0.008, -H * 0.27);
  // U-bracket: base plate under the unit, arms up the sides to two knobs
  const g = new THREE.Group();
  const plate = box(W * 0.68, 0.008, 0.075, 0.004, black); plate.position.set(0, 0.004, 0); g.add(plate);
  const swivel = cyl(0.035, 0.04, 0.008, black, 24); swivel.position.set(0, 0.012, 0); g.add(swivel);
  for (const s of [-1, 1]) {
    const arm = box(0.01, 0.06, 0.022, 0.003, black); arm.position.set(s * (W * 0.42), 0.04, -0.02); g.add(arm);
    const knob = cyl(0.011, 0.011, 0.009, rubber('#26282c'), 16); knob.rotation.z = Math.PI / 2; knob.position.set(s * (W * 0.42 + 0.009), 0.065, -0.02); g.add(knob);
  }
  dev.rotation.x = -0.1; dev.position.set(0, 0.016 + H / 2 + 0.004, 0.004);
  g.add(dev);
  return g;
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

const BUILDERS = { watch: buildWatch, bike: buildBike, handheld: buildHandheld, messenger: buildMessenger, radar: buildRadar, hrm: buildHrm, scale: buildScale, band: buildBand, launch: buildLaunch, tablet: buildTablet, fish: buildStriker, trainer: () => smartBike() };

let faceRes = 256;
export function buildProduct(p, seed = 0, { hires = false } = {}) {
  // the real photo wherever there is one; the NEO bike and the scale stay 3D
  // real: a handheld extruded from its own photo's outline, on a counter puck
  if (!hires && p.look.real) {
    const s = solidDevice(p, p.look.kind === 'messenger' ? 0.026 : 0.032);
    if (s) {
      const holder = new THREE.Group(); holder.add(s.dev);
      const g = onPuck(holder, s.h, 0.2, 1);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.userData.pid = p.id; } });
      g.userData.pid = p.id;
      return g;
    }
  }
  // real: a 3D watch wearing its photo's screen and colours (the display counters)
  const real = !hires && p.look.real && p.look.kind === 'watch' && watchTraits(p);
  if (real) p = { ...p, look: { ...p.look, dial: real.dial, strap: real.strap, ...(p.look.model !== 'fenix8' && { bezel: real.bezel, case: p.look.shape === 'round' ? real.bezel : p.look.case }) } };
  else if (hasPhoto(p)) return hires ? photoCard(p) : photoProduct(p);
  faceRes = hires ? 512 : 256;
  lo = !hires;
  const g = mergeByMaterial(BUILDERS[p.look.kind](p, seed), (o) => o.userData.stand);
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

// `zone` can keep far-apart pieces in separate meshes, so those out of view are
// not drawn.
export function mergeByMaterial(root, skip = () => false, zone = () => '') {
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), groups = new Map(), drop = [];
  const visit = (o) => {
    if (o !== root && skip(o)) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material)) {
      const plain = plainFinish(o.material), mat = plain || o.material;
      const key = `${mat.uuid}|${o.castShadow}|${o.renderOrder}|${zone(o)}`;
      if (!groups.has(key)) groups.set(key, { mat, cast: o.castShadow, order: o.renderOrder, geos: [] });
      const geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const keep = (plain ? ['position', 'normal'] : mat.vertexColors ? ['position', 'normal', 'uv', 'color'] : ['position', 'normal', 'uv']).concat(mat.userData.keep || []);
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
