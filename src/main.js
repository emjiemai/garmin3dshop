import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import './style.css';

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { PRODUCTS, productById } from './catalog.js';
import { buildStore, SPAWN, COUNTER } from './store.js';
import { setMaxAniso } from './textures.js';
import { Player } from './player.js';
import { Nav } from './nav.js';
import { UI } from './ui.js';
import { Preview } from './preview.js';
import { cart } from './cart.js';
import { t, onLang, getLang } from './i18n.js';

const $ = (s) => document.querySelector(s);
const canvas = $('#view');
document.documentElement.lang = getLang();

// ── settings ─────────────────────────────────────────
const settings = { sens: 1, invert: false, bob: true, sound: true, gfx: matchMedia('(pointer: coarse)').matches ? 'low' : 'high' };
try { Object.assign(settings, JSON.parse(localStorage.getItem('g3d.settings') || '{}')); } catch {}
const saveSettings = () => {
  try { localStorage.setItem('g3d.settings', JSON.stringify(settings)); } catch {}
  applySettings();
};

// ── renderer / scene ─────────────────────────────────
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
setMaxAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d0f12');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.03, 60);

function applySettings() {
  const high = settings.gfx === 'high';
  renderer.setPixelRatio(Math.min(devicePixelRatio, high ? 2 : 1));
  renderer.shadowMap.enabled = high;
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  renderer.setSize(innerWidth, innerHeight, false);
  Object.assign(player.settings, { sens: settings.sens, invert: settings.invert, bob: settings.bob });
}
addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight, false);
});

// ── build ────────────────────────────────────────────
const setLoad = (f) => {
  const pct = Math.round(f * 100);
  $('#loadpct').textContent = pct;
  $('#loadbar').style.width = pct + '%';
};
const frame = () => new Promise((r) => requestAnimationFrame(() => r()));

let store, player, nav, ui, preview, thumbs;
const app = {
  started: false, settings, saveSettings,
  get player() { return player; }, get nav() { return nav; },
  get colliders() { return store.colliders; },
  map: null, thumbs: new Map(),
};

async function init() {
  await Promise.race([
    Promise.all(['700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', '500 40px "Barlow Condensed"', '500 30px Barlow'].map((f) => document.fonts.load(f))),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  setLoad(0.05); await frame();
  const T0 = performance.now();
  store = buildStore(scene, { onProgress: setLoad, quality: settings.gfx });
  const T1 = performance.now();
  await frame();
  player = new Player(camera, canvas, store.colliders);
  player.place(SPAWN.x, SPAWN.z, SPAWN.yaw);
  nav = new Nav(scene, store.colliders);
  preview = new Preview($('#pd-canvas'));
  app.preview = preview;
  const T2 = performance.now();
  thumbs = preview.thumbnails(PRODUCTS);
  const T3 = performance.now();
  app.thumbs = thumbs;
  setLoad(0.95); await frame();

  app.map = { rects: store.mapRects, labels: store.mapLabels };

  ui = new UI(app);
  onLang(() => store.relabel());
  applySettings();
  player.onLockChange = (locked) => {
    $('#lookhint').hidden = locked || ui.busy || !app.started || ui.isTouch;
  };
  if (ui.isTouch) bindTouch();
  if (import.meta.env.DEV) window.__g3d = { player, nav, store, ui, app, camera, renderer };
  // warm up shaders so entering is smooth
  camera.position.set(0.6, 1.65, 1.2); renderer.compile(scene, camera);
  if (import.meta.env.DEV) console.info(`[g3d] store ${(T1-T0)|0}ms, thumbs ${(T3-T2)|0}ms, compile ${(performance.now()-T3)|0}ms`);
  setLoad(1);
  $('#load').hidden = true;
  $('#enter').hidden = false;
  requestAnimationFrame(loop);
}

// ── intro → store ────────────────────────────────────
$('#enter').addEventListener('click', () => {
  if (!ui || app.started) return;
  app.started = true;
  $('#ui').classList.add('is-started');
  $('#intro').classList.add('is-gone');
  setTimeout(() => { $('#intro').hidden = true; }, 500);
  $('#hud').hidden = false;
  if (ui.isTouch) $('#touch').hidden = false;
  player.enabled = true;
  introT = -1;
  player.place(SPAWN.x, SPAWN.z, SPAWN.yaw);
  player.pitch = -0.08;
  if (!ui.isTouch) player.lock();
  sound('open');
});

app.onPanel = (open, byPointer) => {
  player.enabled = !open;
  if (open) { player.unlock(); $('#lookhint').hidden = true; setHover(null); }
  else if (!ui.isTouch) {
    if (byPointer) player.lock();
    $('#lookhint').hidden = player.locked;
  }
};

canvas.addEventListener('pointerdown', (e) => {
  if (!app.started || ui.busy || ui.isTouch) return;
  if (!player.locked) { player.lock(); return; }
  if (e.button === 0) app.interact();
  if (e.button === 2) app.inspect();
});
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

// ── interaction ──────────────────────────────────────
const ray = new THREE.Raycaster();
ray.far = 2.8;
const center = new THREE.Vector2(0, 0);
let hovered = null; // product id | 'counter' | null

function pick(ndc = center) {
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(store.pickables, true)[0];
  if (!hit) return null;
  let o = hit.object;
  while (o && !o.userData.pid && !o.userData.counter) o = o.parent;
  if (!o) return null;
  return o.userData.counter ? 'counter' : o.userData.pid;
}
function setHover(id) {
  if (id === hovered) return;
  hovered = id;
  ui.setHover(id);
  $('#t-take').disabled = !id;
}

app.interact = () => {
  if (!hovered) return;
  if (hovered === 'counter') { ui.openPanel(cart.count() ? 'p-checkout' : 'p-cart'); return; }
  app.take(hovered);
};
app.inspect = () => { if (hovered && hovered !== 'counter') ui.showProduct(hovered); };

app.take = (id, { fromUI } = {}) => {
  const p = productById.get(id);
  cart.add(id);
  ui.bumpCart();
  sound('add');
  if (!fromUI) {
    ui.toast(t('toast.added', { name: p.name }));
    flyToCart(id);
  }
};

// a copy of the product flies from the display toward the cart button
const flyers = [];
function flyToCart(id) {
  const slot = nearestSlot(id);
  if (!slot) return;
  const src = slot.obj;
  const copy = src.clone();
  copy.matrixAutoUpdate = true;
  src.getWorldPosition(copy.position);
  src.getWorldQuaternion(copy.quaternion);
  copy.scale.copy(src.scale);
  scene.add(copy);
  flyers.push({ obj: copy, t: 0, from: copy.position.clone(), s0: copy.scale.x });
}
function updateFlyers(dt) {
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.t += dt / 0.55;
    const k = Math.min(1, f.t), e = k * k * (3 - 2 * k);
    const to = new THREE.Vector3(0.55, 0.32, -0.6).applyMatrix4(camera.matrixWorld);
    f.obj.position.lerpVectors(f.from, to, e);
    f.obj.position.y += Math.sin(e * Math.PI) * 0.25;
    f.obj.scale.setScalar(f.s0 * (1 - e * 0.85));
    f.obj.rotation.y += dt * 6;
    if (k >= 1) { scene.remove(f.obj); flyers.splice(i, 1); }
  }
}

function nearestSlot(id) {
  const list = store.slots.get(id);
  if (!list) return null;
  return list.reduce((best, s) => (!best || s.approach.distanceTo(player.pos) < best.approach.distanceTo(player.pos) ? s : best), null);
}

app.showWay = (id) => {
  const slot = store.slots.get(id)?.[0];
  if (!slot) return;
  nav.go(player.pos, slot.approach);
  $('#navbar').hidden = false;
};
app.wayToCounter = () => {
  nav.go(player.pos, COUNTER.approach);
  $('#navbar').hidden = false;
};
app.stopNav = () => { nav.stop(); $('#navbar').hidden = true; };

// ── sound ────────────────────────────────────────────
let actx;
function sound(kind) {
  if (!settings.sound) return;
  try {
    actx ||= new AudioContext();
    const now = actx.currentTime;
    const notes = { add: [880, 1320], pay: [660, 880, 1320], open: [440, 660] }[kind] || [600];
    notes.forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, now + i * 0.07);
      g.gain.linearRampToValueAtTime(0.08, now + i * 0.07 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.07 + 0.22);
      o.connect(g).connect(actx.destination);
      o.start(now + i * 0.07); o.stop(now + i * 0.07 + 0.25);
    });
  } catch {}
}
app.sound = sound;

// ── touch controls ───────────────────────────────────
function bindTouch() {
  const stick = $('#stick'), knob = $('#knob');
  let sid = null, lookId = null, lx = 0, ly = 0, tapStart = null;
  stick.addEventListener('pointerdown', (e) => { sid = e.pointerId; stick.setPointerCapture(sid); moveStick(e); });
  stick.addEventListener('pointermove', (e) => { if (e.pointerId === sid) moveStick(e); });
  const end = () => { sid = null; knob.style.transform = ''; player.touchMove.set(0, 0); };
  stick.addEventListener('pointerup', end); stick.addEventListener('pointercancel', end);
  function moveStick(e) {
    const r = stick.getBoundingClientRect();
    let dx = (e.clientX - r.left - r.width / 2) / (r.width / 2), dy = (e.clientY - r.top - r.height / 2) / (r.height / 2);
    const l = Math.hypot(dx, dy); if (l > 1) { dx /= l; dy /= l; }
    knob.style.transform = `translate(${dx * 40}px, ${dy * 40}px)`;
    player.touchMove.set(dx, -dy);
  }
  canvas.addEventListener('pointerdown', (e) => {
    if (!app.started || ui.busy || e.pointerType !== 'touch' || lookId !== null) return;
    lookId = e.pointerId; lx = e.clientX; ly = e.clientY; tapStart = { x: lx, y: ly, t: performance.now() };
  });
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lookId) return;
    player.look(e.clientX - lx, e.clientY - ly, 0.005); lx = e.clientX; ly = e.clientY;
  });
  canvas.addEventListener('pointerup', (e) => {
    if (e.pointerId !== lookId) return;
    lookId = null;
    if (tapStart && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 10 && performance.now() - tapStart.t < 300) {
      const id = pick(new THREE.Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1));
      if (id === 'counter') { hovered = 'counter'; app.interact(); }
      else if (id) ui.showProduct(id);
    }
  });
  $('#t-take').addEventListener('click', () => app.interact());
  $('#hover').addEventListener('click', () => app.inspect());
}

// ── loop ─────────────────────────────────────────────
let last = performance.now(), introT = 0, mapT = 0;
function loop(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (!app.started) {
    // slow drift through the store behind the intro card
    introT += dt * 0.06;
    camera.position.set(Math.sin(introT) * 1.2 + 0.6, 1.65, 1.2 + Math.cos(introT * 0.7) * 1.2);
    camera.rotation.set(-0.12, introT * 0.9, 0, 'YXZ');
  } else {
    player.update(dt);
    if (!ui.busy) setHover(pick());
    if (nav.update(dt, player.pos)) { $('#navbar').hidden = true; ui.toast(t('toast.arrived')); }
    if ((mapT += dt) > 1 / 20) { mapT = 0; ui.drawMini(); }
  }
  for (const s of store.spinners) s.rotation.y += dt * 0.35;
  updateFlyers(dt);
  renderer.render(scene, camera);
  requestAnimationFrame(loop);
}

init();
