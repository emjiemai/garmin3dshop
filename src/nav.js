import * as THREE from 'three';
import { BOUNDS } from './store.js';

// Grid A* over the shop floor + chevrons drawn on the floor along the route.
const CELL = 0.25, PAD = 0.42;

export class Nav {
  constructor(scene, colliders) {
    this.cols = Math.ceil((BOUNDS.maxX - BOUNDS.minX) / CELL);
    this.rows = Math.ceil((BOUNDS.maxZ - BOUNDS.minZ) / CELL);
    this.block = new Uint8Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) {
      const x = BOUNDS.minX + (c + 0.5) * CELL, z = BOUNDS.minZ + (r + 0.5) * CELL;
      let b = x < BOUNDS.minX + PAD || x > BOUNDS.maxX - PAD || z < BOUNDS.minZ + PAD || z > BOUNDS.maxZ - PAD;
      for (const k of colliders) if (!b && x > k.minX - PAD && x < k.maxX + PAD && z > k.minZ - PAD && z < k.maxZ + PAD) b = true;
      this.block[r * this.cols + c] = b ? 1 : 0;
    }

    const shape = new THREE.Shape();
    shape.moveTo(-0.16, -0.1); shape.lineTo(0, 0.08); shape.lineTo(0.16, -0.1); shape.lineTo(0.16, -0.02); shape.lineTo(0, 0.16); shape.lineTo(-0.16, -0.02);
    const geo = new THREE.ShapeGeometry(shape);
    geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({ color: '#16a3ff', transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false });
    this.max = 160;
    this.arrows = new THREE.InstancedMesh(geo, this.mat, this.max);
    this.arrows.count = 0;
    this.arrows.frustumCulled = false;
    this.arrows.renderOrder = 2;
    scene.add(this.arrows);

    this.beacon = new THREE.Group();
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 40), this.mat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.012;
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 2.6, 32, 1, true),
      new THREE.MeshBasicMaterial({ color: '#16a3ff', transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
    col.position.y = 1.3;
    this.beacon.add(ring, col);
    this.beacon.visible = false;
    scene.add(this.beacon);

    this.path = null; this.target = null; this.t = 0;
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._v = new THREE.Vector3(); this._s = new THREE.Vector3(1, 1, 1);
  }

  cellOf(x, z) {
    return [
      THREE.MathUtils.clamp(Math.floor((x - BOUNDS.minX) / CELL), 0, this.cols - 1),
      THREE.MathUtils.clamp(Math.floor((z - BOUNDS.minZ) / CELL), 0, this.rows - 1),
    ];
  }
  free(c, r) { return c >= 0 && r >= 0 && c < this.cols && r < this.rows && !this.block[r * this.cols + c]; }

  nearestFree(c, r) {
    if (this.free(c, r)) return [c, r];
    for (let d = 1; d < 20; d++) for (let dr = -d; dr <= d; dr++) for (let dc = -d; dc <= d; dc++) {
      if (Math.max(Math.abs(dr), Math.abs(dc)) === d && this.free(c + dc, r + dr)) return [c + dc, r + dr];
    }
    return [c, r];
  }

  find(from, to) {
    const [sc, sr] = this.nearestFree(...this.cellOf(from.x, from.y));
    const [gc, gr] = this.nearestFree(...this.cellOf(to.x, to.y));
    const N = this.cols * this.rows, start = sr * this.cols + sc, goal = gr * this.cols + gc;
    const g = new Float32Array(N).fill(Infinity), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
    const open = [start]; g[start] = 0;
    const h = (i) => Math.hypot((i % this.cols) - gc, Math.floor(i / this.cols) - gr);
    const f = new Float32Array(N).fill(Infinity); f[start] = h(start);
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur === goal) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      const cc = cur % this.cols, cr = Math.floor(cur / this.cols);
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        if (!dr && !dc) continue;
        const nc = cc + dc, nr = cr + dr;
        if (!this.free(nc, nr)) continue;
        if (dr && dc && (!this.free(cc + dc, cr) || !this.free(cc, cr + dr))) continue;
        const ni = nr * this.cols + nc, cost = g[cur] + (dr && dc ? Math.SQRT2 : 1);
        if (cost < g[ni]) { g[ni] = cost; f[ni] = cost + h(ni); came[ni] = cur; open.push(ni); }
      }
    }
    if (came[goal] === -1 && goal !== start) return null;
    const pts = [];
    for (let i = goal; i !== -1; i = came[i]) {
      pts.push(new THREE.Vector2(BOUNDS.minX + ((i % this.cols) + 0.5) * CELL, BOUNDS.minZ + (Math.floor(i / this.cols) + 0.5) * CELL));
      if (i === start) break;
    }
    pts.reverse();
    return this.smooth(pts);
  }

  // Drop waypoints that have a clear straight line to a later one.
  smooth(pts) {
    if (pts.length < 3) return pts;
    const out = [pts[0]];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !this.clear(pts[i], pts[j])) j--;
      out.push(pts[j]); i = j;
    }
    return out;
  }
  clear(a, b) {
    const n = Math.ceil(a.distanceTo(b) / (CELL * 0.5));
    for (let k = 0; k <= n; k++) {
      const x = a.x + (b.x - a.x) * (k / n), z = a.y + (b.y - a.y) * (k / n);
      if (!this.free(...this.cellOf(x, z))) return false;
    }
    return true;
  }

  go(from, target, focus) {
    this.target = target.clone();
    this.focus = focus?.clone() ?? null;
    this.path = this.find(from, target);
    this.beacon.visible = true;
    this.beacon.position.set(target.x, 0, target.y);
    return !!this.path;
  }

  stop() {
    this.path = null; this.target = null;
    this.arrows.count = 0; this.beacon.visible = false;
  }

  get active() { return !!this.target; }

  // Returns true once the shopper reaches the target.
  update(dt, pos) {
    if (!this.target) return false;
    this.t += dt;
    if (pos.distanceTo(this.target) < 0.9) { this.stop(); return true; }
    // re-plan occasionally from where the shopper actually is
    if (!this.path || (this._replan = (this._replan || 0) + dt) > 0.5) {
      this._replan = 0;
      this.path = this.find(pos, this.target);
    }
    const pts = [pos.clone(), ...(this.path?.slice(1) ?? [this.target])];
    let n = 0;
    const spacing = 0.55, off = (this.t * 0.9) % spacing;
    let carry = off + 0.6;
    for (let i = 0; i < pts.length - 1 && n < this.max; i++) {
      const a = pts[i], b = pts[i + 1];
      const seg = a.distanceTo(b);
      const ang = Math.atan2(b.x - a.x, b.y - a.y) + Math.PI; // chevron tip is -z after rotateX
      this._q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, ang);
      let s = carry;
      for (; s < seg && n < this.max; s += spacing) {
        const k = s / seg;
        this._v.set(a.x + (b.x - a.x) * k, 0.015, a.y + (b.y - a.y) * k);
        this._m.compose(this._v, this._q, this._s);
        this.arrows.setMatrixAt(n++, this._m);
      }
      carry = s - seg;
    }
    this.arrows.count = n;
    this.arrows.instanceMatrix.needsUpdate = true;
    const pulse = 1 + Math.sin(this.t * 4) * 0.08;
    this.beacon.scale.set(pulse, 1, pulse);
    return false;
  }
}
