import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { CATEGORIES, productById } from './catalog.js';
import { buildProduct, mergeByMaterial } from './models.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { unCullPhotos } from './photos.js';
import { priceTagAtlas, drawPriceTag, TAG, canvasTex, FONT_BODY } from './textures.js';
import { posterArt, plankFloorTex, zebraTex, duskTex, exitTex, qrCardTex, brandTex, carton, bannerTex } from './art.js';
import { boxType, singleBox, stack, stackWidth, packBoxes } from './packaging.js';
import * as D from './decor.js';
import { catName, fmt, t } from './i18n.js';

// Room rebuilt from photos of the real shop, 9.8 m deep by 7.6 m wide. Seen from above, north up:
//
//   north  4 empty cabinets (STRIKER, GPSMAP, Montana, Approach) · 4 display counters · zebra blinds · tree
//   east   cash desk, oak shelving under the lit GARMIN letters, tree
//   south  5 empty watch cabinets (Forerunner, fēnix, Cirqa, MARQ, Venu) · mirror pier · marine cabinet
//   west   window counter · glass entrance · TANITA pier with bike · Fenix counter
//
// Which product sits where is all in LAYOUT. Every product needs one spot.

// [id, { look overrides }] puts the same product out in another colour.
const c = (strap, cas, accent, bezel) => ({ strap, ...(cas && { case: cas, bezel: bezel ?? cas }), ...(accent && { accent }) });

export const LAYOUT = {
  // Seven display pieces per counter (front, back, front, back …) and the
  // boxes behind the glass underneath.
  counters: {
    fenix: {
      poster: 'fenix', label: 'running',
      items: [['fr170', c('#eef0f2')], 'fr265', 'fr965', ['fr165', c('#c9dd3a', '#c9dd3a', '#c9dd3a')], ['fr570', c('#f0efe9')], ['fr55', c('#f2c9cf', '#f2c9cf', '#ff7a5c')], ['fr970', c('#f3f3f1', '#e6e8ea', '#ffd9ec')]],
      drawer: [['fr170'], ['fr165', c('#d9482f', '#d9482f', '#ffb07a')], ['fr170', c('#1f7f86', '#1f7f86', '#ffa07a')], ['fr265', c('#9aa0a8', '#6f747b', '#ff9a7a')], ['fr170', c('#4b4c33', '#4b4c33', '#f0e04a')], ['fr70'], ['fr70', c('#eef0f2', '#dfe3e7', '#e8e8ff')]],
    },
    straps: { drawer: ['#1f2a52', '#1f2a52', '#2a3a6a', '#1f2a52', '#1f2a52', '#c9bfa6', '#d98a94'].map((s) => ['quickfit22', { strap: s }]) },
    enduro: {
      poster: 'enduro', label: 'adventure',
      items: [['instinct3', c('#2f5a4a', '#24443a', '#cfe8d8')], ['va6', c('#f0c3ae', '#e8b39c')], 'enduro3', ['tactix8', c('#1b1c1f', '#1b1c1f', '#e8e8e8')], ['epixpro', c('#26282c', '#4a3330', '#e8e8e8')], ['venu3', c('#f3efe6', '#d8b98a', '#e0a860')], ['fenixE', c('#22252b', '#2c3038', '#9fc0ff')]],
      drawer: [...[c('#f0eee6', '#d9d2c2'), c('#f0eee6', '#cfa9a0'), c('#1f4a3c', '#1b3a30', '#5ad0a0'), c('#f0b898', '#e0a080'), c('#26283a', '#26283a', '#9fb0ff')].map((o) => ['va6', o]), ['approachs70'], ['indexs2']],
    },
    screen: {
      poster: 'screen', label: 'lifestyle',
      items: [['approachs12', c('#3a4048')], ['lily2', c('#b8733c')], ['vivomove', c('#6e2f3a', '#d9a39a')], ['venusq2'], ['instinct3s', c('#eef0f2', '#eef0f2', '#8fb8ff')], ['approachs44', c('#2c6a72', '#2c5a62')], ['venux1']],
      drawer: [['*', { kind: 'phones', name: 'Headphones' }], ['approachr10', { size: [0.2, 0.18, 0.12] }], ['tread2', { size: [0.18, 0.15, 0.1] }]],
    },
    handheld: {
      poster: 'hiker', label: 'outdoor',
      items: ['gpsmap67', 'etrex32', 'gpsmap67', 'gpsmap67i', 'gpsmap67', ['etrex32', { body: '#2a2c30', trim: '#c9a93a' }], 'messengerplus'],
      drawer: [['hrm200'], ['inreachmini2'], ['edge1050'], ['edge850'], ['edge550'], ['edge130'], ['varia']],
    },
    window: {
      poster: 'infinity', label: 'adventure',
      items: [['fenix8-47', c('#eeeadf', '#d8d2c4', '#e8d27a')], ['fenix8-51', c('#5a5d62')], ['fenix8-47', c('#8f949b', '#9a9ea4', '#6fb0ff')], ['epixpro', c('#c9d83a', '#9aa08a')], ['fenix8-47', c('#8f949b', '#6f7378', '#ff8a7a')], ['tactix8', c('#26282c')], ['fenix8-51', c('#f08a1f', '#e6e8ea')]],
      drawer: ['#2c3a66', '#26345e', '#34457a', '#2c4a8a', '#c4b896', '#bdb08c', '#c8606a'].map((s) => ['quickfit22', { strap: s }]),
    },
  },
  // Tall glass cabinets, one product line each under its lit banner, left → right
  // as you face them: watches on the right as you come in, the rest opposite.
  logos: { south: ['Forerunner', 'fēnix', 'Cirqa', 'MARQ', 'Venu'], north: ['STRIKER', 'GPSMAP', 'Montana', 'Approach'] },
  // What stands in each cabinet: display units on the top three shelves (top
  // first), then the boxed stock on the bottom shelf and the cabinet floor.
  // Every cabinet is full: other colourways of a product show its other photos.
  cabinets: {
    'Forerunner': {
      shelves: [
        ['fr970', ['fr970', { photo: 'fr970--0' }], 'fr965', ['fr965', { photo: 'fr965--0' }], 'fr570'],
        [['fr570', { photo: 'fr570--42' }], 'fr265', ['fr265', { photo: 'fr265--s' }], 'fr165', ['fr165', { photo: 'fr165--1' }]],
        ['fr170', ['fr170', { photo: 'fr170--1' }], 'fr70', ['fr70', { photo: 'fr70--3' }], 'fr55'],
      ],
      boxes: ['fr970', 'fr965', 'fr570', 'fr265', 'fr165', 'fr170', 'fr70', 'fr55'],
    },
    'fēnix': {
      shelves: [
        ['fenix9pro47', ['fenix9pro47', { photo: 'fenix9pro47--i' }], 'fenix9-51', 'fenix9pro43', 'fenix8-43'],
        ['fenix8-51', ['fenix8-51', { photo: 'fenix8-51--11' }], 'fenix8-47', ['fenix8-47', { photo: 'fenix8-47--21' }], 'fenixE'],
        ['enduro3', 'epixpro', 'tactix8', 'instinct3', 'instinct3s'],
      ],
      boxes: ['fenix9pro47', 'fenix9-51', 'fenix9pro43', 'fenix8-51', 'fenix8-47', 'fenixE'],
    },
    'Cirqa': {
      shelves: [
        ['cirqa', ['cirqa', { photo: 'cirqa--1' }], ['cirqa', { photo: 'cirqa--2' }], 'cirqa'],
        [['cirqa', { photo: 'cirqa--1' }], ['cirqa', { photo: 'cirqa--2' }], 'cirqa', ['cirqa', { photo: 'cirqa--1' }]],
        ['vivosmart5', 'hrm600', 'hrm200', 'vivosmart5'],
      ],
      boxes: ['cirqa', 'vivosmart5', 'hrm600', 'hrm200'],
    },
    'MARQ': {
      shelves: [
        ['marq-athlete', 'marq-adventurer', 'marq-aviator', 'marq-golfer'],
        ['marq-carbon', 'marq-damascus', 'marq-golfer-carbon'],
        ['marq-golfer', 'marq-aviator', 'marq-adventurer', 'marq-athlete'],
      ],
      boxes: ['marq-athlete', 'marq-adventurer', 'marq-aviator', 'marq-golfer', 'marq-carbon'],
    },
    'Venu': {
      shelves: [
        ['venu4', 'venu4s', 'venux1', ['venux1', { photo: 'venux1--9' }], 'venu3'],
        [['venu3', { photo: 'venu3--s' }], ['venu3', { photo: 'venu3--0' }], 'va6', ['va6', { photo: 'va6--2' }], ['va6', { photo: 'va6--3' }]],
        ['venusq2', ['venusq2', { photo: 'venusq2--1' }], 'lily2', ['lily2', { photo: 'lily2--1' }], 'vivomove'],
      ],
      boxes: ['venu4', 'venux1', 'venu3', 'va6', 'venusq2', 'lily2', 'vivomove'],
    },
    'STRIKER': {
      shelves: [
        ['striker9', 'striker', 'striker9'],
        ['striker', 'striker9', 'striker'],
        ['striker4', 'strikercast', 'striker4', 'strikercast'],
      ],
      boxes: ['striker9', 'striker', 'striker4', 'strikercast'],
    },
    'GPSMAP': {
      shelves: [
        ['gpsmaph1i', 'gpsmaph1', 'gpsmaph1i', 'gpsmaph1'],
        ['gpsmap67', 'gpsmap67i', 'gpsmap67', 'gpsmap67i'],
        ['etrex32', 'inreachmini2', 'messengerplus', 'etrex32'],
      ],
      boxes: ['gpsmaph1i', 'gpsmaph1', 'gpsmap67', 'gpsmap67i', 'etrex32'],
    },
    'Montana': {
      shelves: [
        ['montana760i', 'montana710', 'montana760i', 'montana710'],
        ['montana710', 'montana760i', 'montana710', 'montana760i'],
        ['montana760i', 'montana710', 'montana760i', 'montana710'],
      ],
      boxes: ['montana760i', 'montana710'],
    },
    'Approach': {
      shelves: [
        ['approachs70', ['approachs70', { photo: 'approachs70--42' }], 'approachs44', ['approachs44', { photo: 'approachs44--1' }]],
        ['approachs12', 'approachs70', 'approachs44', 'approachs12'],
        ['approachr10', ['approachs70', { photo: 'approachs70--42' }], 'approachr10', ['approachs44', { photo: 'approachs44--1' }]],
      ],
      boxes: ['approachs70', 'approachs44', 'approachs12', 'approachr10'],
    },
  },
  marine: 'striker', bike: 'neobike', hrm: 'hrm600', tablet: 'tread2',
};

function glassTex() {
  return canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = 'rgba(214,226,240,.035)'; g.fillRect(0, 0, w, h);
    for (const [x, b, a] of [[40, 34, 0.07], [92, 12, 0.05], [190, 46, 0.045]]) { // diagonal sheen
      g.fillStyle = `rgba(236,242,255,${a})`; g.beginPath(); g.moveTo(x + 120, 0); g.lineTo(x + b + 120, 0); g.lineTo(x + b - 90, h); g.lineTo(x - 90, h); g.fill();
    }
  });
}

const HALF = 3.8, EAST = 6.0; // the back wall sits further out than the others
// the cash desk block was laid out against the old room; it moves as one
const EX = 2.2, EZ = 1.7;
export const BOUNDS = { minX: -HALF, maxX: EAST, minZ: -HALF, maxZ: HALF, height: 3.3 };
export const SPAWN = { x: -2.35, z: 1.35, yaw: -1.2 };
// where the assistant stands, and the doorway they greet visitors from
export const SELLER = { x: 2.22 + EX, z: -0.42 + EZ, yaw: -1.25 };
export const DOOR = { x: -HALF, z: 1.475, outside: -5.35 };
const DESK = { x0: 0.96, x1: 1.6, z0: -3.8, z1: 0.45 }; // in the desk block's own frame
export const COUNTER = { approach: new THREE.Vector2(0.35 + EX, -0.75 + EZ) };

const catColor = Object.fromEntries(CATEGORIES.map((k) => [k.id, k.color]));
const std = D.std;

const M = {
  grey: std('#b4b2ba', 0.92), lilac: std('#a5a3ae', 0.92), midGrey: std('#8c8b8e', 0.95),
  charcoal: std('#50505d', 0.9), slate: std('#434e56', 0.55, 0.1), slateEdge: std('#20272c', 0.6),
  black: std('#111214', 0.32, 0.2), blackMatte: std('#202126', 0.75), sheen: std('#25272d', 0.42),
  frame: std('#565a63', 0.45, 0.3), white: std('#f1efe9', 0.28), offWhite: std('#e7e6e2', 0.6), ceiling: std('#efeff2', 0.95),
  oak: std('#b8966a', 0.6), oakPale: std('#cdb491', 0.6), inner: std('#d6cbc2', 0.75), steel: std('#c9ccd0', 0.22, 0.9),
  glow: std('#8f8ce8', 0.9, 0, '#8c8cff', 0.62), glowWarm: std('#b9b9ee', 0.9, 0, '#b4b6ff', 0.6), blueBack: std('#6b77b2', 0.9, 0, '#46529c', 0.46),
  greenEdge: std('#3fa796', 0.15, 0.1, '#2c9c88', 0.45),
  // unlit glass with soft painted reflections: lit transparent panes cost too much
  glass: new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, map: glassTex() }),
  shelfGlass: new THREE.MeshBasicMaterial({ color: '#a9cfc9', transparent: true, opacity: 0.24, depthWrite: false }),
  led: new THREE.MeshBasicMaterial({ color: '#f3f2ff', toneMapped: false }),
  lamp: new THREE.MeshBasicMaterial({ color: '#fff8ea', toneMapped: false }),
};

export function buildStore(scene, { onProgress, quality = 'high' } = {}) {
  const colliders = [], pickables = [], slots = new Map(), relabelers = [];
  const cabDoors = []; // glass cabinet doors that open (E / tap)
  const mapRects = [], mapLabels = [];
  const root = new THREE.Group();
  scene.add(root);
  const H = BOUNDS.height;
  let leaf; // the entrance door

  // ── helpers ──────────────────────────────────────────
  // A fixture's local +z points into the room, +x to the shopper's right, and
  // z = 0 sits on the wall.
  const fixture = (x, z, ry) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.rotation.y = ry;
    root.add(g); g.updateMatrixWorld(true);
    return g;
  };
  const north = (x) => fixture(x, -HALF, 0), east = (z) => fixture(EAST, z, -Math.PI / 2);
  const south = (x) => fixture(x, HALF, Math.PI), west = (z, x = -HALF) => fixture(x, z, Math.PI / 2);
  const toWorld = (g, lx, lz) => new THREE.Vector3(lx, 0, lz).applyMatrix4(g.matrixWorld);
  const collide = (g, x0, x1, z0, z1, color) => {
    const pts = [[x0, z0], [x1, z1]].map(([x, z]) => toWorld(g, x, z));
    const r = { minX: Math.min(pts[0].x, pts[1].x), maxX: Math.max(pts[0].x, pts[1].x), minZ: Math.min(pts[0].z, pts[1].z), maxZ: Math.max(pts[0].z, pts[1].z) };
    colliders.push(r);
    if (color) mapRects.push({ ...r, color });
    return r;
  };
  const mesh = (parent, geo, mat, x = 0, y = 0, z = 0, shadow = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m); return m;
  };
  const box = (parent, w, h, d, mat, x, y, z, shadow = true) => mesh(parent, new THREE.BoxGeometry(w, h, d), mat, x, y, z, shadow);
  // box given by its extents – easier to read against a floor plan
  const slab = (parent, x0, x1, y0, y1, z0, z1, mat, shadow = true) => box(parent, x1 - x0, y1 - y0, z1 - z0, mat, (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, shadow);
  const plane = (parent, w, h, mat, x, y, z) => mesh(parent, new THREE.PlaneGeometry(w, h), mat, x, y, z, false);
  const prop = (parent, obj, x, y, z, ry = 0, s = 1) => { obj.position.set(x, y, z); obj.rotation.y += ry; obj.scale.multiplyScalar(s); parent.add(obj); return obj; };
  const bolt = (parent, x, y, z, r = 0.012, d = 0.015, mat = M.steel) => { const b = mesh(parent, new THREE.CylinderGeometry(r, r, d, 18), mat, x, y, z, false); b.rotation.x = Math.PI / 2; return b; };
  const prism = (parent, pts, d, mat, z) => {
    const s = new THREE.Shape(); pts.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y));
    return mesh(parent, new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }), mat, 0, 0, z);
  };
  const relabel = (m, make) => {
    m.userData.live = true;
    const apply = () => { const old = m.material.map; m.material.map = make(); m.material.needsUpdate = true; old?.dispose(); };
    apply(); relabelers.push(apply);
  };
  const spec = (e) => (Array.isArray(e) ? [e[0], e[1] ?? {}] : [e, {}]);

  // ── products ─────────────────────────────────────────
  let seed = 0;
  const addSlot = (g, id, slot, lx, lz) => {
    const a = toWorld(g, lx, lz);
    if (!slots.has(id)) slots.set(id, []);
    slots.get(id).push({ ...slot, approach: new THREE.Vector2(a.x, a.z) });
  };
  const place = (g, entry, x, y, z, { reach = 0.95, slot = true, s = 1, ry = 0 } = {}) => {
    const [id, look] = spec(entry), p = productById.get(id);
    if (!p) { console.warn('[layout] unknown product', id); return null; }
    const obj = buildProduct({ ...p, look: { ...p.look, ...look } }, seed++);
    obj.position.set(x, y, z); obj.rotation.y = ry; obj.scale.multiplyScalar(s);
    g.add(obj); pickables.push(obj);
    if (slot) addSlot(g, id, { obj }, x, z + reach);
    return obj;
  };
  // Boxed stock: every box on the shelves can be picked up too.
  const boxes = (g, id, type, opts, reach = 1.0) => {
    const pid = productById.has(id) ? id : undefined;
    const inst = stack(type, { ...opts, pid });
    g.add(inst);
    if (pid) {
      pickables.push(inst);
      const ctr = inst.userData.center.clone();
      addSlot(g, pid, { obj: inst, make: () => singleBox(type, pid), at: ctr.clone().applyMatrix4(g.matrixWorld), quat: g.quaternion.clone() }, ctr.x, opts.z + reach);
    }
    return inst;
  };
  const target = (g, pid, w, h, d, x, y, z) => { const m = box(g, w, h, d, new THREE.MeshBasicMaterial({ visible: false }), x, y, z, false); m.userData.pid = pid; pickables.push(m); };
  // Price tags all share one picture (see priceTagAtlas): each gets a cell, and
  // a change of language redraws the cells in place.
  const tags = [], tagMat = new THREE.MeshStandardMaterial({ roughness: 0.5 });
  const tag = (g, entry, x, y, z, w, tilt) => {
    const p = productById.get(spec(entry)[0]);
    if (!p) return;
    const geo = new THREE.PlaneGeometry(w, w * 0.5625);
    const m = mesh(g, geo, tagMat, x, y, z, false);
    m.rotation.x = tilt;
    tags.push({ p, geo });
  };
  const finishTags = () => {
    const tex = priceTagAtlas(tags.length), W = tex.image.width, Hh = tex.image.height;
    tagMat.map = tex;
    tags.forEach(({ geo }, i) => {
      const u0 = ((i % TAG.cols) * TAG.w + 1) / W, u1 = ((i % TAG.cols + 1) * TAG.w - 1) / W;
      const v1 = 1 - (Math.floor(i / TAG.cols) * TAG.h + 1) / Hh, v0 = 1 - ((Math.floor(i / TAG.cols) + 1) * TAG.h - 1) / Hh;
      geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array([u0, v1, u1, v1, u0, v0, u1, v0]), 2));
    });
    const draw = () => tags.forEach(({ p }, i) => drawPriceTag(tex, i, p, p.name, fmt(p.price), p.old ? fmt(p.old) : '', t('sum')));
    draw(); relabelers.push(draw);
  };

  // ── shell ────────────────────────────────────────────
  {
    const W = HALF * 2, L = HALF + EAST, mid = (EAST - HALF) / 2, wood = plankFloorTex(W);
    wood.repeat.set(L / 2.4, W / 2.4);
    const floor = plane(root, L, W, new THREE.MeshStandardMaterial({ map: wood, color: '#b8b1a4', roughness: 0.36 }), mid, 0, 0); floor.rotation.x = -Math.PI / 2;
    const ceil = plane(root, L, W, M.ceiling, mid, H, 0); ceil.rotation.x = Math.PI / 2;
    slab(root, -HALF, EAST, 0, H, -HALF - 0.1, -HALF, M.charcoal, false);             // north
    slab(root, EAST, EAST + 0.1, 0, H, -HALF, HALF, M.blackMatte, false);             // east, behind the desk
    slab(root, -HALF, EAST, 0, H, HALF, HALF + 0.1, M.grey, false);                   // south
    slab(root, -HALF - 0.1, -HALF, 0, H, -HALF, 0.42, M.charcoal, false);             // west, beyond the entrance
    // black bulkheads that frame the white ceiling
    slab(root, -HALF, EAST, 2.92, H, -HALF, -HALF + 0.42, M.blackMatte, false);
    slab(root, 2.7, EAST, 2.78, H, HALF - 0.75, HALF, M.blackMatte, false); // starts 5 cm before the mirror pier so their faces never coincide
    slab(root, -HALF, 2.7, 3.22, H, HALF - 0.75, HALF, M.blackMatte, false);
    slab(root, -HALF, -HALF + 0.35, 2.98, H, 0.4, HALF, M.blackMatte, false);
    slab(root, -HALF, -HALF + 0.42, 2.92, H, -HALF, -1.5, M.blackMatte, false);
    // white skirting
    slab(root, EAST - 0.015, EAST, 0, 0.1, 0.7, HALF, M.blackMatte, false);
    slab(root, 2.75, EAST, 0, 0.1, HALF - 0.015, HALF, M.offWhite, false);
    // recessed twin downlights
    for (const [x, z] of [[-2.2, -1], [-0.4, -1], [-2.2, 0.9], [-0.4, 0.9], [1.6, -1], [1.6, 0.9], [4.8, -0.9], [4.8, 1.6], [4.6, 2.9]]) {
      box(root, 0.2, 0.006, 0.1, M.offWhite, x, H - 0.003, z, false);
      for (const s of [-1, 1]) { const d = mesh(root, new THREE.CircleGeometry(0.034, 20), M.lamp, x + s * 0.045, H - 0.007, z, false); d.rotation.x = Math.PI / 2; }
    }
  }
  // black track rail with cylinder heads
  const trackY = H - 0.02;
  for (const [x0, x1, z0, z1] of [[-2.6, 5.15, -2.2, -2.2], [5.15, 5.15, -2.2, 2.3], [-2.6, 5.15, 2.3, 2.3], [-2.6, -2.6, -2.2, 2.3]]) slab(root, x0 - 0.018, x1 + 0.018, trackY - 0.018, H, z0 - 0.018, z1 + 0.018, M.black, false);
  const head = (x, z, tx, ty, tz) => {
    const g = new THREE.Group(); g.position.set(x, trackY - 0.13, z); root.add(g);
    const a = new THREE.Group(); g.add(a); a.lookAt(new THREE.Vector3(tx - x, ty - trackY + 0.13, tz - z));
    const b = mesh(a, new THREE.CylinderGeometry(0.042, 0.042, 0.17, 24), M.black, 0, 0, 0, false); b.rotation.x = Math.PI / 2;
    mesh(a, new THREE.CircleGeometry(0.034, 22), M.lamp, 0, 0, 0.0855, false);
    slab(g, -0.012, 0.012, 0, 0.12, -0.012, 0.012, M.black, false);
  };
  const spot = (x, z, tx, ty, tz, intensity = 12, angle = 0.62, color = '#fff3e2') => {
    const l = new THREE.SpotLight(color, intensity, 7, angle, 0.75, 1.5);
    l.position.set(x, trackY - 0.15, z); l.target.position.set(tx, ty, tz); scene.add(l, l.target);
    head(x, z, tx, ty, tz);
  };
  onProgress?.(0.15);

  // ── display counter (five in the shop, one design) ───
  const CW = 0.94, CD = 0.5;
  const rampY = (z) => 0.985 + (0.58 - z) * 0.18; // top of the sloping white platform
  function counter(g, def, mapColor) {
    const hw = CW / 2;
    // cabinet with the slanted door seam
    slab(g, -hw, hw, 0.02, 0.665, 0, CD, M.slate);
    slab(g, -hw + 0.01, hw - 0.01, 0, 0.02, 0.02, CD - 0.03, M.slateEdge, false);
    slab(g, -hw, hw, 0.658, 0.664, CD, CD + 0.002, M.slateEdge, false);
    const seam = box(g, 0.005, 0.67, 0.002, M.slateEdge, 0.22, 0.335, CD + 0.001, false); seam.rotation.z = -0.335;
    bolt(g, 0.385, 0.36, CD + 0.006); bolt(g, 0.385, 0.36, CD + 0.014, 0.005, 0.002, M.black);
    // glass drawer
    slab(g, -hw, hw, 0.665, 0.672, 0, CD, M.slateEdge, false); slab(g, -hw, hw, 0.905, 0.922, 0, CD + 0.008, M.slate);
    slab(g, -hw, hw, 0.67, 0.905, 0, 0.02, M.slateEdge, false); slab(g, -hw, -hw + 0.012, 0.67, 0.905, 0, CD - 0.02, M.slateEdge, false);
    prism(g, [[0.4, 0.905], [0.3, 0.67], [hw, 0.67], [hw, 0.905]], CD - 0.03, M.slate, 0.03);
    prism(g, [[-hw + 0.004, 0.672], [0.3, 0.672], [0.4, 0.904], [-hw + 0.004, 0.904]], 0.004, M.glass, CD - 0.002);
    slab(g, -hw, 0.4, 0.9, 0.905, CD - 0.004, CD + 0.003, M.greenEdge, false); slab(g, -hw, -hw + 0.005, 0.67, 0.905, CD - 0.004, CD + 0.003, M.greenEdge, false); slab(g, -hw, 0.3, 0.67, 0.674, CD - 0.004, CD + 0.003, M.greenEdge, false);
    bolt(g, 0, 0.882, CD + 0.02, 0.019, 0.04); bolt(g, 0, 0.882, CD + 0.042, 0.008, 0.003, M.black);
    for (const x of [-0.22, 0.17]) { slab(g, x - 0.03, x + 0.03, 0.664, 0.676, CD, CD + 0.014, M.steel, false); bolt(g, x, 0.688, CD + 0.005, 0.015, 0.012); }
    // boxes inside, spread over the drawer width
    const types = def.drawer.map(([id, over]) => [id, boxType(id, { size: { quickfit22: [0.083, 0.155, 0.06], hrm200: [0.083, 0.125, 0.06] }[id] ?? [0.086, 0.15, 0.07], ...over })]);
    const total = types.reduce((s, [, ty]) => s + ty.w, 0), gap = Math.min(0.02, (0.73 - total) / (types.length - 1));
    let x = -hw + 0.03 + (0.73 - total - gap * (types.length - 1)) * 0.5;
    types.forEach(([id, ty], i) => { boxes(g, id, ty, { x0: x, y: 0.673, z: CD - 0.07 - (i % 3) * 0.012, cols: 1, deep: 2 }); x += ty.w + gap; });
    // white platform: shallow front edge, sloping top with two black slots
    const ramp = new THREE.Shape(); [[0, 0.922], [0.58, 0.922], [0.58, 0.985], [0.42, rampY(0.42)], [0.06, rampY(0.06)], [0, rampY(0.06)]].forEach(([z, y], i) => ramp[i ? 'lineTo' : 'moveTo'](z, y));
    const body = mesh(g, new THREE.ExtrudeGeometry(ramp, { depth: CW + 0.008, bevelEnabled: false }), M.white); body.rotation.y = -Math.PI / 2; body.position.x = hw + 0.004;
    const onRamp = (w, d, mat, px, z, lift = 0.0015) => { const m = box(g, w, 0.002, d, mat, px, rampY(z) + lift, z, false); m.rotation.x = 0.178; return m; };
    const plate = onRamp(CW - 0.02, 0.15, M.offWhite, 0, 0.5); plate.castShadow = false;
    for (const sx of [-1, 1]) for (const z of [0.435, 0.563]) { const s = mesh(g, new THREE.CylinderGeometry(0.005, 0.005, 0.003, 10), M.steel, sx * (hw - 0.03), rampY(z) + 0.003, z, false); s.rotation.x = 0.178; }
    for (const z of [0.31, 0.17]) onRamp(CW - 0.08, 0.016, M.black, 0, z);
    // back board: white with the slanted slate panel and vertical wordmark
    if (def.poster === 'hiker') {
      prism(g, [[-hw, 1.07], [0.275, 1.07], [0.36, 1.57], [-hw, 1.57]], 0.03, M.white, 0);
      const s = new THREE.Shape(); [[-hw, 1.07], [0.275, 1.07], [0.36, 1.57], [-hw, 1.57]].forEach(([px, y], i) => s[i ? 'lineTo' : 'moveTo'](px, y));
      const geo = new THREE.ShapeGeometry(s), pos = geo.attributes.position, uv = geo.attributes.uv;
      for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + hw) / (hw + 0.36), (pos.getY(i) - 1.07) / 0.5);
      mesh(g, geo, new THREE.MeshStandardMaterial({ map: posterArt('hiker'), roughness: 0.45 }), 0, 0, 0.0315, false);
      prop(g, D.hygrometer(), -hw + 0.09, 1.52, 0.044);
    } else if (def.poster) prism(g, [[-hw, 1.07], [0.275, 1.07], [0.36, 1.57], [-hw, 1.57]], 0.03, M.white, 0);
    if (def.poster) {
      prism(g, [[0.275, 1.07], [hw, 1.07], [hw, 1.57], [0.36, 1.57]], 0.03, M.slate, 0);
      const word = plane(g, 0.33, 0.062, D.texMat('garminW', () => brandTex('GARMIN.', '#f6f6f4')), 0.415, 1.375, 0.0315); word.rotation.z = -Math.PI / 2;
      if (def.poster !== 'hiker') {
        const scr = def.poster === 'screen', pw = scr ? 0.5 : 0.46, ph = scr ? 0.28 : 0.315;
        slab(g, -0.08 - pw / 2 - 0.006, -0.08 + pw / 2 + 0.006, 1.365 - ph / 2 - 0.006, 1.365 + ph / 2 + 0.006, 0.03, 0.033, scr ? M.black : M.offWhite, false);
        plane(g, pw, ph, new THREE.MeshStandardMaterial({ map: posterArt(def.poster), roughness: scr ? 0.06 : 0.35 }), -0.08, 1.365, 0.0345);
      }
      def.items.forEach((item, i) => {
        const front = i % 2 === 0, px = -0.375 + i * 0.125, z = front ? 0.315 : 0.175;
        const o = place(g, item, px, rampY(z) - 0.002, z, { reach: 0.95 - (z - 0.3), ry: (i - 3) * -0.03 });
        if (!o) return;
        tag(g, item, px, rampY(0.5) + 0.004, 0.5, 0.108, -Math.PI / 2 + 0.178);
      });
    }
    return collide(g, -hw, hw, 0, 0.6, mapColor);
  }

  // ── north: dark shelves, counters, blinds ────────────
  {
    const n = north(0), P = 0.96, X = [2.04, 2.04 + P, 2.04 + 2 * P, 2.04 + 3 * P];
    // zebra blinds behind the counters, glossy black column where the logo row ends
    slab(n, 1.48, 1.55, 0, 2.92, 0, 0.06, M.sheen, false);
    const bh = 2.86;
    for (const [x0, x1] of [[1.57, 3.6], [3.64, EAST]]) plane(n, x1 - x0, bh, new THREE.MeshStandardMaterial({ map: zebraTex(14), roughness: 0.85 }), (x0 + x1) / 2, bh / 2 + 0.04, 0.004);
    slab(n, 1.55, EAST, 2.84, 2.93, 0, 0.12, M.blackMatte, false); slab(n, 3.6, 3.64, 0, 2.9, 0, 0.02, M.black, false);

    const CT = LAYOUT.counters;
    const strapG = north(X[0]); counter(strapG, CT.straps, catColor.accessories);
    const e = counter(north(X[1]), CT.enduro, catColor.adventure);
    counter(north(X[2]), CT.screen, catColor.lifestyle);
    counter(north(X[3]), CT.handheld, catColor.outdoor);
    const ly = e.maxZ + 0.28;
    mapLabels.push({ x: X[0], z: ly, text: () => catName('accessories') }, { x: X[1] + 0.1, z: ly + 0.36, text: () => catName('adventure') }, { x: X[2], z: ly, text: () => catName('lifestyle') }, { x: X[3], z: ly + 0.36, text: () => catName('outdoor') });

    // strap board: two rows on clips, rail between, acrylic case in front
    {
      const g = strapG, hw = CW / 2;
      slab(g, -hw, hw, 1.05, 1.57, 0, 0.03, M.slate); slab(g, -hw + 0.02, hw - 0.02, 1.275, 1.335, 0.03, 0.036, M.slateEdge, false);
      const set = new THREE.Group(), cols = ['#f2f2f0', '#c9ccd1', '#1d1f22', '#d8352c', '#1f8fe0', '#f07a1a', '#d3e21f'];
      cols.forEach((col, i) => {
        const x = -0.39 + i * 0.13, m = std(col, 0.75);
        const up = mesh(set, new RoundedBoxGeometry(0.03, 0.115, 0.007, 2, 0.003), m, x, 1.45, 0.047); up.rotation.x = 0.04;
        mesh(set, new RoundedBoxGeometry(0.036, 0.022, 0.009, 1, 0.003), m, x, 1.4, 0.048); box(set, 0.034, 0.02, 0.006, M.steel, x, 1.515, 0.047);
        mesh(set, new RoundedBoxGeometry(0.027, 0.2, 0.007, 2, 0.003), m, x, 1.155, 0.052); mesh(set, new RoundedBoxGeometry(0.034, 0.03, 0.008, 1, 0.003), m, x, 1.245, 0.048);
        for (let k = 0; k < 8; k++) box(set, 0.013, 0.005, 0.002, M.blackMatte, x, 1.075 + k * 0.018, 0.0563, false);
        for (const y of [1.465, 1.232]) mesh(set, new RoundedBoxGeometry(0.05, 0.01, 0.014, 1, 0.003), M.white, x, y, 0.054);
      });
      mergeByMaterial(set);
      set.traverse((o) => { if (o.isMesh) o.userData.pid = 'quickfit22'; });
      set.userData.pid = 'quickfit22'; g.add(set); pickables.push(set);
      addSlot(g, 'quickfit22', { obj: set, make: () => buildProduct(productById.get('quickfit22'), 1), at: toWorld(g, 0, 0.05).setY(1.3) }, 0, 1.25);
      slots.get('quickfit22').reverse();
      for (const [w, h, d, x, y, z] of [[0.8, 0.14, 0.004, 0, 1.12, 0.36], [0.8, 0.14, 0.004, 0, 1.12, 0.12], [0.004, 0.14, 0.24, -0.4, 1.12, 0.24], [0.004, 0.14, 0.24, 0.4, 1.12, 0.24], [0.8, 0.004, 0.24, 0, 1.19, 0.24]]) box(g, w, h, d, M.shelfGlass, x, y, z, false);
      slab(g, -0.4, 0.4, 1.05, 1.085, 0.13, 0.35, M.offWhite, false);
      tag(g, 'quickfit22', -0.3, rampY(0.5) + 0.004, 0.5, 0.12, -Math.PI / 2 + 0.178);
      place(g, LAYOUT.hrm, 0.12, 1.085, 0.24, { s: 0.75 });
      // open shapes get a solid, invisible target so aiming at a gap still counts
      target(g, LAYOUT.hrm, 0.22, 0.08, 0.16, 0.12, 1.12, 0.24); target(g, 'quickfit22', CW - 0.06, 0.48, 0.03, 0, 1.31, 0.03);
    }
    spot(2.5, -2.2, 2.5, 1.05, -3.5, 13, 0.7); spot(4.4, -2.2, 4.4, 1.05, -3.5, 13, 0.7);
  }
  onProgress?.(0.35);

  // ── west: Fenix counter in the dark recess ───────────
  {
    const r = counter(west(-2.32), LAYOUT.counters.fenix, catColor.running);
    mapLabels.push({ x: r.maxX + 0.5, z: -2.0, text: () => catName('running') });

    // continuous black shelves round the corner
    const w = west(-2.65), ys = [1.72, 2.12, 2.52];
    for (const y of ys) {
      slab(w, -1.15, 1.15, y - 0.022, y, 0, 0.27, M.black);
      for (const x of [-0.9, -0.1, 0.7]) slab(w, x, x + 0.03, y - 0.1, y - 0.022, 0.01, 0.12, M.black, false);
    }
    const dark = (name, size = [0.12, 0.17, 0.06], tone = '#17181b') => boxType('*', { kind: 'radar', name, size, tone });
    const put = (g, type, x, y, z = 0.14, ry = 0) => prop(g, singleBox(type), x, y + type.h / 2, z, ry);
    const navy = D.texMat('leicester', () => carton((g) => {
      g.fillStyle = '#1c3c9c'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; g.font = '600 34px "Barlow Condensed"'; ['HEIGHT', 'MEASURE'].forEach((s, i) => g.fillText(s, 24, 150 + i * 38));
      g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.moveTo(200, 30); g.lineTo(200, 220); g.moveTo(150, 60); g.lineTo(215, 60); g.stroke();
    }), { lit: true, transparent: false });
    // the two shelves you can see into carry products; boxes and props go on top
    ['edge1050', 'edge850', 'edge550', 'edge130', 'varia', 'inreachmini2', 'messengerplus'].forEach((id, i) => place(w, id, -0.93 + i * 0.3, ys[0], 0.13, { reach: 1.15 }));
    ['tread2', 'approachr10', 'hrm600', 'hrm200', 'edge1050', 'varia'].forEach((id, i) => place(w, id, -0.9 + i * 0.34, ys[1], 0.13, { reach: 1.15 }));
    box(w, 0.34, 0.34, 0.2, navy, -0.85, ys[2] + 0.17, 0.14); box(w, 0.3, 0.24, 0.2, navy, -0.4, ys[2] + 0.12, 0.13);
    prop(w, D.trailCam(), 0.0, ys[2], 0.15, 0.1); put(w, dark('6-pack analyser'), 0.3, ys[2]); put(w, boxType('striker', { size: [0.2, 0.2, 0.1] }), 0.62, ys[2], 0.13, -0.1);
    prop(w, D.thermalScope(), 0.95, ys[2], 0.13, 0.4);
    spot(-2.6, -1.3, -3.5, 1.1, -2.3, 10, 0.6);
  }

  // ── west: TANITA pier with scales, air conditioner, smart bike ─
  {
    const D0 = 0.35, g = west(-0.55, -HALF + D0);
    slab(g, -0.95, 0.95, 0, H, -D0, 0, M.lilac); slab(g, -0.965, 0.965, 0, 0.1, -D0, 0.015, M.offWhite, false);
    prop(g, D.airConditioner(1.1), 0.02, 2.62, 0);
    // dimensional logo on a clear acrylic backer
    const blue = std('#1a1fc0', 0.3, 0.05), acrylic = std('#c3c4d6', 0.12, 0, '#ffffff', 0.12), opt = { widen: 0.74, spacing: 0.015 };
    prop(g, D.letters('TANITA', 0.3, 0.004, acrylic, { ...opt, bevel: 0.032 }), 0, 2.17, 0.006);
    prop(g, D.letters('TANITA', 0.3, 0.018, blue, { ...opt, bevel: 0.012 }), 0, 2.17, 0.014);
    prop(g, D.letters('TANITA', 0.3, 0.004, std('#f2f3f8', 0.3), { ...opt, only: [2, 3] }), 0, 2.17, 0.033, 0, 1);
    slab(g, -0.76, 0.7, 0.24, 1.44, 0, 0.018, std('#63636e', 0.75));
    const shelf = (x0, x1, y) => { slab(g, x0, x1, y - 0.012, y, 0.02, 0.27, M.black); for (const x of [x0 + 0.18, (x0 + x1) / 2, x1 - 0.22]) slab(g, x, x + 0.03, y - 0.075, y - 0.012, 0.018, 0.09, M.black, false); };
    shelf(-0.69, 0.56, 1.36); shelf(-0.6, 0.46, 0.99);
    prop(g, D.bodyScale('graphite'), -0.42, 1.36, 0.14, 0.06); prop(g, D.bodyScale('gold'), 0.17, 1.36, 0.14); prop(g, D.bodyScale('glass'), -0.33, 0.99, 0.14); prop(g, D.bodyScale('brown'), 0.2, 0.99, 0.15);
    for (const [x, y] of [[-0.42, 0.62], [0.28, 0.6], [-0.48, 0.3], [-0.08, 0.28]]) { slab(g, x - 0.015, x + 0.015, y, y + 0.1, 0.018, 0.04, M.black, false); slab(g, x - 0.022, x + 0.022, y + 0.03, y + 0.06, 0.03, 0.085, M.black, false); }
    place(g, LAYOUT.bike, 0.12, 0, 0.52, { reach: 0.85 });
    collide(g, -0.95, 0.95, -D0, 0.02, '#a5a3ae'); collide(g, -0.6, 0.92, 0.24, 0.8, '#2b2d31');
    mapLabels.push({ x: -2.15, z: -0.55, text: () => catName('cycling') });
    spot(-2.6, -0.4, -3.4, 1.5, -0.5, 13, 0.75);
  }

  // ── west: entrance, window and the counter beside it ─
  {
    const g = west(0); // local x = −world z
    const F = M.frame, d0 = -0.06, d1 = 0.06;
    slab(g, -HALF, -3.18, 0, H, -0.1, 0.1, M.blackMatte);
    const post = (x, w = 0.07, h = 2.98) => slab(g, x - w / 2, x + w / 2, 0, h, d0, d1, F);
    post(-3.15, 0.08); post(-2.16, 0.1); post(-2.03, 0.07); post(-0.92, 0.07); post(-0.45, 0.08);
    for (const [x0, x1, y0, y1] of [[-3.15, -2.16, 2.3, 2.38], [-2.03, -0.45, 2.3, 2.38], [-3.15, -0.45, 2.9, 2.98], [-3.15, -2.16, 0, 0.1], [-0.92, -0.45, 0, 0.1], [-2.03, -0.92, 0, 0.02]]) slab(g, x0, x1, y0, y1, d0, d1, F);
    // door leaf: its own group, hinged beside the window counter so it can swing
    leaf = new THREE.Group(); leaf.position.x = -1.99; g.add(leaf);
    const lg = new THREE.Group(); lg.position.x = 1.99; leaf.add(lg);
    for (const [x0, x1, y0, y1] of [[-1.99, -1.89, 0.02, 2.29], [-1.06, -0.96, 0.02, 2.29], [-1.99, -0.96, 2.19, 2.29], [-1.99, -0.96, 0.02, 0.16]]) slab(lg, x0, x1, y0, y1, d0 + 0.015, d1 + 0.015, F, false);
    for (const s of [1, -1]) { const sl = (a, b, c, d, e, f) => slab(lg, a, b, c, d, Math.min(s * e, s * f) + 0.015, Math.max(s * e, s * f) + 0.015, M.black, false); sl(-1.045, -1.01, 1.0, 1.16, 0.06, 0.07); sl(-1.15, -1.02, 1.09, 1.112, 0.085, 0.105); sl(-1.04, -1.015, 1.09, 1.112, 0.065, 0.105); } // handles, both sides
    for (const [x0, x1, y0, y1] of [[-3.11, -2.21, 0.1, 2.3], [-3.11, -2.21, 2.38, 2.9], [-2.0, -0.49, 2.38, 2.9], [-0.88, -0.49, 0.1, 2.3]]) plane(g, x1 - x0, y1 - y0, M.glass, (x0 + x1) / 2, (y0 + y1) / 2, 0);
    plane(lg, 0.83, 2.03, M.glass, -1.475, 1.175, 0.015); plane(lg, 0.21, 0.297, M.offWhite, -1.35, 1.42, 0.02); plane(lg, 0.21, 0.297, M.offWhite, -1.35, 1.42, 0.01).rotation.y = Math.PI;
    mergeByMaterial(lg); leaf.traverse((o) => { o.userData.live = true; });
    const street = plane(g, 8, 5, new THREE.MeshBasicMaterial({ map: duskTex(), toneMapped: false, color: '#b9bccb' }), -1.8, 1.35, -2.2); street.castShadow = false;
    const pave = plane(g, 8, 2.2, std('#3a3a3e', 0.9), -1.8, -0.01, -1.1); pave.rotation.x = -Math.PI / 2;
    slab(g, -1.95, -1.0, 0, 0.012, 0.15, 0.85, std('#1b1c1e', 0.98), false);
    // exit sign, tinsel and snowflakes
    slab(g, -1.75, -1.23, 2.52, 2.76, 0.12, 0.15, M.offWhite, false); plane(g, 0.5, 0.215, new THREE.MeshBasicMaterial({ map: exitTex(), toneMapped: false }), -1.49, 2.64, 0.152); for (const x of [-1.7, -1.28]) slab(g, x, x + 0.006, 2.76, 2.95, 0.13, 0.136, M.steel, false);
    g.add(D.tinsel([[-3.1, 2.88, 0.12], [-2.9, 2.6, 0.14], [-2.65, 2.45, 0.15], [-2.4, 2.6, 0.14], [-2.18, 2.9, 0.12], [-2.0, 2.7, 0.14], [-1.75, 2.84, 0.1], [-1.2, 2.86, 0.1], [-0.95, 2.62, 0.13], [-0.7, 2.55, 0.13], [-0.48, 2.86, 0.1]], 0.055));
    for (const [x, y, r] of [[-2.95, 2.42, 0.07], [-2.68, 2.34, 0.075], [-2.42, 2.42, 0.07], [-2.66, 2.78, 0.07], [-0.8, 2.42, 0.06]]) prop(g, D.snowflake(r), x, y, 0.07);
    const r = counter(west(2.66, -HALF + 0.08), LAYOUT.counters.window, catColor.adventure);
    mapLabels.push({ x: r.maxX + 0.42, z: 2.35, text: () => 'fēnix' }, { x: -2.95, z: 1.35, text: () => t('map.entrance') });
    mapRects.push({ minX: -HALF - 0.08, maxX: -HALF + 0.06, minZ: 0.96, maxZ: 1.99, color: '#6fa8d8' });
    head(-2.6, 2.1, -3.5, 1.05, 2.6);
  }
  onProgress?.(0.55);

  // ── glass cabinets along the south wall ──────────────
  const hinge = (g, x, y, z, s) => { slab(g, x - 0.013, x + 0.013, y - 0.02, y + 0.02, z - 0.016, z, M.black, false); slab(g, Math.min(x, x + s * 0.055), Math.max(x, x + s * 0.055), y - 0.01, y + 0.01, z - 0.035, z - 0.02, M.steel, false); };
  function cabinet(g, cx, U, depth, top, back) {
    const hw = U / 2, base = 0.09;
    slab(g, cx - hw, cx + hw, 0, base, 0, depth, M.black); slab(g, cx - hw, cx + hw, top, top + 0.03, 0, depth, M.black);
    slab(g, cx - hw + 0.02, cx + hw - 0.02, top - 0.012, top, 0.01, depth - 0.03, M.inner, false);
    for (const s of [-1, 1]) { slab(g, cx + s * (hw - 0.01) - 0.01, cx + s * (hw - 0.01) + 0.01, base, top, 0, depth - 0.02, M.black); slab(g, cx + s * (hw - 0.024) - 0.005, cx + s * (hw - 0.024) + 0.005, base, top, 0.01, depth - 0.025, M.inner, false); }
    plane(g, U - 0.04, top - base, back, cx, (top + base) / 2, 0.012);
    slab(g, cx - hw + 0.02, cx + hw - 0.02, base, base + 0.015, 0.01, depth - 0.02, M.oakPale, false);
    for (const s of [-1, 1]) { // two doors, each on its own hinge at the outer edge so it can swing open
      const x0 = s < 0 ? cx - hw : cx + 0.002, x1 = s < 0 ? cx - 0.002 : cx + hw, f = 0.03, hx = s < 0 ? x0 : x1;
      const door = new THREE.Group(); door.position.set(hx, 0, depth); g.add(door);
      const leaf = new THREE.Group(); leaf.position.set(-hx, 0, -depth); door.add(leaf); // built in cabinet coordinates
      for (const [a, b, y0, y1] of [[x0, x0 + f, base, top], [x1 - f, x1, base, top], [x0, x1, top - f, top], [x0, x1, base, base + f]]) slab(leaf, a, b, y0, y1, depth - 0.012, depth + 0.012, M.black);
      const gl = plane(leaf, x1 - x0 - f * 2, top - base - f * 2, M.glass, (x0 + x1) / 2, (top + base) / 2, depth); gl.renderOrder = 3;
      for (const y of [0.35, 0.85, 1.4, 1.95]) if (y < top) hinge(leaf, hx + (s < 0 ? 0.045 : -0.045), y, depth - 0.012, -s);
      // slim steel bar handle by the meeting edge, on two stand-offs
      const xh = s < 0 ? x1 - 0.04 : x0 + 0.04;
      slab(leaf, xh - 0.006, xh + 0.006, 0.92, 1.32, depth + 0.032, depth + 0.044, M.steel, false);
      for (const y of [0.96, 1.28]) slab(leaf, xh - 0.004, xh + 0.004, y - 0.004, y + 0.004, depth + 0.012, depth + 0.032, M.steel, false);
      mergeByMaterial(door);
      door.userData.door = { sign: s, open: false };
      cabDoors.push(door); pickables.push(door);
    }
  }
  const led = (g, x, y0, y1, z) => { slab(g, x - 0.005, x + 0.005, y0, y1, z - 0.004, z + 0.004, M.led, false); };
  const glassShelf = (g, cx, w, y, depth) => { slab(g, cx - w / 2, cx + w / 2, y - 0.008, y, 0.02, depth - 0.05, M.shelfGlass, false); slab(g, cx - w / 2, cx + w / 2, y - 0.008, y, depth - 0.052, depth - 0.048, M.greenEdge, false); };
  // Stock one cabinet: display units spread over the top three shelves, boxes
  // filling the bottom shelf and, two deep, the cabinet floor.
  const BOX = { watch: [0.086, 0.15, 0.07], launch: [0.2, 0.18, 0.12], fish: [0.3, 0.24, 0.14] };
  const stock = (g, cx, U, depth, Y, def) => {
    if (!def) return;
    def.shelves.forEach((row, r) => row.forEach((entry, i) => {
      const pitch = Math.min(0.27, (U - 0.2) / row.length);
      place(g, entry, cx + (i - (row.length - 1) / 2) * pitch, Y[r], 0.26, { reach: 1.0 });
    }));
    const types = def.boxes.map((id) => [id, boxType(id, BOX[productById.get(id).look.kind] ? { size: BOX[productById.get(id).look.kind] } : {})]);
    for (const [y, deep] of [[Y[3], 1], [0.105, 2]]) {
      const row = []; let w = 0;
      for (let k = 0; w + types[k % types.length][1].w <= U - 0.16; k++) { const ty = types[k % types.length]; row.push(ty); w += ty[1].w + 0.012; }
      let x = cx - (w - 0.012) / 2;
      for (const [id, ty] of row) { boxes(g, id, ty, { x0: x, y, z: depth - 0.1, cols: 1, deep }, 1.0); x += ty.w + 0.012; }
    }
  };
  {
    const U = 1.2, depth = 0.5, top = 2.3, Y = [1.84, 1.4, 0.97, 0.54], BH = 0.55; // BH: banner box height
    // two rows facing each other across the shop
    for (const [logos, k] of [[LAYOUT.logos.south, 1], [LAYOUT.logos.north, -1]]) {
    // each row starts in the west corner and runs east
    const half = (logos.length * U) / 2, xc = -3.33 + half, g = k > 0 ? south(xc) : north(xc);
    // painted recess above; on the south side a dark return on the right
    slab(g, -half, half, top + 0.03, H, 0, 0.01, M.midGrey, false);
    if (k > 0) { slab(g, half, half + 0.47, 0, H, 0, 0.62, M.blackMatte); collide(g, half, half + 0.47, 0, 0.62); }
    logos.forEach((logo, i) => {
      const cx = (i - (logos.length - 1) / 2) * U;
      cabinet(g, cx, U, depth, top, i % 2 ? M.glowWarm : M.glow);
      for (const s of [-1, 1]) led(g, cx + s * (U / 2 - 0.036), 0.12, top - 0.02, depth - 0.06);
      for (const y of Y) glassShelf(g, cx, U - 0.07, y, depth);
      stock(g, cx, U, depth, Y, LAYOUT.cabinets[logo]);
      // lit banner box on top, one per line, joined with a dark seam
      slab(g, cx - U / 2, cx + U / 2, top + 0.03, top + 0.03 + BH, 0.04, depth, M.white);
      plane(g, U - 0.012, BH - 0.02, new THREE.MeshBasicMaterial({ color: '#f2f2f2', map: bannerTex(logo, (U - 0.012) / (BH - 0.02)) }), cx, top + 0.03 + BH / 2, depth + 0.001);
      if (i) slab(g, cx - U / 2 - 0.004, cx - U / 2 + 0.004, top + 0.03, top + 0.03 + BH, depth - 0.01, depth + 0.004, M.black, false);
      const r = collide(g, cx - U / 2, cx + U / 2, 0, depth + 0.02, '#9aa3ad');
      mapLabels.push({ x: (r.minX + r.maxX) / 2, z: k > 0 ? r.minZ - (i % 2 ? 0.22 : 0.58) : r.maxZ + (i % 2 ? 0.22 : 0.58), text: () => logo });
    });
    spot(xc, k > 0 ? 2.3 : -2.2, xc, 1.2, k * 3.45, 16, 1.15, '#f3efff'); head(xc + 1.3, k > 0 ? 2.3 : -2.2, xc + 1.2, 1.2, k * 3.5);
    }
  }
  onProgress?.(0.75);

  // ── south-east: mirror pier, marine cabinet ───────────
  {
    slab(root, 2.75, 3.9, 0, H, HALF - 0.6, HALF, M.sheen); slab(root, 2.735, 3.915, 0, 0.1, HALF - 0.615, HALF, M.offWhite, false);
    colliders.push({ minX: 2.75, maxX: 3.9, minZ: HALF - 0.6, maxZ: HALF }); mapRects.push({ minX: 2.75, maxX: 3.9, minZ: HALF - 0.6, maxZ: HALF, color: '#26282d' });
    const mz = HALF - 0.606;
    if (quality === 'high') {
      const mirror = new Reflector(new THREE.PlaneGeometry(1.02, 1.16), { textureWidth: 384, textureHeight: 438, multisample: 0, color: '#b9bcc0' });
      mirror.position.set(3.325, 1.36, mz); mirror.rotation.y = Math.PI; mirror.userData.live = true; root.add(mirror);
      // The mirror draws the shop a second time. While you move it refreshes
      // every frame: skipping frames made every 2nd or 3rd frame heavy, which
      // reads as stutter. Standing still, a few times a second is enough (for
      // the assistant's movements).
      // Glass is left out of the reflection: it barely shows there and costs a
      // draw per pane.
      const reflect = mirror.onBeforeRender, seen = { pos: new THREE.Vector3(1e9, 0, 0), quat: new THREE.Quaternion(), age: 1e9 };
      let glass = null; const hid = [];
      mirror.onBeforeRender = (renderer, sc, cam, ...rest) => {
        const moved = cam.position.distanceToSquared(seen.pos) > 1e-6 || 1 - Math.abs(cam.quaternion.dot(seen.quat)) > 1e-8;
        const every = moved ? 1 : 12;
        if (++seen.age < every) return;
        seen.age = 0; seen.pos.copy(cam.position); seen.quat.copy(cam.quaternion);
        if (!glass) { glass = []; root.traverse((o) => { if (o.isMesh && o !== mirror && o.material.transparent) glass.push(o); }); }
        for (const o of glass) if (o.visible) { o.visible = false; hid.push(o); }
        reflect(renderer, sc, cam, ...rest);
        for (const o of hid) o.visible = true;
        hid.length = 0;
      };
    } else slab(root, 2.815, 3.835, 0.78, 1.94, mz, mz + 0.005, std('#9aa1a8', 0.02, 1), false);

    const g = south(4.54), U = 1.2, depth = 0.44, top = 2.08;
    cabinet(g, 0, U, depth, top, std('#dfe0ec', 0.9, 0, '#c9ccf5', 0.5)); led(g, -U / 2 + 0.036, 0.12, top - 0.02, depth - 0.06);
    glassShelf(g, 0, U - 0.06, 1.62, depth);
    const fish = boxType(LAYOUT.marine, { size: [0.36, 0.26, 0.16] });
    boxes(g, LAYOUT.marine, fish, { x0: -0.44, y: 1.62, z: depth - 0.12, cols: 1 }, 0.62); boxes(g, LAYOUT.marine, fish, { x0: 0.17, y: 1.62, z: depth - 0.1, cols: 1 }, 0.62);
    { const p = mesh(g, new THREE.CylinderGeometry(0.012, 0.045, 0.06, 20), M.offWhite, 0.03, 1.655, depth - 0.14); p.castShadow = false; }
    prop(g, D.trollingMotor(U - 0.1), 0.05, 0.105, depth - 0.2);
    // blue trainer cartons, bottle and small box on top
    const tacx = (key, draw) => D.texMat('tacx-' + key, () => carton(draw), { lit: true, transparent: false });
    const word = (c2, x, y, s = 30) => { c2.fillStyle = '#fff'; c2.font = `italic 700 ${s}px Barlow`; c2.fillText('Tacx', x, y); };
    const big = tacx('big', (c2) => { c2.fillStyle = '#1b97d4'; c2.fillRect(0, 0, 256, 256); c2.fillStyle = '#eef3f7'; c2.fillRect(18, 20, 220, 120); c2.strokeStyle = '#2b2d31'; c2.lineWidth = 7; c2.beginPath(); c2.moveTo(50, 115); c2.lineTo(200, 130); c2.lineTo(220, 98); c2.lineTo(80, 88); c2.closePath(); c2.stroke(); c2.beginPath(); c2.arc(120, 50, 34, 0, 7); c2.stroke(); word(c2, 170, 236); c2.fillStyle = '#fff'; c2.font = '600 20px Barlow'; c2.fillText('Bike support', 20, 170); });
    const tab = tacx('tab', (c2) => { c2.fillStyle = '#1fa3e0'; c2.fillRect(0, 0, 256, 256); c2.fillStyle = '#17191c'; c2.fillRect(74, 60, 120, 78); c2.fillStyle = '#d98a3a'; c2.fillRect(82, 68, 104, 62); c2.fillStyle = '#3a5a8a'; c2.fillRect(82, 68, 104, 26); c2.fillStyle = '#e9ebee'; c2.fillRect(122, 146, 24, 44); word(c2, 178, 236, 28); });
    const wheel = tacx('wheel', (c2) => { c2.fillStyle = '#f1f3f5'; c2.fillRect(0, 0, 256, 256); c2.fillStyle = '#1b97d4'; c2.fillRect(0, 0, 256, 18); c2.strokeStyle = '#1a1b1e'; c2.lineWidth = 22; c2.beginPath(); c2.arc(40, 170, 100, 0, 7); c2.stroke(); c2.strokeStyle = '#c4312c'; c2.lineWidth = 9; c2.beginPath(); c2.arc(40, 170, 84, 0, 7); c2.stroke(); word(c2, 180, 62, 26); });
    box(g, 0.34, 0.86, 0.12, wheel, -0.37, 0.535, 0.1); box(g, 0.46, 0.42, 0.14, big, -0.24, 0.315, 0.235); box(g, 0.24, 0.26, 0.1, tab, -0.34, 0.655, 0.24); box(g, 0.13, 0.16, 0.08, tab, -0.02, 0.605, 0.24);
    prop(g, singleBox(boxType('*', { name: 'Tacx', size: [0.14, 0.17, 0.08], kind: 'camera' })), -0.4, 1.05, 0.12, 0.1); prop(g, D.bottle(), -0.155, 0.525, 0.25);
    collide(g, -U / 2, U / 2, 0, depth + 0.02, catColor.outdoor);
    mapLabels.push({ x: 4.54, z: HALF - 0.78, text: () => t('map.marine') });

    head(4.4, 2.3, 4.5, 1.0, 3.5);
  }

  // ── east: cash desk, oak shelving, lit letters ───────
  {
    const eb = new THREE.Group(); eb.position.set(EX, 0, EZ); root.add(eb); eb.updateMatrixWorld(true);
    const off = (r) => ({ ...r, minX: r.minX + EX, maxX: r.maxX + EX, minZ: r.minZ + EZ, maxZ: r.maxZ + EZ });
    const { x0, x1, z0, z1 } = DESK, cz = (z0 + z1) / 2, len = z1 - z0;
    slab(eb, x0 + 0.02, x1 - 0.02, 0, 1.02, z0, z1 - 0.02, M.sheen); slab(eb, x0, x1, 1.02, 1.06, z0, z1, std('#15161d', 0.16, 0.25));
    slab(eb, x0 + 0.05, x1 - 0.05, 0, 0.06, z0, z1 - 0.05, M.blackMatte, false);
    colliders.push(off({ minX: x0, maxX: x1, minZ: z0, maxZ: z1 })); mapRects.push(off({ minX: x0, maxX: x1, minZ: z0, maxZ: z1, color: '#16181c' }));
    mapLabels.push({ x: 2.2 + EX, z: -0.75 + EZ, text: () => t('map.checkout') });
    const hit = mesh(eb, new THREE.BoxGeometry(0.75, 0.75, len - 0.8), new THREE.MeshBasicMaterial({ visible: false }), (x0 + x1) / 2, 0.95, cz + 0.4, false);
    hit.userData.counter = true; pickables.push(hit);
    const W = -Math.PI / 2; // props face the shopper (−x)
    prop(eb, D.counterPrinter(), 1.36, 1.06, -3.3, W + 0.2); prop(eb, D.cardTerminal(), 1.15, 1.06, -2.95, W); prop(eb, D.calculator(), 1.2, 1.06, -2.65, W + 0.15);
    const card = (z, lines, key) => { const g = new THREE.Group(); g.position.set(1.16, 1.06, z); g.rotation.y = W; eb.add(g); const m = mesh(g, new THREE.BoxGeometry(0.15, 0.22, 0.004), M.offWhite, 0, 0.11, 0); m.rotation.x = -0.14; const f = plane(g, 0.14, 0.205, D.texMat(key, () => qrCardTex(lines), { lit: true }), 0, 0.11, 0.004); f.rotation.x = -0.14; slab(g, -0.08, 0.08, 0, 0.012, -0.05, 0.05, M.shelfGlass, false); };
    card(0.18, ['SHIKOYAT', 'COMPLAINT', 'ЖАЛОБА'], 'qr1'); card(-2.25, ['INSTAGRAM'], 'qr2');
    for (let i = 0; i < 2; i++) slab(eb, 1.08 + i * 0.01, 1.3 + i * 0.01, 1.06 + i * 0.03, 1.088 + i * 0.03, -2.0, -1.72, M.black);
    prop(eb, D.stool(), 0.7, 0, -2.2, 0.5); colliders.push(off({ minX: 0.52, maxX: 0.88, minZ: -2.38, maxZ: -2.02 }));
    // white worktop on the staff side, with a chair on either side of the assistant
    slab(eb, x1 - 0.02, x1 + 0.3, 0.72, 0.75, -3.4, 0.36, M.white); for (const z of [-3.3, -1.55, 0.26]) slab(eb, x1, x1 + 0.26, 0, 0.72, z, z + 0.03, M.blackMatte, false);
    colliders.push(off({ minX: x1, maxX: x1 + 0.3, minZ: -3.4, maxZ: 0.36 }), { minX: SELLER.x - 0.2, maxX: SELLER.x + 0.2, minZ: SELLER.z - 0.22, maxZ: SELLER.z + 0.22 });
    for (const [z, r] of [[-1.2, 0.35], [-2.35, -0.25]]) { prop(eb, D.officeChair(), 2.45, 0, z, W + r); colliders.push(off({ minX: 2.22, maxX: 2.68, minZ: z - 0.25, maxZ: z + 0.25 })); }

    const g = east(-1.55 + EZ), hw = 2.1, dep = 0.38, topY = 2.02, baseY = 0.72;
    slab(g, -hw, hw, topY, 2.56, 0, dep, M.oak); for (const x of [-0.72, 0.45]) slab(g, x, x + 0.004, topY, 2.56, dep, dep + 0.002, std('#8f7048'), false);
    slab(g, -hw, hw, 0.06, baseY, 0, dep, M.oakPale); slab(g, -hw, hw, baseY, baseY + 0.02, 0, dep + 0.01, M.oak); slab(g, -hw, hw, 0, 0.06, 0, dep - 0.04, M.blackMatte, false);
    plane(g, hw * 2, topY - baseY, M.blueBack, 0, (topY + baseY) / 2, 0.006);
    const bays = [1.1, 0.88, 1.16, 1.06], edges = [-hw]; bays.forEach((w) => edges.push(edges.at(-1) + w));
    edges.forEach((x, i) => slab(g, x - (i ? 0.02 : 0), x + (i < 4 ? 0.02 : 0), 0.06, topY, 0.005, dep + 0.004, M.blackMatte));
    for (let i = 0; i < 4; i++) for (let k = 1; k < 3; k++) { const x = edges[i] + (bays[i] / 3) * k; if (k === 1 || bays[i] > 1) slab(g, x, x + 0.004, 0.08, baseY - 0.01, dep, dep + 0.002, std('#8f7048'), false); }
    const SY = [1.72, 1.44, 1.2];
    bays.forEach((w, i) => {
      const a = edges[i] + 0.02, b = edges[i + 1] - 0.02;
      for (const y of SY) slab(g, a, b, y - 0.022, y, 0.01, dep - 0.01, M.oakPale);
      slab(g, a + 0.08, b - 0.08, topY - 0.012, topY - 0.002, dep - 0.08, dep - 0.06, M.led, false); slab(g, a + 0.05, b - 0.05, SY[0] - 0.03, SY[0] - 0.023, dep - 0.06, dep - 0.045, M.led, false);
    });
    const B = (o) => boxType('*', o), dk = (name = '', size = [0.1, 0.15, 0.06]) => B({ kind: 'watch', tone: '#16171a', name, size, strap: '#2b2d31', accent: '#8d9199' }), gy = (size) => B({ kind: 'watch', name: '', size });
    const on = (type, bay, f, y, ry = 0, z = 0.2) => prop(g, singleBox(type), edges[bay] + bays[bay] * f, y + type.h / 2, z, ry);
    for (const f of [0.16, 0.27, 0.42, 0.55, 0.67, 0.86]) on(dk(), 0, f, SY[0], (f - 0.5) * 0.2);
    on(dk('', [0.11, 0.15, 0.04]), 0, 0.3, SY[1]); on(dk('', [0.09, 0.15, 0.02]), 0, 0.82, SY[1], -0.2); on(gy([0.1, 0.1, 0.07]), 0, 0.22, SY[2]); on(dk('', [0.1, 0.12, 0.07]), 0, 0.78, SY[2]); prop(g, D.plant(), edges[0] + 0.56, SY[2], 0.2, 0, 1.1);
    on(dk('', [0.14, 0.17, 0.07]), 1, 0.2, SY[1]); on(B({ kind: 'radar', name: '', size: [0.14, 0.14, 0.08], tone: '#8d8f92' }), 1, 0.66, SY[1], 0.1); on(dk(), 1, 0.86, SY[1]); prop(g, D.plant(), edges[1] + 0.56, SY[2], 0.2, 0, 1.1);
    { const b = on(B({ kind: 'plain', name: '', tone: '#14151c', size: [0.46, 0.17, 0.05] }), 2, 0.52, SY[0]); b.position.z = 0.16; prop(g, D.snowflake(0.045), b.position.x + 0.04, SY[0] + 0.09, 0.19); }
    prop(g, D.figurine(), edges[2] + 0.12, SY[1], 0.2, 0, 1.5); on(dk('', [0.13, 0.17, 0.05]), 2, 0.56, SY[1]); prop(g, D.figurine('#c4262c'), edges[2] + 0.86, SY[1], 0.22, 0, 1.2); on(gy([0.11, 0.12, 0.07]), 2, 0.9, SY[1]);
    prop(g, D.plant(), edges[2] + 0.6, SY[2], 0.2, 0, 1.1);
    slab(g, edges[3] + 0.08, edges[3] + 0.19, SY[1], SY[1] + 0.2, 0.18, 0.19, M.shelfGlass, false); on(B({ kind: 'watch', name: '', tone: '#1aa3a8', size: [0.17, 0.16, 0.08] }), 3, 0.48, SY[1]); on(dk('', [0.09, 0.17, 0.06]), 3, 0.78, SY[1]); on(dk('', [0.09, 0.17, 0.06]), 3, 0.88, SY[1]);
    // display watches behind the desk
    [['lily2', 2, 0.14], ['fr265', 2, 0.28], ['fr965', 2, 0.41], ['venu3', 2, 0.83], ['fenix8-47', 3, 0.14], ['va6', 3, 0.28], ['fr165', 3, 0.44], ['fr170', 3, 0.63], ['venusq2', 3, 0.77], ['lily2', 3, 0.89]].forEach(([id, bay, f]) => place(g, id, edges[bay] + bays[bay] * f, SY[2], 0.22, { slot: false, s: 0.85 }));
    place(g, 'venu3', edges[2] + 0.2, SY[0], 0.22, { slot: false, s: 0.8 }); place(g, 'vivomove', edges[2] + 0.94, SY[0], 0.24, { slot: false, s: 0.8 });
    const by = baseY + 0.02;
    on(B({ kind: 'plain', name: '', size: [0.23, 0.2, 0.05] }), 0, 0.32, by, 0.1); on(dk('', [0.15, 0.18, 0.04]), 0, 0.68, by); on(boxType('gpsmap67', { size: [0.22, 0.22, 0.1] }), 1, 0.6, by, 0.1); on(dk('', [0.2, 0.13, 0.08]), 1, 0.6, by + 0.22, 0.05);
    prop(g, D.campStool(), edges[2] + 0.36, by, 0.2, 0, 0.95); prop(g, D.bodyScale('brown'), edges[2] + 0.85, by, 0.16, 0, 1.05);
    { const p = D.texMat('infoboard', () => carton((c2) => { c2.fillStyle = '#dfe9f7'; c2.fillRect(0, 0, 256, 256); c2.fillStyle = '#2f6fc0'; c2.fillRect(12, 14, 70, 22); c2.fillStyle = '#9fbce0'; for (let i = 0; i < 9; i++) c2.fillRect(14, 56 + i * 18, 70 + (i % 3) * 16, 7); c2.beginPath(); c2.arc(180, 130, 44, 0, 7); c2.fill(); }), { lit: true, transparent: false }); box(g, 0.36, 0.36, 0.01, p, edges[3] + 0.27, by + 0.19, 0.09); }
    prop(g, D.bodyScale('graphite'), edges[3] + 0.76, by, 0.13); prop(g, D.thermalScope(), edges[3] + 0.4, by, 0.26, 0.7);
    prop(g, D.pineGarland(2.75), -0.42, 2.53, dep - 0.04); prop(g, D.snowflake(0.07), hw + 0.02, 1.72, dep + 0.02);
    collide(g, -hw, hw, 0, dep, '#b8966a');

    // halo-lit channel letters
    const lit = new THREE.MeshBasicMaterial({ color: '#f2efff', toneMapped: false }), side = std('#8d80ff', 0.5, 0, '#6a58ff', 1.1);
    prop(g, D.letters('GARMIN', 0.36, 0.05, side, { widen: 1.2, spacing: 0.12 }), 0.75, 2.95, 0.02); prop(g, D.letters('GARMIN', 0.36, 0.002, lit, { widen: 1.2, spacing: 0.12 }), 0.75, 2.95, 0.071);
    const halo = plane(g, 3.4, 1.1, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, map: canvasTex(256, 96, (c2, w, h) => { c2.filter = 'blur(13px)'; c2.fillStyle = 'rgba(104,84,255,.62)'; c2.fillRect(34, 32, w - 68, h - 64); }) }), 0.75, 2.95, 0.012); halo.userData.live = true;
    const glow = new THREE.PointLight('#8478ff', 2.6, 4.2, 1.5); glow.position.set(3.0 + EX, 2.5, -1.2 + EZ); scene.add(glow);
    spot(5.15, -0.6 + EZ, 1.4 + EX, 1.05, -1.2 + EZ, 9, 0.8); head(5.15, 2.3, 5.9, 1.6, 2.6); head(3.1, -2.2, 3.4, 1, -1.0);
  }

  // ── Christmas tree and clinic scale in the corner ────
  {
    prop(root, D.tree(2.15, 0.62), 5.62, 0, 3.3, 0.6); colliders.push({ minX: 5.15, maxX: EAST, minZ: 2.83, maxZ: 3.77 });
    mapRects.push({ minX: 5.2, maxX: 5.95, minZ: 2.88, maxZ: 3.72, color: '#2f6b3a' });
    prop(root, D.physicianScale(), EAST - 0.3, 0, -3.55, -Math.PI / 2); colliders.push({ minX: EAST - 0.55, maxX: EAST, minZ: -3.8, maxZ: -3.33 });
  }
  onProgress?.(0.85);

  // ── light ────────────────────────────────────────────
  scene.add(new THREE.HemisphereLight('#f4f3ff', '#a59c8c', 0.85));
  const key = new THREE.DirectionalLight('#fff8ee', 0.75);
  // aimed at the middle of the room so the shadow map fits it snugly
  const mid = (EAST - HALF) / 2;
  key.position.set(mid + 0.8, 6, 1.2); key.target.position.set(mid, 0, 0); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -5.4, right: 5.4, top: 5.4, bottom: -5.4, near: 2.6, far: 10 });
  key.shadow.bias = -0.0003; key.shadow.normalBias = 0.02;
  scene.add(key, key.target);

  finishTags();
  const boxMat = packBoxes(root);

  // Products never leave their stands (a copy flies to the cart), so a stand-in
  // of each is baked into the shop below; the original stays, hidden, for
  // aiming at and for making that copy.
  for (const o of pickables) if (o.isGroup && o.userData.pid) {
    const twin = o.clone(); twin.traverse((c) => { c.userData = {}; });
    o.parent.add(twin); o.visible = false;
  }
  // Bake everything that never changes into one mesh per material.
  const keep = new Set(pickables);
  root.updateMatrixWorld(true);
  mergeByMaterial(root, (o) => keep.has(o) || o.userData.live || (o.isMesh && o.material.transparent));
  unCullPhotos(root);
  // Stacks of the same box, wherever they stand, become one instanced draw.
  const stacks = new Map();
  root.traverse((o) => { if (o.isInstancedMesh) { const k = o.geometry.uuid + o.material.uuid + (o.userData.pid || ''); if (!stacks.has(k)) stacks.set(k, []); stacks.get(k).push(o); } });
  const m = new THREE.Matrix4();
  for (const list of stacks.values()) {
    if (list.length < 2) continue;
    const all = new THREE.InstancedMesh(list[0].geometry, list[0].material, list.reduce((n, o) => n + o.count, 0));
    let i = 0;
    for (const o of list) {
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m); all.setMatrixAt(i++, m.premultiply(o.matrixWorld)); }
      o.removeFromParent(); const at = pickables.indexOf(o); if (at >= 0) pickables.splice(at, 1);
    }
    all.castShadow = all.receiveShadow = true; all.computeBoundingSphere();
    if (list[0].userData.pid) { all.userData.pid = list[0].userData.pid; pickables.push(all); }
    root.add(all);
  }
  // Every box is now drawn by one baked mesh; the instanced stacks stay,
  // hidden, for aiming at (a hidden mesh still answers the aiming ray).
  if (boxMat) {
    const geos = [], inv = root.matrixWorld.clone().invert();
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!o.isInstancedMesh || o.material !== boxMat) return;
      const base = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry;
      for (let k = 0; k < o.count; k++) { o.getMatrixAt(k, m); geos.push(base.clone().applyMatrix4(m.premultiply(o.matrixWorld).premultiply(inv))); }
      o.visible = false;
    });
    if (geos.length) { const all = new THREE.Mesh(mergeGeometries(geos), boxMat); all.castShadow = all.receiveShadow = true; root.add(all); }
  }

  return { root, colliders, pickables, slots, spinners: [], door: leaf, cabDoors, mapRects, mapLabels, relabel: () => relabelers.forEach((fn) => fn()) };
}
