import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { canvasTex, FONT } from './textures.js';

// Textures and props modelled on the real shop video: tile floor, zebra
// blinds, product boxes, lit letters, Christmas decorations, smart bike.

const std = (color, roughness = 0.6, metalness = 0, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra });

export function tileFloorTex() {
  return canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#d6ccba'; g.fillRect(0, 0, w, w);
    const img = g.getImageData(0, 0, w, w);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 8;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n * 0.8;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = '#b9ae9b'; g.lineWidth = 4; g.strokeRect(0, 0, w, w);
  }, { repeat: [14, 17] });
}

export function blindsTex() {
  return canvasTex(64, 512, (g, w, h) => {
    const band = h / 16;
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? '#3d4048' : '#5c606a';
      g.fillRect(0, i * band, w, band);
      g.fillStyle = 'rgba(255,255,255,.06)'; g.fillRect(0, i * band, w, 2);
    }
  }, { repeat: [1, 3] });
}

export function boxTex(accent = '#16a3ff') {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#4a4d52'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#2c2e32'; g.fillRect(28, 40, 200, 150);
    g.strokeStyle = accent; g.lineWidth = 10;
    g.beginPath(); g.arc(128, 115, 52, 0, Math.PI * 2); g.stroke();
    g.fillStyle = '#e9ecef'; g.font = `700 30px ${FONT}`; g.textAlign = 'center';
    g.fillText('GARMIN', 128, 230);
  });
}

export function letterTex(text, color = '#ffffff', bg = null, weight = 600) {
  return canvasTex(1024, 192, (g, w, h) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `${weight} 150px ${FONT}`;
    g.fillText(text.split('').join(' '), w / 2, h / 2 + 8);
  });
}

// Rows of boxed watches on a shelf (instanced).
export function boxRow(parent, x0, x1, y, z, depthRows = 2, seed = 0) {
  const geo = new RoundedBoxGeometry(0.1, 0.1, 0.1, 1, 0.006);
  const accents = ['#16a3ff', '#ff8a1f', '#2fbf71', '#e2489b', '#f2c230'];
  const mats = accents.map((a) => std('#ffffff', 0.6, 0, { map: boxTex(a) }));
  const per = Math.floor((x1 - x0) / 0.115);
  const m = new THREE.Object3D();
  const list = [];
  for (let r = 0; r < depthRows; r++) for (let i = 0; i < per; i++) {
    list.push([x0 + 0.06 + i * 0.115, y + 0.05, z - r * 0.12, (i + r + seed) % mats.length]);
  }
  for (let k = 0; k < mats.length; k++) {
    const mine = list.filter((l) => l[3] === k);
    if (!mine.length) continue;
    const inst = new THREE.InstancedMesh(geo, mats[k], mine.length);
    mine.forEach(([x, yy, zz], j) => { m.position.set(x, yy, zz); m.rotation.y = 0; m.updateMatrix(); inst.setMatrixAt(j, m.matrix); });
    inst.castShadow = true;
    parent.add(inst);
  }
}

export function santa() {
  const g = new THREE.Group();
  const red = std('#c3201f', 0.8), white = std('#f4f1ea', 0.9), black = std('#1b1b1b', 0.6), skin = std('#f0c9a8', 0.8);
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.36, 20), red); body.position.y = 0.36; g.add(body);
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.2, 12), red); leg.position.set(sx * 0.06, 0.12, 0); g.add(leg);
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.11), black); boot.position.set(sx * 0.06, 0.025, 0.02); g.add(boot);
  }
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.135, 0.135, 0.04, 20), black); belt.position.y = 0.3; g.add(belt);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), skin); head.position.y = 0.6; g.add(head);
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 12, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), white); beard.position.set(0, 0.6, 0.02); g.add(beard);
  const hat = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.16, 16), red); hat.position.y = 0.72; hat.rotation.z = 0.3; g.add(hat);
  const pom = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), white); pom.position.set(-0.05, 0.79, 0); g.add(pom);
  const gift = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), std('#d9a531', 0.4, 0.4)); gift.position.set(0.14, 0.45, 0.05); g.add(gift);
  g.traverse((o) => { o.castShadow = true; });
  return g;
}

export function tree() {
  const g = new THREE.Group();
  const green = std('#2f5d34', 0.9);
  for (let i = 0; i < 5; i++) {
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.62 - i * 0.11, 0.6, 18), green);
    c.position.y = 0.55 + i * 0.36; c.castShadow = true; g.add(c);
  }
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.3, 10), std('#5a3d26')); trunk.position.y = 0.15; g.add(trunk);
  const balls = ['#c3201f', '#d9a531', '#e8e8e8'];
  for (let i = 0; i < 34; i++) {
    const t = Math.random(), a = Math.random() * Math.PI * 2;
    const y = 0.45 + t * 1.6, r = (1 - t) * 0.55 + 0.04;
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), std(balls[i % 3], 0.25, 0.5));
    b.position.set(Math.cos(a) * r, y, Math.sin(a) * r); g.add(b);
  }
  const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.08), new THREE.MeshBasicMaterial({ color: '#ffd75a', toneMapped: false }));
  star.position.y = 2.22; g.add(star);
  return g;
}

// A garland: fuzzy green blobs with red/gold baubles along a sagging curve.
export function garland(a, b, sag = 0.18, count = 40) {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(0.06, 8, 6);
  const inst = new THREE.InstancedMesh(geo, std('#d9e3da', 1.0), count * 2);
  const m = new THREE.Object3D();
  for (let i = 0; i < count * 2; i++) {
    const t = i / (count * 2 - 1);
    m.position.lerpVectors(a, b, t);
    m.position.y -= Math.sin(t * Math.PI) * sag;
    m.position.x += (Math.random() - 0.5) * 0.05; m.position.y += (Math.random() - 0.5) * 0.05; m.position.z += (Math.random() - 0.5) * 0.05;
    m.scale.setScalar(0.8 + Math.random() * 0.6); m.updateMatrix();
    inst.setMatrixAt(i, m.matrix);
  }
  g.add(inst);
  const cols = ['#c3201f', '#d9a531', '#2f5d34'];
  for (let i = 1; i < count / 4; i++) {
    const t = i / (count / 4);
    const p = new THREE.Vector3().lerpVectors(a, b, t);
    p.y -= Math.sin(t * Math.PI) * sag + 0.08;
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 8), std(cols[i % 3], 0.25, 0.5));
    s.position.copy(p); g.add(s);
  }
  return g;
}

export function smartBike() {
  const g = new THREE.Group();
  const black = std('#1b1c1f', 0.45, 0.3), dark = std('#2a2c30', 0.6, 0.2), blue = std('#1c6fd1', 0.5);
  const tube = (len, r = 0.025) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 12), black);
  // feet
  for (const z of [-0.5, 0.5]) { const f = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.05, 0.08, 2, 0.02), dark); f.position.set(0, 0.025, z); g.add(f); }
  const spine = tube(1.0, 0.035); spine.rotation.x = Math.PI / 2; spine.position.y = 0.08; g.add(spine);
  const post = tube(0.65, 0.04); post.position.set(0, 0.4, -0.25); post.rotation.x = -0.25; g.add(post);
  const seatPost = tube(0.35); seatPost.position.set(0, 0.85, -0.33); g.add(seatPost);
  const saddle = new THREE.Mesh(new RoundedBoxGeometry(0.14, 0.05, 0.26, 2, 0.02), black); saddle.position.set(0, 1.03, -0.35); g.add(saddle);
  const fork = tube(0.85, 0.04); fork.position.set(0, 0.5, 0.35); fork.rotation.x = 0.3; g.add(fork);
  const top = tube(0.7); top.rotation.x = Math.PI / 2 + 0.1; top.position.set(0, 0.88, 0.05); g.add(top);
  const bar = tube(0.42, 0.018); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.95, 0.5); g.add(bar);
  const fly = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 32), dark); fly.rotation.z = Math.PI / 2; fly.position.set(0, 0.35, 0.1); g.add(fly);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.008, 8, 40), blue); ring.rotation.y = Math.PI / 2; ring.position.set(0.032, 0.35, 0.1); g.add(ring);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}

export function stool() {
  const g = new THREE.Group();
  const seat = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.08, 0.36, 2, 0.03), std('#4a4b4e', 0.7));
  seat.position.y = 0.72; g.add(seat);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.68, 12), std('#c9ccd0', 0.2, 0.9)); pole.position.y = 0.36; g.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 0.02, 24), std('#c9ccd0', 0.2, 0.9)); base.position.y = 0.01; g.add(base);
  const foot = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.01, 8, 24), std('#c9ccd0', 0.2, 0.9)); foot.rotation.x = Math.PI / 2; foot.position.y = 0.3; g.add(foot);
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  return g;
}
