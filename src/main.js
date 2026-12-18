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
import { buildStore, SPAWN, COUNTER, SELLER, DOOR } from './store.js';
import { loadPhotos, setPhotoQuality } from './photos.js';
import { Seller, loadSellerPhoto } from './seller.js';
import { setMaxAniso } from './textures.js';
import { Player } from './player.js';
import { Nav } from './nav.js';
import { UI } from './ui.js';
import { Preview } from './preview.js';
import { cart } from './cart.js';
import { t, onLang, getLang } from './i18n.js';

const EYE = 1.62;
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
// Spot and point lights reach only part of the shop. Skip the shading maths
// for pixels a light cannot reach (outside its cone or range), instead of
// working it out and multiplying by zero.
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll(
  '\t\tRE_Direct( directLight,', '\t\tif ( directLight.visible ) RE_Direct( directLight,');
// Matt surfaces (most of the shop) have no highlight worth seeing: skip the
// highlight maths of every lamp for them, and let their soft reflection reuse
// the ambient light already looked up.
const MATT = '#ifndef USE_ROUGHNESSMAP\n\tif ( roughness < 0.65 )\n#endif\n\t';
THREE.ShaderChunk.lights_physical_pars_fragment = THREE.ShaderChunk.lights_physical_pars_fragment.replace(
  'reflectedLight.directSpecular += irradiance * BRDF_GGX(', MATT + 'reflectedLight.directSpecular += irradiance * BRDF_GGX(');
THREE.ShaderChunk.lights_fragment_maps = THREE.ShaderChunk.lights_fragment_maps.replace(
  'radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );',
  `#if defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV ) && ! defined( USE_ROUGHNESSMAP )
      if ( roughness >= 0.65 ) radiance += iblIrradiance * RECIPROCAL_PI; else
    #endif
    radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );`);
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.shadowMap.autoUpdate = false; // the shop never moves: draw shadows once
setMaxAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0d0f12');
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;

const camera = new THREE.PerspectiveCamera(66, innerWidth / innerHeight, 0.03, 60);

// Resolution follows the graphics card: when a frame takes it too long the shop
// is drawn with fewer pixels (and upscaled), and sharpens again once there is
// headroom. The card's own time per frame is measured where the browser allows
// it, so the size can be settled in one step instead of by trial. Elsewhere the
// typical frame time decides: once a sharper setting proves too slow it becomes
// the ceiling, retried every half minute.
// A change is applied just before a frame is drawn (resizing the canvas wipes
// it, and a wiped canvas must never reach the screen).
const res = { max: 1, scale: 1, ceil: 1, dts: [], gpu: [], good: 0, since: 0, up: false, hold: false, next: 0 };
const pixelRatio = () => Math.max(0.5, res.max * res.scale);
const middle = (a) => a.sort((x, y) => x - y)[a.length >> 1];
const BUDGET = 12.5; // ms of graphics time per frame that leaves room for 60 a second
const gpuClock = {
  gl: renderer.getContext(), ext: renderer.getContext().getExtension('EXT_disjoint_timer_query_webgl2'), q: null, busy: false, n: 0,
  begin() { // one frame in six is timed
    if (!this.ext || this.busy || ++this.n % 6) return;
    this.q ??= this.gl.createQuery(); this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, this.q); this.open = true;
  },
  end() { if (this.open) { this.gl.endQuery(this.ext.TIME_ELAPSED_EXT); this.open = false; this.busy = true; } },
  read() {
    if (!this.busy || !this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT_AVAILABLE)) return;
    this.busy = false;
    if (!this.gl.getParameter(this.ext.GPU_DISJOINT_EXT)) res.gpu.push(this.gl.getQueryParameter(this.q, this.gl.QUERY_RESULT) / 1e6);
  },
};
function adaptResolution(dt) {
  if (dt > 0.25 || document.hidden || res.hold) { res.dts.length = res.gpu.length = 0; return; } // a stall or a background tab says nothing
  res.dts.push(dt); res.since += dt;
  if (res.since > 30 && res.ceil < 1) { res.ceil = Math.min(1, res.ceil + 0.05); res.since = 0; }
  if (res.dts.length < 45) return;
  const ms = middle(res.dts) * 1000, gpu = res.gpu.length >= 4 ? middle(res.gpu) : 0; res.dts.length = res.gpu.length = 0;
  let next = res.scale;
  if (gpu) {
    // time goes with the number of pixels: aim straight for the budget, but
    // leave the size alone while it is near enough (each change is a blink)
    const want = THREE.MathUtils.clamp(res.scale * Math.sqrt(BUDGET / gpu), 0.55, 1);
    if (gpu > BUDGET * 1.15 && ms > 17.5) { next = Math.max(want * 0.97, res.scale - 0.25); res.good = 0; }
    else if (want > res.scale + 0.12 || (want === 1 && res.scale < 1)) { if (++res.good >= 4) { next = Math.min(want * 0.95 + 0.05, res.scale + 0.2); res.good = 0; } }
    else res.good = 0;
  } else if (ms > 18.5) {
    if (res.up && res.since < 8) res.ceil = res.scale - 0.01; // went up a moment ago and it was too much
    next = Math.max(0.55, res.scale - (ms > 30 ? 0.15 : 0.08)); res.good = 0; res.since = 0; res.up = false;
  } else if (ms < 17.5 && ++res.good >= 4 && res.scale + 0.05 <= res.ceil) { next = res.scale + 0.05; res.good = 0; res.since = 0; res.up = true; }
  if (Math.abs(next - res.scale) > 0.005) res.next = next;
}
function applyResolution() {
  if (!res.next) return;
  res.scale = res.next; res.next = 0;
  renderer.setPixelRatio(pixelRatio()); renderer.setSize(innerWidth, innerHeight, false);
}

function applySettings() {
  const high = settings.gfx === 'high';
  res.max = Math.min(devicePixelRatio, high ? 2 : 1); res.scale = res.ceil = 1; res.next = 0;
  renderer.setPixelRatio(pixelRatio());
  renderer.shadowMap.enabled = high;
  renderer.shadowMap.needsUpdate = true;
  scene.traverse((o) => { if (o.material) o.material.needsUpdate = true; });
  renderer.setSize(innerWidth, innerHeight, false); redraw = true;
  Object.assign(player.settings, { sens: settings.sens, invert: settings.invert, bob: settings.bob });
}
let redraw = true; // the canvas was wiped: draw even while a panel covers the shop
addEventListener('resize', () => {
  redraw = true;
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

let store, seller, player, nav, ui, preview, thumbs;
const app = {
  started: false, settings, saveSettings,
  get player() { return player; }, get nav() { return nav; },
  get colliders() { return store.colliders; },
  map: null, thumbs: new Map(),
};

async function init() {
  const sellerPhoto = loadSellerPhoto(), photos = loadPhotos();
  await Promise.race([
    Promise.all(['700 40px "Barlow Condensed"', '600 40px "Barlow Condensed"', '500 40px "Barlow Condensed"', '500 30px Barlow'].map((f) => document.fonts.load(f))),
    new Promise((r) => setTimeout(r, 2500)),
  ]);
  await photos;
  setLoad(0.05); await frame();
  const T0 = performance.now();
  setPhotoQuality(settings.gfx);
  store = buildStore(scene, { onProgress: setLoad, quality: settings.gfx });
  const photo = await sellerPhoto;
  seller = new Seller(SELLER, photo); seller.root.visible = !!photo; scene.add(seller.root);
  const T1 = performance.now();
  await frame();
  player = new Player(camera, canvas, store.colliders);
  player.place(SPAWN.x, SPAWN.z, SPAWN.yaw);
  nav = new Nav(scene, store.colliders);
  preview = new Preview($('#pd-canvas'));
  app.preview = preview;
  const T2 = performance.now(), T3 = T2;
  thumbs = app.thumbs;
  setLoad(0.95); await frame();

  app.map = { rects: store.mapRects, labels: store.mapLabels };

  ui = new UI(app);
  onLang(() => store.relabel());
  applySettings();
  player.onLockChange = (locked) => {
    $('#lookhint').hidden = locked || ui.busy || !app.started || ui.isTouch;
  };
  if (ui.isTouch) bindTouch();
  if (import.meta.env.DEV) window.__g3d = { res, pixelRatio, player, nav, store, ui, app, camera, renderer, pick, scene, seller, greet };
  // warm up shaders so entering is smooth
  camera.position.set(DOOR.outside, EYE, DOOR.z); renderer.compile(scene, camera);
  // send every picture to the graphics card now, not the first time it comes
  // into view (that caused a freeze when turning to face a new wall)
  scene.traverse((o) => { if (o.material) for (const m of [].concat(o.material)) for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'alphaMap']) if (m[k]?.isTexture) renderer.initTexture(m[k]); });
  // ...and draw the whole shop once, from the middle and with nothing left out,
  // so every shape and every shader is already on the card. Before this, the first look round froze for a moment, twice.
  const culled = []; scene.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } });
  camera.position.set(0.3, EYE, 0); camera.rotation.set(0, Math.PI, 0); camera.updateMatrixWorld();
  renderer.render(scene, camera);
  for (const o of culled) o.frustumCulled = true;
  store.photographMirror?.(renderer, scene);
  if (import.meta.env.DEV) console.info(`[g3d] store ${(T1-T0)|0}ms, compile ${(performance.now()-T3)|0}ms, ready at ${performance.now()|0}ms`);
  setLoad(1);
  // catalogue pictures, drawn in the background while the visitor looks at the intro
  preview.thumbnails(PRODUCTS, (id, url) => {
    thumbs.set(id, url);
    document.querySelectorAll(`img[data-thumb="${id}"]`).forEach((img) => { img.src = url; });
  });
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
  if (!ui.isTouch) player.lock();
  voice.unlock();
  entry = { t: matchMedia('(prefers-reduced-motion: reduce)').matches ? 99 : 0, fast: 1, from: { x: camera.position.x, z: camera.position.z, yaw: camera.rotation.y, pitch: camera.rotation.x } };
});

// ── walking in: the door swings open, you step inside, the assistant waves ──
let entry = null;
const ease = (k) => { k = THREE.MathUtils.clamp(k, 0, 1); return k * k * (3 - 2 * k); };
const yawTo = (x, z, tx, tz) => Math.atan2(-(tx - x), -(tz - z));
function walkIn(dt) {
  const e = entry, was = e.t; e.t += dt * e.fast; const T = e.t, passed = (s) => was < s && T >= s;
  if (passed(0.35)) sound('door');
  if (passed(2.0)) sound('bell');
  store.door.rotation.y = -1.5 * ease((T - 0.35) / 1.25);
  // line up with the doorway, then walk through it
  const a = ease(T / 1.1), w = THREE.MathUtils.clamp((T - 1.05) / 2.75, 0, 1), k = w * w * (3 - 2 * w);
  const x0 = THREE.MathUtils.lerp(e.from.x, DOOR.outside, a), z0 = THREE.MathUtils.lerp(e.from.z, DOOR.z, a);
  const x = THREE.MathUtils.lerp(x0, SPAWN.x, k), z = THREE.MathUtils.lerp(z0, SPAWN.z, ease((k - 0.55) / 0.45));
  const step = Math.sin(w * Math.PI) * (settings.bob ? 1 : 0);
  camera.position.set(x, EYE + Math.sin(k * 15) * 0.02 * step, z);
  const yaw = yawTo(x, z, SELLER.x, SELLER.z), g = ease((T - 0.2) / 1.6);
  camera.rotation.set(THREE.MathUtils.lerp(e.from.pitch, -0.07, g), THREE.MathUtils.lerp(e.from.yaw, yaw, g), 0, 'YXZ');
  if (!e.greeted && T > 2.9) { e.greeted = true; greet('hi.enter'); }
  if (!e.done && T >= 3.85) {
    e.done = true;
    $('#hud').hidden = false; ui.drawMini();
    if (ui.isTouch) $('#touch').hidden = false;
    player.place(SPAWN.x, SPAWN.z, yawTo(SPAWN.x, SPAWN.z, SELLER.x, SELLER.z)); player.pitch = -0.07;
    player.enabled = !ui.busy;
    if (!ui.isTouch && !player.locked && !ui.busy) $('#lookhint').hidden = false;
  }
}
function closeDoor(dt) { // you have control again; the door falls shut behind you
  const was = entry.t; entry.t += dt; const k = ease((entry.t - 3.9) / 1.3);
  store.door.rotation.y = -1.5 * (1 - k);
  if (was < 5.15 && entry.t >= 5.15) sound('latch');
  if (k >= 1) entry = null;
}
// in a hurry? any key or tap walks in faster
for (const ev of ['keydown', 'pointerdown']) addEventListener(ev, () => { if (entry && entry.t > 0.3 && !entry.done) entry.fast = 3.5; });

// ── the assistant says hello ─────────────────────────
let bubbleT = 0;
function greet(key) {
  const text = t(key);
  seller.wave(1.9);
  $('#bubble-text').textContent = text;
  bubbleT = 4.2;
  voice.say(text);
}
const _b = new THREE.Vector3();
function updateBubble(dt) {
  if (bubbleT <= 0) return;
  bubbleT -= dt;
  const el = $('#bubble'), p = seller.mouth(_b).project(camera), seen = p.z < 1 && Math.abs(p.x) < 1.05 && Math.abs(p.y) < 1.2;
  el.classList.toggle('on', bubbleT > 0.25 && seen && !ui.busy);
  if (!seen) return;
  const w = el.offsetWidth, h = el.offsetHeight, x = (p.x * 0.5 + 0.5) * innerWidth, y = (-p.y * 0.5 + 0.5) * innerHeight;
  el.style.transform = `translate(${Math.round(THREE.MathUtils.clamp(x - w / 2, 12, innerWidth - w - 12))}px, ${Math.round(Math.max(84, y - h - 12))}px)`;
}
// Spoken with a voice from the visitor's own device, when it has one for the language.
const voice = {
  pick() {
    const want = { uz: ['uz', 'tr'], ru: ['ru'], en: ['en'] }[getLang()], all = globalThis.speechSynthesis?.getVoices() ?? [];
    for (const l of want) { const v = all.filter((x) => x.lang.toLowerCase().startsWith(l) && x.localService !== false); if (v.length) return v.find((x) => /natural|zira|irina|samantha|milena|madina|yelda/i.test(x.name)) ?? v[0]; }
    return null;
  },
  unlock() { try { globalThis.speechSynthesis?.getVoices(); if (settings.sound) (actx ||= new AudioContext()).resume(); } catch {} },
  say(text) {
    if (!settings.sound) return;
    const v = this.pick();
    if (!v) { sound('hi'); return; }
    try { const u = new SpeechSynthesisUtterance(text); u.voice = v; u.lang = v.lang; u.rate = 1.02; u.pitch = 1.08; u.volume = 0.9; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch {}
  },
};

// Coming close earns another wave only now and then.
const NEAR_CHANCE = 0.15, NEAR_REST = 45; // one time in seven or so, never twice within 45 s
function updateSeller(dt) {
  const at = app.started && !entry ? player.pos : _eye.set(camera.position.x, camera.position.z);
  const arrived = seller.update(dt, at);
  if (arrived && app.started && !entry && !ui.busy && seller.t - seller.lastWave > NEAR_REST && Math.random() < NEAR_CHANCE) greet('hi.near');
}
const _eye = new THREE.Vector2();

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
// Right-click inspects a product, and the card opens under the mouse, so the
// browser's own menu is blocked everywhere, not just on the 3D view. Text
// fields keep it, for paste.
addEventListener('contextmenu', (e) => { if (!e.target.closest?.('input, textarea')) e.preventDefault(); });

// ── interaction ──────────────────────────────────────
const ray = new THREE.Raycaster();
ray.far = 2.8;
const center = new THREE.Vector2(0, 0);
let hovered = null; // product id | 'counter' | a cabinet door | null
const aimedAt = new THREE.Vector3(); // where the aiming ray last hit

function pick(ndc = center) {
  ray.setFromCamera(ndc, camera);
  // An open door swings out into the aisle; something just behind it (a
  // product it hides) wins, otherwise the door answers so it can be shut.
  let openDoor = null, doorAt = 0;
  for (const hit of ray.intersectObjects(store.pickables, true)) {
    if (openDoor && hit.distance - doorAt > 0.6) break;
    let o = hit.object;
    while (o && !o.userData.pid && !o.userData.counter && !o.userData.door) o = o.parent;
    if (!o) return openDoor;
    if (o.userData.door?.open) { if (!openDoor) { openDoor = o; doorAt = hit.distance; } continue; }
    aimedAt.copy(hit.point);
    if (o.userData.door) return o;
    return o.userData.counter ? 'counter' : o.userData.pid;
  }
  return openDoor;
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
  if (hovered.userData?.door) { // swing the glass door open or shut
    hovered.userData.door.open = !hovered.userData.door.open;
    sound('latch'); ui.setHover(hovered);
    return;
  }
  app.take(hovered);
};
app.inspect = () => { if (typeof hovered === 'string' && hovered !== 'counter') ui.showProduct(hovered); else app.interact(); };

app.take = (id, { fromUI } = {}) => {
  const p = productById.get(id);
  cart.add(id);
  ui.bumpCart();
  sound('add');
  if (!fromUI) {
    ui.toast(t('toast.added', { name: p.name }));
    flyToCart(id, aimedAt);
  }
};

// a copy of the product flies from the display toward the cart button
const flyers = [];
// The copy leaves from the very item that was aimed at: one product can stand
// in several places on the same shelf, all sharing one approach point.
function flyToCart(id, at) {
  const slot = aimedSlot(id, at) ?? nearestSlot(id);
  if (!slot) return;
  const src = slot.obj;
  const copy = slot.make ? slot.make() : src.clone(); // boxed stock flies as one box
  copy.visible = true; // the original on the stand is hidden: a baked stand-in is what you see
  // only the product flies: its puck, neck or holder stays on the counter
  const stands = []; copy.traverse((o) => { if (o !== copy && o.userData.stand) stands.push(o); }); for (const o of stands) o.removeFromParent();
  if (slot.make) { copy.position.copy(slot.at); if (slot.quat) copy.quaternion.copy(slot.quat); }
  else { src.getWorldPosition(copy.position); src.getWorldQuaternion(copy.quaternion); copy.scale.copy(src.scale); }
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

const _sp = new THREE.Vector3();
function aimedSlot(id, at) {
  const list = store.slots.get(id);
  if (!list || !at) return null;
  let best = null, bestD = 0.35; // further than this, the ray hit something else
  for (const s of list) {
    if (s.make) _sp.copy(s.at); else s.obj.getWorldPosition(_sp);
    const d = _sp.distanceTo(at);
    if (d < bestD) { best = s; bestD = d; }
  }
  return best;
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
    if (kind === 'door' || kind === 'latch') { // air and hinge, or the click of the lock
      const long = kind === 'door' ? 1.1 : 0.12, n = actx.createBufferSource(), f = actx.createBiquadFilter(), g = actx.createGain();
      n.buffer = actx.createBuffer(1, Math.ceil(actx.sampleRate * long), actx.sampleRate); const d = n.buffer.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      f.type = kind === 'door' ? 'bandpass' : 'lowpass'; f.frequency.setValueAtTime(kind === 'door' ? 260 : 700, now); if (kind === 'door') f.frequency.linearRampToValueAtTime(620, now + long);
      g.gain.setValueAtTime(0.0001, now); g.gain.exponentialRampToValueAtTime(kind === 'door' ? 0.06 : 0.16, now + long * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, now + long);
      n.connect(f).connect(g).connect(actx.destination); n.start(now); return;
    }
    const notes = { add: [880, 1320], pay: [660, 880, 1320], bell: [1568, 2093], hi: [784, 988, 1175] }[kind] || [600];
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
      if (id === 'counter' || id?.userData?.door) { hovered = id; app.interact(); }
      else if (id) ui.showProduct(id);
    }
  });
  $('#t-take').addEventListener('click', () => app.interact());
  $('#hover').addEventListener('click', () => app.inspect());
}

// ── loop ─────────────────────────────────────────────
let last = performance.now(), introT = 0, still = 0;
function loop(now) {
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  if (!app.started) {
    // waiting on the pavement, looking in through the glass door
    introT += dt * 0.25;
    const wide = innerWidth > 760;
    camera.position.set(DOOR.outside - 0.12 + Math.sin(introT) * 0.06, EYE, DOOR.z - (wide ? 0.25 : 0) + Math.cos(introT * 0.7) * 0.08);
    camera.rotation.set(wide ? -0.02 : -0.16, -Math.PI / 2 + (wide ? 0.3 : 0) + Math.sin(introT * 0.8) * 0.03, 0, 'YXZ');
  } else if (entry && !entry.done) {
    walkIn(dt);
  } else {
    if (entry) closeDoor(dt);
    player.update(dt);
    if (!ui.busy) setHover(pick());
    if (nav.update(dt, player.pos)) { $('#navbar').hidden = true; ui.toast(t('toast.arrived')); }
    if (!ui.busy) ui.drawMini();
  }
  for (const s of store.spinners) s.rotation.y += dt * 0.35;
  for (const d of store.cabDoors) { // doors ease toward open (about 100°) or shut
    const to = d.userData.door.open ? d.userData.door.sign * 1.75 : 0;
    if (Math.abs(to - d.rotation.y) > 1e-4) d.rotation.y += (to - d.rotation.y) * Math.min(1, dt * 5);
  }
  updateFlyers(dt);
  updateSeller(dt);
  updateBubble(dt);
  // behind an open panel the shop stands still and dimmed: now and then is
  // enough, which leaves the card free for the panel and its 3D view
  const covered = ui.busy && !flyers.length;
  if (!covered || redraw || ++still % 6 === 0) {
    redraw = false;
    applyResolution();
    gpuClock.read(); gpuClock.begin();
    renderer.render(scene, camera);
    gpuClock.end();
  }
  if (!covered) adaptResolution(raw);
  requestAnimationFrame(loop);
}

init();
