import * as THREE from 'three';
import { BOUNDS } from './store.js';

const EYE = 1.62, RADIUS = 0.32, WALK = 2.3, RUN = 4.2;

export class Player {
  constructor(camera, dom, colliders) {
    this.camera = camera;
    this.dom = dom;
    this.colliders = colliders;
    this.pos = new THREE.Vector2(0, 0);
    this.vel = new THREE.Vector2();
    this.yaw = 0; this.pitch = -0.12;
    this.turn = { x: 0, y: 0 }; // looking around still to be played out
    this.keys = new Set();
    this.locked = false;
    this.enabled = false;
    this.bobT = 0; this.bobAmt = 0;
    this.settings = { sens: 1, invert: false, bob: true };
    this.touchMove = new THREE.Vector2(); // joystick, -1…1

    camera.rotation.order = 'YXZ';

    document.addEventListener('pointerlockchange', () => {
      this.locked = document.pointerLockElement === dom;
      this.onLockChange?.(this.locked);
    });
    document.addEventListener('mousemove', (e) => {
      if (!this.locked) return;
      this.look(e.movementX, e.movementY);
    });
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement) return;
      this.keys.add(e.code);
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
  }

  look(dx, dy, scale = 0.0022) {
    const s = scale * this.settings.sens;
    this.turn.x -= dx * s;
    this.turn.y -= dy * s * (this.settings.invert ? -1 : 1);
  }

  lock() { if (!this.locked) this.dom.requestPointerLock?.()?.catch?.(() => {}); }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  place(x, z, yaw) { this.pos.set(x, z); this.yaw = yaw; this.vel.set(0, 0); this.turn.x = this.turn.y = 0; }

  update(dt) {
    // Mouse and finger moves arrive in uneven lumps: play them out over the
    // next couple of frames so the view glides instead of jerking.
    const glide = 1 - Math.exp(-dt * 45), yawBy = this.turn.x * glide, pitchBy = this.turn.y * glide;
    this.turn.x -= yawBy; this.turn.y -= pitchBy; this.yaw += yawBy;
    this.pitch = THREE.MathUtils.clamp(this.pitch + pitchBy, -1.35, 1.25);
    const k = this.keys;
    let fx = 0, fz = 0;
    if (this.enabled) {
      if (k.has('KeyW') || k.has('ArrowUp')) fz += 1;
      if (k.has('KeyS') || k.has('ArrowDown')) fz -= 1;
      if (k.has('KeyA') || k.has('ArrowLeft')) fx -= 1;
      if (k.has('KeyD') || k.has('ArrowRight')) fx += 1;
      fx += this.touchMove.x; fz += this.touchMove.y;
    }
    const len = Math.hypot(fx, fz);
    if (len > 1) { fx /= len; fz /= len; }
    const speed = k.has('ShiftLeft') || k.has('ShiftRight') ? RUN : WALK;
    // camera looks down -z at yaw 0
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const tx = (fx * cos - fz * sin) * speed;
    const tz = (-fx * sin - fz * cos) * speed;
    const a = 1 - Math.exp(-dt * 12);
    this.vel.x += (tx - this.vel.x) * a;
    this.vel.y += (tz - this.vel.y) * a;

    this.move(this.vel.x * dt, 0);
    this.move(0, this.vel.y * dt);

    const moving = this.vel.length();
    this.bobT += dt * moving * 3.4;
    this.bobAmt += ((this.settings.bob && moving > 0.3 ? 1 : 0) - this.bobAmt) * Math.min(1, dt * 6);
    const bob = Math.sin(this.bobT) * 0.028 * this.bobAmt * Math.min(1, moving / WALK);

    this.camera.position.set(this.pos.x, EYE + bob, this.pos.y);
    this.camera.rotation.set(this.pitch, this.yaw, Math.sin(this.bobT * 0.5) * 0.004 * this.bobAmt);
    return moving;
  }

  move(dx, dz) {
    const p = this.pos;
    p.x += dx; p.y += dz;
    p.x = THREE.MathUtils.clamp(p.x, BOUNDS.minX + RADIUS, BOUNDS.maxX - RADIUS);
    p.y = THREE.MathUtils.clamp(p.y, BOUNDS.minZ + RADIUS, BOUNDS.maxZ - RADIUS);
    for (const c of this.colliders) {
      const nx = THREE.MathUtils.clamp(p.x, c.minX, c.maxX);
      const nz = THREE.MathUtils.clamp(p.y, c.minZ, c.maxZ);
      const ddx = p.x - nx, ddz = p.y - nz;
      const d2 = ddx * ddx + ddz * ddz;
      if (d2 < RADIUS * RADIUS) {
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          p.x = nx + (ddx / d) * RADIUS;
          p.y = nz + (ddz / d) * RADIUS;
        } else if (dx || dz) {
          p.x -= dx; p.y -= dz; // started inside: step back
        }
      }
    }
  }
}
