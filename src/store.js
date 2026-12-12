import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { CATEGORIES, productById } from './catalog.js';
import { buildProduct } from './models.js';
import { signTex, priceTagTex, canvasTex, FONT } from './textures.js';
import { tileFloorTex, blindsTex, boxRow, letterTex, santa, tree, garland, smartBike, stool } from './decor.js';
import { catName, fmt, t } from './i18n.js';

// Layout follows the real shop video: a compact boutique with glass towers
// along the front wall, a scales/cycling wall on the left, a dark corner with
// floating shelves and white counters at the back, zebra blinds back-right,
// and the cash desk in front of a lit GARMIN wall on the right.
//
// Which product sits where — edit freely. Every product needs at least one spot.
export const LAYOUT = {
  towers: [ // front wall, left → right as seen from inside
    { label: 'lifestyle', shelves: [['venu3', 'venux1', 'va6'], ['lily2', 'venusq2', 'vivomove']] },
    { label: 'golf', shelves: [['approachs70', 'approachs44', 'approachs12'], []] },
    { label: 'adventure', shelves: [['fenix8-47', 'fenix8-51', 'fenixE'], ['enduro3', 'epixpro', 'tactix8']] },
    { label: 'running', shelves: [['fr165', 'fr265', 'fr570'], ['fr965', 'fr970', 'fr55']] },
  ],
  sideWall: [['indexs2'], ['hrm600'], ['edge1050', 'edge850'], ['edge550', 'edge130'], ['varia'], []],
  featured: [['fenix8-47', 'instinct3', 'venux1'], ['fr265', 'instinct3s', 'venu3']],
  outdoor: [['gpsmap67', 'gpsmap67i', 'etrex32'], ['inreachmini2', 'messengerplus']],
  straps: 'quickfit22',
};

export const BOUNDS = { minX: -4, maxX: 4, minZ: -5, maxZ: 5, height: 3.2 };
export const SPAWN = { x: 2.6, z: 4.1, yaw: 0.25 };
export const COUNTER = { x: 2.85, z: -0.8, w: 0.6, d: 3.6, approach: new THREE.Vector2(1.95, -0.8) };

const catColor = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.color]));
const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

const M = {
  wall: std('#c8cacc', 0.9),
  wallLight: std('#b9bcc0', 0.9),
  charcoal: std('#3b3e43', 0.85),
  black: std('#141518', 0.35, 0.2),
  blackMatte: std('#1b1c1f', 0.7),
  white: std('#f3f3f1', 0.3),
  ceiling: std('#f1f1ef', 0.95),
  frame: std('#16171a', 0.4, 0.5),
  alu: std('#a9adb2', 0.3, 0.8),
  wood: std('#c9a77b', 0.65),
  glass: new THREE.MeshPhysicalMaterial({ color: '#dff3ff', roughness: 0.04, metalness: 0, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }),
  shelfGlass: new THREE.MeshPhysicalMaterial({ color: '#cfeee6', roughness: 0.05, transparent: true, opacity: 0.45, depthWrite: false }),
  backlit: std('#ffffff', 0.9, 0, { emissive: '#eaf1ff', emissiveIntensity: 0.85 }),
  coolBack: std('#ffffff', 0.9, 0, { emissive: '#bcd3ff', emissiveIntensity: 0.9 }),
  led: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }),
};

export function buildStore(scene, { onProgress, quality = 'high' } = {}) {
  const colliders = [], pickables = [], slots = new Map(), relabelers = [], spinners = [];
  const mapRects = [], mapLabels = [];
  const root = new THREE.Group();
  scene.add(root);

  // ── helpers ──────────────────────────────────────────
  // A fixture is a group whose local +z points into the room and whose
  // local z = 0 sits against the wall.
  const fixture = (x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = ry;
    root.add(g); g.updateMatrixWorld(true);
    return g;
  };
  const toWorld = (g, lx, lz) => new THREE.Vector3(lx, 0, lz).applyMatrix4(g.matrixWorld);
  const worldRect = (g, x0, x1, z0, z1) => {
    const pts = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => toWorld(g, x, z));
    return { minX: Math.min(...pts.map((p) => p.x)), maxX: Math.max(...pts.map((p) => p.x)), minZ: Math.min(...pts.map((p) => p.z)), maxZ: Math.max(...pts.map((p) => p.z)) };
  };
  const collide = (g, x0, x1, z0, z1, color) => {
    const r = worldRect(g, x0, x1, z0, z1);
    colliders.push(r);
    if (color) mapRects.push({ ...r, color });
    return r;
  };
  const mesh = (parent, geo, mat, x, y, z, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const box = (parent, w, h, d, mat, x, y, z, shadow = true) => mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, shadow);
  const relabel = (m, make) => {
    const apply = () => { const old = m.material.map; m.material.map = make(); m.material.needsUpdate = true; old?.dispose(); };
    apply(); relabelers.push(apply);
  };
  const label = (parent, w, h, x, y, z, glow = true) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow ? new THREE.MeshBasicMaterial({ transparent: true, toneMapped: false }) : std('#fff', 0.5, 0, { transparent: true }));
    m.position.set(x, y, z); parent.add(m); return m;
  };
  let seed = 0;
  const place = (g, id, lx, ly, lz, reach = 0.95) => {
    const p = productById.get(id);
    if (!p) { console.warn('[layout] unknown product', id); return null; }
    const obj = buildProduct(p, seed++);
    obj.position.set(lx, ly, lz);
    g.add(obj);
    pickables.push(obj);
    const a = toWorld(g, lx, lz + reach);
    if (!slots.has(id)) slots.set(id, []);
    slots.get(id).push({ obj, approach: new THREE.Vector2(a.x, a.z) });
    return obj;
  };
  const tag = (g, id, lx, ly, lz, w = 0.15, tilt = -0.85) => {
    const p = productById.get(id);
    if (!p) return;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w * 0.5625), std('#fff', 0.5));
    m.position.set(lx, ly, lz); m.rotation.x = tilt; g.add(m);
    relabel(m, () => priceTagTex(p, p.name, fmt(p.price), p.old ? fmt(p.old) : '', t('sum')));
  };
  const spot = (x, z, tx, tz, intensity = 14, angle = 0.6) => {
    const l = new THREE.SpotLight('#fff6ea', intensity, 7, angle, 0.7, 1.4);
    l.position.set(x, BOUNDS.height - 0.15, z); l.target.position.set(tx, 0.9, tz);
    scene.add(l, l.target);
    const head = mesh(root, new THREE.CylinderGeometry(0.045, 0.06, 0.14, 14), M.black, x, BOUNDS.height - 0.12, z, false);
    head.lookAt(tx, 0.9, tz); head.rotateX(Math.PI / 2);
  };

  // ── shell ────────────────────────────────────────────
  const { minX, maxX, minZ, maxZ, height: H } = BOUNDS;
  const W = maxX - minX, D = maxZ - minZ;
  const floor = mesh(root, new THREE.PlaneGeometry(W, D), std('#ffffff', 0.35, 0, { map: tileFloorTex() }), 0, 0, 0, false);
  floor.rotation.x = -Math.PI / 2;
  const ceil = mesh(root, new THREE.PlaneGeometry(W, D), M.ceiling, 0, H, 0, false);
  ceil.rotation.x = Math.PI / 2;
  box(root, W, H, 0.1, M.wall, 0, H / 2, minZ - 0.05, false);
  box(root, 0.1, H, D, M.wall, minX - 0.05, H / 2, 0, false);
  box(root, 0.1, H, D, M.wall, maxX + 0.05, H / 2, 0, false);
  box(root, 4.3, H, 0.1, M.wall, -1.85, H / 2, maxZ + 0.05, false);   // front wall behind the towers
  for (const [z0, z1] of [[minZ, maxZ]]) {
    // skirting
    box(root, W, 0.08, 0.02, M.blackMatte, 0, 0.04, z0 + 0.01, false);
    box(root, 0.02, 0.08, z1 - z0, M.blackMatte, minX + 0.01, 0.04, 0, false);
  }
  // track lights on the ceiling
  for (const z of [-2.6, 1.4]) box(root, 7.2, 0.03, 0.04, M.black, 0, H - 0.015, z, false);
  onProgress?.(0.15);

  // ── storefront: glass, door, mirror pillar ───────────
  {
    const pillar = box(root, 0.5, H, 0.5, M.black, 0.55, H / 2, 4.75);
    colliders.push({ minX: 0.3, maxX: 0.8, minZ: 4.5, maxZ: 5 });
    if (quality === 'high') {
      const mirror = new Reflector(new THREE.PlaneGeometry(0.42, 1.9), { textureWidth: 512, textureHeight: 1024, color: '#c9ccd0' });
      mirror.position.set(0.55, 1.2, 4.497); mirror.rotation.y = Math.PI;
      root.add(mirror);
    } else {
      box(root, 0.42, 1.9, 0.005, std('#9aa1a8', 0.02, 1), 0.55, 1.2, 4.497, false);
    }
    // glazing x 0.8 … 4 with a door at 2.0 … 3.2
    const glass = mesh(root, new THREE.PlaneGeometry(3.2, 2.6), M.glass, 2.4, 1.3, 5, false);
    glass.rotation.y = Math.PI;
    const outside = mesh(root, new THREE.PlaneGeometry(3.4, 3.2), new THREE.MeshBasicMaterial({ color: '#d7dde3' }), 2.4, 1.6, 5.6, false);
    outside.rotation.y = Math.PI;
    for (const x of [0.82, 2.0, 3.2, 3.98]) box(root, 0.05, 2.6, 0.06, M.alu, x, 1.3, 5, false);
    box(root, 3.2, 0.06, 0.06, M.alu, 2.4, 2.6, 5, false);
    box(root, 3.2, 0.6, 0.1, M.wall, 2.4, 2.9, 5.05, false);
    box(root, 0.03, 0.4, 0.03, M.alu, 2.12, 1.1, 4.95, false); // door handle
    root.add(garland(new THREE.Vector3(0.9, 2.62, 4.9), new THREE.Vector3(3.95, 2.62, 4.9), 0.12, 48));
    mapRects.push({ minX: 0.8, maxX: 4, minZ: 4.9, maxZ: 5.1, color: '#9fc6e8' });
  }

  // ── glass towers along the front wall ────────────────
  {
    const n = LAYOUT.towers.length, tw = 0.98, depth = 0.5;
    const g = fixture(-1.95, maxZ, Math.PI);
    const span = n * 1.0;
    const shelvesY = [0.12, 0.52, 0.92, 1.32, 1.72];
    LAYOUT.towers.forEach((tower, i) => {
      const cx = -span / 2 + 0.5 + i * 1.0;
      box(g, tw, 0.12, depth, M.black, cx, 0.06, depth / 2);
      box(g, tw, 0.05, depth, M.black, cx, 2.12, depth / 2);
      const back = mesh(g, new THREE.PlaneGeometry(tw - 0.04, 2.0), M.backlit, cx, 1.12, 0.02, false);
      back.receiveShadow = false;
      for (const sx of [-1, 1]) for (const sz of [0.02, depth - 0.02]) box(g, 0.03, 2.1, 0.03, M.frame, cx + sx * (tw / 2 - 0.015), 1.07, sz);
      for (const sx of [-1, 1]) {
        const side = mesh(g, new THREE.PlaneGeometry(depth, 2.0), M.glass, cx + sx * (tw / 2), 1.12, depth / 2, false);
        side.rotation.y = Math.PI / 2;
        mesh(g, new THREE.BoxGeometry(0.012, 1.98, 0.012), M.led, cx + sx * (tw / 2 - 0.04), 1.12, depth - 0.05, false);
      }
      const front = mesh(g, new THREE.PlaneGeometry(tw - 0.03, 2.0), M.glass, cx, 1.12, depth, false);
      front.renderOrder = 3;
      box(g, 0.015, 0.5, 0.015, M.alu, cx + tw / 2 - 0.08, 1.1, depth + 0.02, false); // handle
      shelvesY.slice(1).forEach((y) => box(g, tw - 0.06, 0.012, depth - 0.06, M.shelfGlass, cx, y, depth / 2 - 0.01, false));
      // live products on the two eye-level shelves, boxes elsewhere
      tower.shelves.forEach((row, s) => {
        const y = shelvesY[2 + s] + 0.006;
        if (!row.length) { boxRow(g, cx - tw / 2 + 0.06, cx + tw / 2 - 0.06, y, depth - 0.12, 3, i + s); return; }
        row.forEach((id, k) => {
          const lx = cx + (k - (row.length - 1) / 2) * 0.31;
          place(g, id, lx, y, 0.24, 0.95);
          tag(g, id, lx, y + 0.03, depth - 0.07, 0.13, -1.0);
        });
      });
      for (const y of [shelvesY[0], shelvesY[1], shelvesY[4]]) boxRow(g, cx - tw / 2 + 0.06, cx + tw / 2 - 0.06, y + 0.006, depth - 0.12, 3, i + y * 10);
      const plate = label(g, 0.7, 0.13, cx, 0.065, depth + 0.002);
      relabel(plate, () => signTex(catName(tower.label), catColor[tower.label]));
      const r = collide(g, cx - tw / 2, cx + tw / 2, 0, depth + 0.02, catColor[tower.label]);
      mapLabels.push({ x: (r.minX + r.maxX) / 2, z: r.minZ - 0.45, text: () => catName(tower.label) });
    });
    // white fascia with GARMIN lettering, Santas and garland on top
    box(g, span + 0.04, 0.38, depth + 0.06, M.white, 0, 2.33, depth / 2 + 0.03);
    const word = label(g, 1.6, 0.3, span / 2 - 1.0, 2.33, depth + 0.065);
    word.material.map = letterTex('GARMIN', '#141518', null, 700); word.material.needsUpdate = true;
    for (const [x, ry] of [[-span / 2 + 0.5, 0.3], [span / 2 - 0.3, -0.4]]) {
      const s = santa(); s.position.set(x, 2.52, depth / 2); s.rotation.y = ry; s.scale.setScalar(1.15); g.add(s);
    }
    g.add(garland(new THREE.Vector3(-span / 2 + 0.7, 2.9, 0.08), new THREE.Vector3(span / 2 - 0.5, 2.9, 0.08), 0.35, 40));
    spot(-3.0, 3.6, -3.0, 4.8); spot(-0.9, 3.6, -0.9, 4.8);
  }
  onProgress?.(0.4);

  // ── left wall: grey panel with black shelves + smart bike ─
  {
    const g = fixture(minX, 0.75, Math.PI / 2);
    box(g, 2.8, 1.75, 0.03, std('#5d6167', 0.8), 0, 1.2, 0.015);
    const logo = label(g, 1.8, 0.34, 0, 2.5, 0.01, false);
    logo.material.map = letterTex('FITNESS', '#1f3fb3', null, 700); logo.material.needsUpdate = true;
    const rows = [1.0, 1.42, 1.84], cols = [-0.68, 0.68];
    LAYOUT.sideWall.forEach((items, i) => {
      const lx = cols[i % 2], y = rows[Math.floor(i / 2)];
      if (y === undefined) return;
      box(g, 1.1, 0.025, 0.38, M.black, lx, y, 0.22);
      for (const bx of [-0.4, 0.4]) box(g, 0.025, 0.08, 0.3, M.frame, lx + bx, y - 0.05, 0.17);
      items.forEach((id, k) => {
        const px = lx + (k - (items.length - 1) / 2) * 0.42;
        place(g, id, px, y + 0.013, 0.2, 1.0);
        tag(g, id, px, y + 0.04, 0.38, 0.13, -1.0);
      });
    });
    const r = collide(g, -1.4, 1.4, 0, 0.42, catColor.cycling);
    mapLabels.push({ x: r.maxX + 0.7, z: (r.minZ + r.maxZ) / 2, text: () => catName('cycling') });
    const bike = smartBike(); bike.position.set(-3.05, 0, 2.75); root.add(bike);
    colliders.push({ minX: -3.35, maxX: -2.75, minZ: 2.15, maxZ: 3.35 });
    mapRects.push({ minX: -3.3, maxX: -2.8, minZ: 2.2, maxZ: 3.3, color: '#5d6167' });
    spot(-2.6, 0.75, -3.9, 0.75, 16);
  }

  // ── dark corner: floating shelves + featured counters ─
  {
    box(root, 4.1, H, 0.02, M.charcoal, -1.95, H / 2, minZ + 0.01, false);
    box(root, 0.02, H, 3.9, M.charcoal, minX + 0.01, H / 2, -3.05, false);
    const back = fixture(-2.0, minZ, 0);
    for (const y of [1.62, 2.06, 2.5]) {
      box(back, 3.9, 0.03, 0.3, M.black, 0.05, y, 0.15);
      boxRow(back, -1.85, -0.2, y + 0.015, 0.22, 2, y * 7);
      const blue = box(back, 0.5, 0.36, 0.14, std('#1f4fa8', 0.5), 0.9, y + 0.195, 0.1);
      blue.rotation.y = 0.12;
      box(back, 0.32, 0.24, 0.03, std('#ffffff', 0.6), 1.55, y + 0.135, 0.05);
    }
    const left = fixture(minX, -3.6, Math.PI / 2);
    for (const y of [1.62, 2.06]) { box(left, 2.0, 0.03, 0.3, M.black, 0, y, 0.15); boxRow(left, -0.9, 0.9, y + 0.015, 0.22, 2, y * 3); }

    LAYOUT.featured.forEach((items, i) => {
      const g = fixture(-3.15 + i * 1.45, minZ, 0);
      counter(g, items, catColor.adventure);
    });
    mapLabels.push({ x: -2.4, z: -3.6, text: () => t('map.featured') });
    spot(-3.1, -3.2, -3.1, -4.6); spot(-1.6, -3.2, -1.6, -4.6);

    // strap pegboard
    const pb = fixture(0.45, minZ, 0);
    box(pb, 0.85, 0.85, 0.45, M.charcoal, 0, 0.425, 0.225);
    box(pb, 0.87, 0.04, 0.47, M.white, 0, 0.87, 0.235);
    box(pb, 0.8, 0.7, 0.03, M.blackMatte, 0, 1.55, 0.015);
    const straps = new THREE.Group();
    const cols = ['#ff6a00', '#16a3ff', '#e2489b', '#2fbf71', '#f2c230', '#f3f3f1', '#7a5cff', '#1d1f22'];
    for (let r = 0; r < 2; r++) for (let c = 0; c < 7; c++) {
      const s = new THREE.Mesh(new RoundedBoxGeometry(0.035, 0.24, 0.012, 1, 0.005), std(cols[(c + r * 3) % cols.length], 0.8));
      s.position.set(-0.3 + c * 0.1, 1.73 - r * 0.32, 0.05);
      straps.add(s);
      box(pb, 0.01, 0.01, 0.05, M.alu, -0.3 + c * 0.1, 1.86 - r * 0.32, 0.04, false);
    }
    straps.traverse((o) => { if (o.isMesh) { o.userData.pid = LAYOUT.straps; o.castShadow = true; } });
    straps.userData.pid = LAYOUT.straps;
    pb.add(straps); pickables.push(straps);
    const a = toWorld(pb, 0, 1.0);
    if (!slots.has(LAYOUT.straps)) slots.set(LAYOUT.straps, []);
    slots.get(LAYOUT.straps).push({ obj: straps, approach: new THREE.Vector2(a.x, a.z) });
    tag(pb, LAYOUT.straps, 0, 0.92, 0.4, 0.15, -1.0);
    collide(pb, -0.43, 0.43, 0, 0.47, catColor.accessories);
  }
  onProgress?.(0.6);

  // ── back-right: zebra blinds + outdoor counters ──────
  {
    const blinds = mesh(root, new THREE.PlaneGeometry(3.1, 2.75), std('#ffffff', 0.85, 0, { map: blindsTex() }), 2.45, 1.6, minZ + 0.03, false);
    box(root, 3.15, 0.1, 0.1, M.black, 2.45, 3.0, minZ + 0.05, false);
    LAYOUT.outdoor.forEach((items, i) => {
      const g = fixture(1.55 + i * 1.4, minZ, 0);
      counter(g, items, catColor.outdoor);
    });
    mapLabels.push({ x: 2.3, z: -3.6, text: () => catName('outdoor') });
    spot(1.55, -3.2, 1.55, -4.6); spot(2.95, -3.2, 2.95, -4.6);
    void blinds;
  }

  // White display counter on a dark cabinet, like the ones in the video.
  function counter(g, items, color) {
    const w = 1.3, d = 0.56;
    box(g, w, 0.86, d, M.charcoal, 0, 0.43, d / 2);
    const inset = box(g, w - 0.12, 0.5, 0.01, std('#0f1012', 0.15, 0.3), 0, 0.42, d + 0.001, false);
    boxRow(g, -w / 2 + 0.1, w / 2 - 0.1, 0.18, d - 0.1, 1, items.length);
    box(g, w + 0.04, 0.13, d + 0.04, M.white, 0, 0.925, d / 2 + 0.02);
    box(g, w + 0.04, 0.46, 0.06, M.white, 0, 1.22, 0.03);
    const screen = label(g, 0.46, 0.27, -w / 2 + 0.33, 1.24, 0.062);
    screen.material.transparent = false;
    screen.material.map = adTex(productById.get(items[0])?.name ?? '', color); screen.material.needsUpdate = true;
    const side = label(g, 0.36, 0.07, w / 2 - 0.12, 1.24, 0.062, false);
    side.rotation.z = Math.PI / 2;
    side.material.map = letterTex('GARMIN', '#141518', null, 700); side.material.needsUpdate = true;
    items.forEach((id, k) => {
      const lx = -0.1 + (k - (items.length - 1) / 2) * 0.36;
      place(g, id, lx + 0.1, 0.99, 0.3, 0.95);
      tag(g, id, lx + 0.1, 1.0, d - 0.01, 0.13, -1.15);
    });
    collide(g, -w / 2 - 0.02, w / 2 + 0.02, 0, d + 0.04, color);
    void inset;
  }

  // ── cash desk + lit GARMIN wall ──────────────────────
  {
    const { x, z, w, d } = COUNTER;
    box(root, w, 1.02, d, M.black, x, 0.51, z);
    box(root, w + 0.1, 0.04, d + 0.04, std('#0c0d0f', 0.12, 0.3), x - 0.04, 1.04, z);
    const term = mesh(root, new RoundedBoxGeometry(0.08, 0.15, 0.04, 2, 0.01), M.blackMatte, x - 0.1, 1.13, z + 0.5);
    term.rotation.z = 0.4;
    box(root, 0.12, 0.17, 0.01, std('#ffffff', 0.6, 0, { emissive: '#ffffff', emissiveIntensity: 0.2 }), x - 0.15, 1.15, z + 1.1);
    box(root, 0.25, 0.12, 0.2, M.blackMatte, x + 0.05, 1.12, z - 1.0);
    colliders.push({ minX: x - w / 2, maxX: x + w / 2 + 0.05, minZ: z - d / 2, maxZ: z + d / 2 });
    mapRects.push({ minX: x - w / 2, maxX: x + w / 2, minZ: z - d / 2, maxZ: z + d / 2, color: '#16a3ff' });
    mapLabels.push({ x: x - 1.05, z, text: () => t('map.checkout') });
    // staff stays behind the desk: block the gap
    colliders.push({ minX: x, maxX: maxX, minZ: z - d / 2 - 0.4, maxZ: z - d / 2 + 0.05 });
    colliders.push({ minX: x, maxX: maxX, minZ: z + d / 2 - 0.05, maxZ: z + d / 2 + 0.3 });
    const hit = mesh(root, new THREE.BoxGeometry(w + 0.2, 1.5, d), new THREE.MeshBasicMaterial({ visible: false }), x, 0.75, z, false);
    hit.userData.counter = true; pickables.push(hit);
    const st = stool(); st.position.set(2.15, 0, -2.35); root.add(st);
    colliders.push({ minX: 1.95, maxX: 2.35, minZ: -2.55, maxZ: -2.15 });

    // back wall: black band, lit letters, oak shelving with blue backlight
    box(root, 0.03, H, 4.6, M.blackMatte, maxX - 0.015, H / 2, z, false);
    const g = fixture(maxX - 0.03, z, -Math.PI / 2);
    const uw = 3.8, cols = 4, cw = uw / cols, ud = 0.38;
    box(g, uw, 0.75, ud, M.wood, 0, 0.375, ud / 2);
    for (let c = 1; c < cols; c++) box(g, 0.01, 0.7, 0.005, std('#a88658'), -uw / 2 + c * cw, 0.375, ud + 0.001, false);
    for (const y of [0.78, 1.28, 1.78, 2.28]) box(g, uw, 0.04, ud, M.wood, 0, y, ud / 2);
    for (let c = 0; c <= cols; c++) box(g, 0.04, 1.54, ud, M.wood, -uw / 2 + c * cw, 1.53, ud / 2);
    mesh(g, new THREE.PlaneGeometry(uw, 1.5), M.coolBack, 0, 1.53, 0.005, false);
    for (let c = 0; c < cols; c++) for (const y of [0.8, 1.3, 1.8]) {
      const cx = -uw / 2 + cw * (c + 0.5);
      if ((c + y * 2) % 3 < 1) boxRow(g, cx - cw / 2 + 0.08, cx + cw / 2 - 0.08, y, 0.25, 1, c);
      else box(g, 0.2, 0.18, 0.16, std(['#1f4fa8', '#e9ecef', '#2a2c30'][c % 3], 0.6), cx, y + 0.1, 0.18);
    }
    const word = label(g, 2.9, 0.54, 0, 2.78, 0.02);
    word.material.map = letterTex('GARMIN', '#ffffff', null, 600); word.material.needsUpdate = true;
    g.add(garland(new THREE.Vector3(-1.9, 2.42, 0.3), new THREE.Vector3(1.9, 2.42, 0.3), 0.2, 40));
    spot(2.0, -0.8, 3.6, -0.8, 18, 0.8);
  }

  // ── Christmas tree near the door ─────────────────────
  {
    const tr = tree(); tr.position.set(3.4, 0, 2.2); root.add(tr);
    colliders.push({ minX: 2.9, maxX: 3.9, minZ: 1.7, maxZ: 2.7 });
    mapRects.push({ minX: 3.0, maxX: 3.8, minZ: 1.8, maxZ: 2.6, color: '#2f5d34' });
  }
  onProgress?.(0.85);

  // ── lighting ─────────────────────────────────────────
  scene.add(new THREE.HemisphereLight('#ffffff', '#b9ae9b', 0.9));
  const key = new THREE.DirectionalLight('#fffaf2', 0.7);
  key.position.set(1.5, 6, 2.5); key.target.position.set(0, 0, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -5.5, right: 5.5, top: 6, bottom: -6, near: 1, far: 14 });
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);
  spot(0, 0.5, 0, 0.5, 10, 0.9);

  return {
    root, colliders, pickables, slots, spinners, mapRects, mapLabels,
    relabel: () => relabelers.forEach((fn) => fn()),
  };
}

function adTex(name, color) {
  return canvasTex(512, 300, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, w, h);
    grd.addColorStop(0, '#0d1b2a'); grd.addColorStop(1, color);
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineWidth = 14;
    g.beginPath(); g.arc(w * 0.73, h * 0.5, 82, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#fff'; g.font = `700 46px ${FONT}`;
    g.fillText(name.toUpperCase(), 28, h - 40);
  });
}
