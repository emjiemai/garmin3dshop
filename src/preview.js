import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildProduct } from './models.js';
import { hasPhoto, photoThumb } from './photos.js';

// A small studio renderer: makes catalog thumbnails at start-up, then
// drives the spinning model in the product detail panel.
export class Preview {
  constructor(canvas) {
    this.canvas = canvas;
    this.r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
    this.r.setClearColor(0x000000, 0);
    this.r.toneMapping = THREE.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.05;
    this.scene = new THREE.Scene();
    const pm = new THREE.PMREMGenerator(this.r);
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    const key = new THREE.DirectionalLight('#ffffff', 1.6);
    key.position.set(1, 2, 3);
    this.scene.add(key, new THREE.AmbientLight('#ffffff', 0.4));
    this.cam = new THREE.PerspectiveCamera(30, 1, 0.01, 50);
    this.holder = new THREE.Group();
    this.scene.add(this.holder);
    this.spin = 0; this.drag = null; this.running = false;

    canvas.addEventListener('pointerdown', (e) => { this.drag = { x: e.clientX, s: this.spin }; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', (e) => { if (this.drag) this.spin = this.drag.s + (e.clientX - this.drag.x) * 0.012; });
    canvas.addEventListener('pointerup', () => { this.drag = null; });
  }

  frame(obj, elev = 0.32) {
    this.holder.clear();
    this.holder.add(obj);
    const box = new THREE.Box3().setFromObject(obj);
    const c = box.getCenter(new THREE.Vector3());
    obj.position.sub(c);
    const r = box.getSize(new THREE.Vector3()).length() / 2;
    const dist = r / Math.sin(THREE.MathUtils.degToRad(this.cam.fov / 2)) * 0.92;
    this.cam.position.set(0, Math.sin(elev) * dist, Math.cos(elev) * dist);
    this.cam.near = dist / 50; this.cam.far = dist * 4;
    this.cam.lookAt(0, 0, 0);
    this.cam.updateProjectionMatrix();
  }

  // Catalogue pictures are drawn a few at a time in spare moments after the
  // shop is up, so they never hold up loading. Each one is handed to onEach as
  // it is ready; asking for the 3D viewer first finishes the rest at once.
  thumbnails(products, onEach, size = 256) {
    const todo = products.map((p, i) => [p, i]);
    const one = () => {
      const [p, i] = todo.shift();
      if (hasPhoto(p)) { photoThumb(p).then((u) => u && onEach(p.id, u)); if (!todo.length) { this.holder.clear(); this.finish = null; } return; }
      this.r.setPixelRatio(1); this.r.setSize(size, size, false); this.cam.aspect = 1;
      const obj = buildProduct(p, i);
      obj.rotation.y = -0.35;
      this.frame(obj);
      this.r.render(this.scene, this.cam);
      this.canvas.toBlob((b) => b && onEach(p.id, URL.createObjectURL(b)), 'image/webp', 0.85);
      if (!todo.length) { this.holder.clear(); this.finish = null; }
    };
    const idle = window.requestIdleCallback ?? ((f) => setTimeout(() => f({ timeRemaining: () => 8 }), 16));
    const step = (deadline) => {
      if (!todo.length) return; // the 3D viewer already finished them
      do one(); while (todo.length && deadline.timeRemaining() > 6);
      if (todo.length) idle(step, { timeout: 200 });
    };
    this.finish = () => { while (todo.length) one(); };
    idle(step, { timeout: 200 });
  }

  show(p) {
    this.finish?.();
    const obj = buildProduct(p, 7, { hires: true });
    this.still = !!obj.userData.photo; // a photo is shown flat and still
    this.frame(obj, this.still ? 0 : 0.25);
    this.obj = obj;
    this.spin = this.still ? 0 : -0.4;
    if (!this.running) { this.running = true; this.last = performance.now(); requestAnimationFrame(this.loop); }
  }
  stop() { this.running = false; }

  loop = (now) => {
    if (!this.running) return;
    const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    const w = this.canvas.clientWidth, h = this.canvas.clientHeight;
    if (w && h && (this.canvas.width !== Math.round(w * this.dpr()) || this.canvas.height !== Math.round(h * this.dpr()))) {
      this.r.setPixelRatio(this.dpr()); this.r.setSize(w, h, false);
      this.cam.aspect = w / h; this.cam.updateProjectionMatrix();
    }
    if (this.still) this.spin = 0;
    else if (!this.drag) this.spin += dt * 0.5;
    this.holder.rotation.y = this.spin;
    this.r.render(this.scene, this.cam);
    requestAnimationFrame(this.loop);
  };
  dpr() { return Math.min(2, devicePixelRatio); }
}
