import * as THREE from 'three';

export const FONT = '"Barlow Condensed", "Barlow", system-ui, sans-serif';
export const FONT_BODY = '"Barlow", system-ui, sans-serif';

let maxAniso = 4;
export const setMaxAniso = (n) => { maxAniso = n; };

export function canvasTex(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  draw(g, w, h);
  const tex = new THREE.CanvasTexture(c);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (repeat) { tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(...repeat); }
  return tex;
}

function rr(g, x, y, w, h, r) {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

// ── Watch faces ─────────────────────────────────────────
export function watchFaceTex(look, seed = 0, res = 512) {
  return canvasTex(res, res, (g) => {
    const W = 512; g.scale(res / W, res / W);
    const c = W / 2;
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
    const acc = look.accent;
    const mip = look.face === 'mip';
    if (look.face === 'classic') return classicFace(g, W, look);
    if (look.face === 'golf') return golfFace(g, W, acc);

    if (mip) { // memory-in-pixel screens look muted and slightly grey
      const grd = g.createRadialGradient(c, c, 40, c, c, c);
      grd.addColorStop(0, '#2a2d2b'); grd.addColorStop(1, '#151716');
      g.fillStyle = grd; g.fillRect(0, 0, W, W);
    }
    // progress ring
    g.lineCap = 'round';
    g.lineWidth = 22;
    g.strokeStyle = mip ? '#3a3e3b' : '#1c1f24';
    g.beginPath(); g.arc(c, c, c - 30, Math.PI * 0.75, Math.PI * 2.25); g.stroke();
    g.strokeStyle = acc;
    const p = 0.45 + ((seed * 37) % 40) / 100;
    g.beginPath(); g.arc(c, c, c - 30, Math.PI * 0.75, Math.PI * (0.75 + 1.5 * p)); g.stroke();
    // time
    g.fillStyle = mip ? '#e7eadf' : '#fff';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 150px ${FONT}`;
    const hh = 9 + (seed % 3), mm = (seed * 13) % 60;
    g.fillText(`${hh}:${String(mm).padStart(2, '0')}`, c, c - 10);
    g.font = `500 40px ${FONT}`;
    g.fillStyle = acc;
    g.fillText(['TUE 11', 'WED 12', 'FRI 14', 'SUN 16'][seed % 4], c, c - 115);
    // data fields
    g.font = `600 46px ${FONT}`;
    g.fillStyle = mip ? '#d3d7cc' : '#cfd4da';
    g.fillText(`♥ ${58 + (seed % 20)}`, c - 85, c + 105);
    g.fillText(`${(6 + (seed % 9)) * 1000 + 412}`, c + 85, c + 105);
    g.font = `500 30px ${FONT}`;
    g.fillStyle = '#7d8590';
    g.fillText('BPM', c - 85, c + 145);
    g.fillText('STEPS', c + 85, c + 145);
    // body-battery dots
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i < 3 + (seed % 3) ? acc : '#333';
      g.beginPath(); g.arc(c - 60 + i * 30, c + 200, 8, 0, Math.PI * 2); g.fill();
    }
  });
}

function classicFace(g, W, look) {
  const c = W / 2;
  const grd = g.createRadialGradient(c, c, 20, c, c, c);
  grd.addColorStop(0, '#f6f1ea'); grd.addColorStop(1, '#d9d1c4');
  g.fillStyle = grd; g.fillRect(0, 0, W, W);
  g.strokeStyle = '#4b4540'; g.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const a = (i / 60) * Math.PI * 2, big = i % 5 === 0;
    g.lineWidth = big ? 8 : 3;
    const r0 = c - (big ? 70 : 52), r1 = c - 34;
    g.beginPath(); g.moveTo(c + Math.sin(a) * r0, c - Math.cos(a) * r0); g.lineTo(c + Math.sin(a) * r1, c - Math.cos(a) * r1); g.stroke();
  }
  g.fillStyle = '#4b4540'; g.font = `500 34px ${FONT}`; g.textAlign = 'center';
  g.fillText('GARMIN', c, c - 90);
  const hand = (a, len, w, col) => {
    g.strokeStyle = col; g.lineWidth = w;
    g.beginPath(); g.moveTo(c, c); g.lineTo(c + Math.sin(a) * len, c - Math.cos(a) * len); g.stroke();
  };
  hand(Math.PI * 2 * (10.15 / 12), 120, 14, '#2a2522');
  hand(Math.PI * 2 * (9 / 60), 175, 9, '#2a2522');
  g.fillStyle = look.accent === '#e8e8e8' ? '#b08d57' : '#2a2522';
  g.beginPath(); g.arc(c, c, 14, 0, Math.PI * 2); g.fill();
}

function golfFace(g, W, acc) {
  const c = W / 2;
  g.fillStyle = '#0a2a12'; g.fillRect(0, 0, W, W);
  // fairway
  g.fillStyle = '#2f8f3a';
  g.beginPath(); g.ellipse(c + 20, c + 10, 90, 200, 0.25, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7fd36b';
  g.beginPath(); g.ellipse(c + 60, c - 150, 60, 45, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#e8d9a0';
  g.beginPath(); g.ellipse(c - 40, c - 60, 30, 18, 0.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff'; g.font = `700 90px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('148', c - 70, c + 140);
  g.font = `500 34px ${FONT}`; g.fillStyle = acc;
  g.fillText('HOLE 7 · PAR 4', c, 70);
}

// ── Device screens ──────────────────────────────────────
export function mapScreenTex(seed = 0) {
  return canvasTex(256, 448, (g, w, h) => {
    g.fillStyle = '#e9efe3'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#cfe3c2';
    for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse((i * 71 + seed * 13) % w, (i * 113) % h, 60, 40, i, 0, 7); g.fill(); }
    g.strokeStyle = '#ffffff'; g.lineWidth = 10;
    for (let i = 0; i < 6; i++) { g.beginPath(); g.moveTo(0, i * 90 + 20); g.bezierCurveTo(90, i * 90 - 30, 160, i * 90 + 70, w, i * 90 + 10); g.stroke(); }
    g.strokeStyle = '#d4247a'; g.lineWidth = 9; g.lineJoin = 'round';
    g.beginPath(); g.moveTo(40, h - 40); g.lineTo(90, 300); g.lineTo(70, 220); g.lineTo(150, 160); g.lineTo(190, 60); g.stroke();
    g.fillStyle = '#111'; g.fillRect(0, h - 70, w, 70);
    g.fillStyle = '#fff'; g.font = `600 40px ${FONT}`; g.textAlign = 'center';
    g.fillText('32.4 km/h', w / 2, h - 22);
  });
}

export function dataScreenTex(accent = '#2fbf71') {
  return canvasTex(256, 448, (g, w, h) => {
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, w, h);
    const rows = [['SPEED', '31.8'], ['POWER', '248 W'], ['HR', '142'], ['DIST', '42.6 km']];
    rows.forEach(([k, v], i) => {
      const y = i * (h / 4);
      g.fillStyle = i % 2 ? '#15181d' : '#0d0f12'; g.fillRect(0, y, w, h / 4);
      g.fillStyle = accent; g.font = `600 24px ${FONT}`; g.textAlign = 'left'; g.fillText(k, 14, y + 32);
      g.fillStyle = '#fff'; g.font = `600 60px ${FONT}`; g.textAlign = 'right'; g.fillText(v, w - 14, y + 92);
    });
  });
}

// Topo map as on the GPSMAP screens in Garmin's photos: green terrain with
// brown contours, a lake and stream, a magenta track, a white title bar on top
// and a data strip. Drawn once and shared by every handheld.
let handheldTex;
export function handheldScreenTex() {
  return (handheldTex ??= canvasTex(256, 400, (g, w, h) => {
    g.fillStyle = '#cfe3b4'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#b5d496'; for (const [x, y, rx, ry] of [[60, 160, 70, 40], [190, 260, 80, 50], [120, 330, 60, 30]]) { g.beginPath(); g.ellipse(x, y, rx, ry, 0.5, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(140,100,60,.55)'; g.lineWidth = 1.5;
    for (let k = 0; k < 16; k++) { g.beginPath(); for (let x = -10; x <= w + 10; x += 8) g.lineTo(x, 70 + k * 20 + Math.sin(x / 34 + k * 0.6) * 12 + Math.sin(x / 13 + k) * 3); g.stroke(); }
    g.fillStyle = '#8fc3ea'; g.beginPath(); g.ellipse(70, 300, 30, 18, -0.3, 0, 7); g.fill();
    g.strokeStyle = '#5aa6e0'; g.lineWidth = 3; g.beginPath(); g.moveTo(70, 300); g.bezierCurveTo(110, 260, 90, 200, 150, 150); g.stroke();
    g.strokeStyle = '#b3227a'; g.lineWidth = 5; g.setLineDash([10, 5]); g.beginPath(); g.moveTo(30, 380); g.bezierCurveTo(80, 300, 160, 290, 140, 210); g.bezierCurveTo(125, 150, 200, 120, 230, 70); g.stroke(); g.setLineDash([]);
    g.fillStyle = '#1d1f22'; g.beginPath(); g.moveTo(140, 196); g.lineTo(130, 222); g.lineTo(140, 216); g.lineTo(150, 222); g.closePath(); g.fill();
    g.fillStyle = '#f7f7f5'; g.fillRect(0, 0, w, 54); g.fillStyle = '#2b2d31'; g.font = `600 26px ${FONT}`; g.fillText('Camp Muir', 12, 36);
    g.fillStyle = '#5c6068'; g.font = `500 18px ${FONT}`; g.fillText('2.1 km', w - 70, 36);
    g.fillStyle = 'rgba(255,255,255,.9)'; g.fillRect(0, h - 44, w, 44); g.fillStyle = '#2b2d31'; g.font = `600 20px ${FONT}`; g.fillText('2 431 m     N 41.31°', 12, h - 16);
  }));
}

// STRIKER Vivid split screen as in Garmin's photo: ClearVü and SideVü sonar
// on top, the Quickdraw chart and the classic sonar below, depth in the middle.
let strikerTex;
export function strikerScreenTex() {
  return (strikerTex ??= canvasTex(512, 292, (g, w, h) => {
    const hw = w / 2, hh = h / 2;
    let gr = g.createLinearGradient(0, 0, hw, 0); gr.addColorStop(0, '#5a1d6e'); gr.addColorStop(0.6, '#b0306a'); gr.addColorStop(1, '#2a0a30');
    g.fillStyle = gr; g.fillRect(0, 0, hw, hh);
    for (let y = 0; y < hh; y += 3) { g.fillStyle = `rgba(255,${150 + (y % 60)},40,${0.15 + 0.5 * Math.abs(Math.sin(y / 9))})`; g.fillRect(hw * 0.62 + Math.sin(y / 7) * 8, y, hw * 0.3, 3); }
    g.fillStyle = '#1a0612'; g.fillRect(hw, 0, hw, hh);
    for (let n = 0; n < 900; n++) { const x = hw + hw * 0.5 + (Math.random() - 0.3) * hw * 0.9, y = Math.random() * hh; g.fillStyle = `hsl(${15 + Math.random() * 30},95%,${35 + Math.random() * 30}%)`; g.fillRect(x, y, 3, 3); }
    g.fillStyle = '#ffffff'; g.fillRect(hw + 2, 0, 2, hh);
    g.fillStyle = '#f0e36a'; g.fillRect(0, hh, hw, hh); g.fillStyle = '#f7f7f2';
    g.beginPath(); g.moveTo(hw * 0.35, hh); g.bezierCurveTo(hw * 0.6, hh + 40, hw * 0.4, h - 40, hw, h - 20); g.lineTo(hw, hh); g.fill();
    g.strokeStyle = 'rgba(60,60,60,.6)'; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(hw * 0.4 + i * 14, hh); g.bezierCurveTo(hw * 0.62 + i * 10, hh + 40, hw * 0.45 + i * 12, h - 40, hw, h - 30 + i * 6); g.stroke(); }
    g.fillStyle = '#2fbf71'; g.beginPath(); g.arc(hw * 0.25, hh + 40, 12, 0, 7); g.fill();
    gr = g.createLinearGradient(0, hh, 0, h); gr.addColorStop(0, '#0a2f6e'); gr.addColorStop(1, '#0b4fa0');
    g.fillStyle = gr; g.fillRect(hw, hh, hw, hh);
    g.strokeStyle = '#ffd23a'; g.lineWidth = 5; g.beginPath(); for (let x = 0; x <= hw; x += 6) g.lineTo(hw + x, h - 30 + Math.sin(x / 26) * 7); g.stroke();
    g.fillStyle = '#d9542a'; for (let x = hw + 6; x < w; x += 4) g.fillRect(x, h - 26 + Math.sin((x - hw) / 26) * 7, 4, 26);
    g.strokeStyle = '#ff7a3a'; g.lineWidth = 3; for (const [x, y] of [[0.3, 0.45], [0.55, 0.62], [0.72, 0.4]]) { g.beginPath(); g.arc(hw + hw * x, hh + hh * y, 8, Math.PI, 0); g.stroke(); }
    g.fillStyle = '#ffffff'; g.fillRect(0, hh - 1, w, 2);
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(hw - 6, hh + 4, 96, 50); g.fillStyle = '#fff'; g.font = `700 34px ${FONT}`; g.fillText('36.0', hw, hh + 38); g.font = `600 14px ${FONT}`; g.fillText('ft  57.8°F', hw + 2, hh + 52);
  }));
}

export function monoScreenTex(colour) {
  return canvasTex(128, 96, (g, w, h) => {
    g.fillStyle = colour ? '#0d1a26' : '#9aa596'; g.fillRect(0, 0, w, h);
    g.fillStyle = colour ? '#7fd1ff' : '#1f2620';
    g.font = `600 22px ${FONT}`; g.fillText('SOS  ✉ 3', 10, 30);
    g.fillRect(10, 44, 108, 4);
    g.font = `500 18px ${FONT}`; g.fillText('Tracking ON', 10, 74);
  });
}

// ── Store signage ───────────────────────────────────────
export function signTex(text, color, sub = '') {
  return canvasTex(1024, 192, (g, w, h) => {
    g.fillStyle = '#111316'; g.fillRect(0, 0, w, h);
    g.fillStyle = color; g.fillRect(0, h - 14, w, 14);
    g.fillStyle = '#fff'; g.textBaseline = 'middle';
    g.font = `700 96px ${FONT}`; g.textAlign = 'left';
    g.fillText(text.toUpperCase(), 48, h / 2 - (sub ? 12 : 0));
    if (sub) { g.font = `500 34px ${FONT_BODY}`; g.fillStyle = '#9aa3ad'; g.fillText(sub, 52, h / 2 + 52); }
  });
}

// Back-wall poster behind each product: name, tagline, colour wash.
export function posterTex(p, catColor, tagline) {
  return canvasTex(512, 640, (g, w, h) => {
    const grd = g.createLinearGradient(0, 0, 0, h);
    grd.addColorStop(0, '#1a1d22'); grd.addColorStop(1, '#0e1013');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
    const glow = g.createRadialGradient(w / 2, h * 0.72, 10, w / 2, h * 0.72, w * 0.7);
    glow.addColorStop(0, hexA(p.look?.accent || catColor, 0.32)); glow.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = glow; g.fillRect(0, 0, w, h);
    g.fillStyle = catColor; g.fillRect(40, 48, 64, 8);
    g.fillStyle = '#fff'; g.textAlign = 'left';
    g.font = `700 64px ${FONT}`;
    wrap(g, p.name, 40, 130, w - 80, 66);
    g.font = `500 30px ${FONT_BODY}`; g.fillStyle = '#b8c0ca';
    wrap(g, tagline, 40, 300, w - 80, 38);
  });
}

// Every price tag in the shop is one cell of a shared picture: one texture,
// one draw call. A tag is drawn at 512 × 288 and scaled into its cell.
export const TAG = { w: 320, h: 180, cols: 6 };
export function priceTagAtlas(count) {
  const c = document.createElement('canvas');
  c.width = TAG.w * TAG.cols; c.height = TAG.h * Math.max(1, Math.ceil(count / TAG.cols));
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
  return tex;
}
export function drawPriceTag(tex, i, p, name, priceStr, oldStr, unit) {
  const g = tex.image.getContext('2d'), x = (i % TAG.cols) * TAG.w, y = Math.floor(i / TAG.cols) * TAG.h;
  g.save(); g.clearRect(x, y, TAG.w, TAG.h); g.translate(x, y); g.scale(TAG.w / 512, TAG.h / 288);
  priceTag(g, 512, 288, p, name, priceStr, oldStr, unit);
  g.restore(); tex.needsUpdate = true;
}
function priceTag(g, w, h, p, name, priceStr, oldStr, unit) {
    const sale = !!p.old;
    g.fillStyle = '#fff'; rr(g, 0, 0, w, h, 18); g.fill();
    if (sale) {
      g.fillStyle = '#e0352b'; rr(g, 0, 0, w, 64, [18, 18, 0, 0]); g.fill();
      g.fillStyle = '#fff'; g.font = `700 40px ${FONT}`; g.textBaseline = 'middle';
      g.fillText(`−${Math.round((1 - p.price / p.old) * 100)}%`, 24, 34);
      g.font = `500 32px ${FONT}`; g.textAlign = 'right';
      g.fillText(oldStr, w - 24, 34);
      g.strokeStyle = '#fff'; g.lineWidth = 3; const tw = g.measureText(oldStr).width;
      g.beginPath(); g.moveTo(w - 24 - tw, 36); g.lineTo(w - 24, 36); g.stroke();
      g.textAlign = 'left';
    }
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#0f1114'; g.font = `600 40px ${FONT}`;
    wrap(g, name, 24, sale ? 116 : 64, w - 48, 42, 2);
    g.font = `700 96px ${FONT}`; g.fillStyle = sale ? '#e0352b' : '#0f1114';
    { const fit = (w - 48) / g.measureText(priceStr).width; if (fit < 1) g.font = `700 ${Math.floor(96 * fit)}px ${FONT}`; }
    g.fillText(priceStr, 24, h - 34);
    const pw = g.measureText(priceStr).width;
    g.font = `500 34px ${FONT}`; g.fillStyle = '#5d6672';
    g.fillText(unit, 36 + pw, h - 38);
}

export function floorTex() {
  return canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#3a3d41'; g.fillRect(0, 0, w, w);
    const img = g.getImageData(0, 0, w, w);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 14;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    g.strokeStyle = 'rgba(0,0,0,.35)'; g.lineWidth = 3;
    g.strokeRect(0, 0, w, w);
    g.strokeStyle = 'rgba(255,255,255,.04)'; g.lineWidth = 1;
    g.strokeRect(3, 3, w - 6, w - 6);
  }, { repeat: [22, 15] });
}

export function wordmarkTex(name, line) {
  return canvasTex(2048, 512, (g, w, h) => {
    g.fillStyle = '#0d0f12'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `700 260px ${FONT}`;
    g.fillText(name.toUpperCase(), w / 2, h / 2 - 40);
    g.font = `500 70px ${FONT_BODY}`; g.fillStyle = '#16a3ff';
    g.fillText(line, w / 2, h / 2 + 150);
  });
}

function wrap(g, text, x, y, maxW, lh, maxLines = 4) {
  const words = text.split(' ');
  let line = '', n = 0;
  for (const word of words) {
    const test = line ? line + ' ' + word : word;
    if (g.measureText(test).width > maxW && line) {
      g.fillText(line, x, y); y += lh; line = word;
      if (++n >= maxLines - 1) break;
    } else line = test;
  }
  g.fillText(line, x, y);
}

function hexA(hex, a) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}

// ── fēnix 8 (from shop photos) ──────────────────────────
// The AMOLED face as shown on the display units: three ring gauges on the
// left, big two-tone time, date with battery, two green arcs on the right.
export function fenixFaceTex(res = 512) {
  return canvasTex(res, res, (g) => {
    const W = 512; g.scale(res / W, res / W);
    const c = W / 2, R = 256, G = '#43d15a', dim = '#2c5e35';
    g.fillStyle = '#000'; g.fillRect(0, 0, W, W);
    g.lineCap = 'round';
    // long arcs on the right: top one runs from 12 toward 3, lower one from 3 toward 6
    const arc = (r, a0, a1, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); g.arc(c, c, r, a0, a1); g.stroke(); };
    arc(R * 0.86, -Math.PI * 0.43, -Math.PI * 0.06, dim, 6); arc(R * 0.86, -Math.PI * 0.43, -Math.PI * 0.2, G, 6);
    arc(R * 0.86, Math.PI * 0.08, Math.PI * 0.42, dim, 6); arc(R * 0.86, Math.PI * 0.08, Math.PI * 0.27, G, 6);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = `600 22px ${FONT}`; g.fillStyle = '#cfd4cf';
    g.fillText('88', c + R * 0.17, c - R * 0.8); g.fillText('200', c + R * 0.12, c + R * 0.83);
    g.fillStyle = G; g.beginPath(); g.arc(c + R * 0.02, c - R * 0.8, 7, 0, Math.PI * 2); g.fill();
    // ring gauges
    const gauge = (x, y, val, sub, p) => {
      const r = R * 0.27;
      g.lineWidth = 5; g.strokeStyle = '#2b2f2c'; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = G; g.beginPath(); g.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p); g.stroke();
      g.fillStyle = G; g.beginPath(); g.arc(x, y - r * 0.5, 6, 0, Math.PI * 2); g.fill();
      g.fillStyle = '#f2f4f2'; g.font = `600 ${sub ? 34 : 40}px ${FONT}`; g.fillText(val, x, y + (sub ? 0 : 6));
      if (sub) { g.font = `600 20px ${FONT}`; g.fillStyle = '#c9cec9'; g.fillText(sub, x, y + 30); }
    };
    gauge(c - R * 0.22, c - R * 0.43, '82', 'HIGH', 0.62);
    gauge(c - R * 0.52, c, '80', '', 0.8);
    gauge(c - R * 0.2, c + R * 0.53, '7300', '', 0.73);
    // name, time, seconds, date
    g.font = `600 30px ${FONT}`; g.fillStyle = '#e8ebe8';
    g.save(); g.translate(c + R * 0.4, c - R * 0.33); g.letterSpacing = '4px'; g.fillText('FĒNIX', 0, 0); g.restore();
    g.font = `500 118px ${FONT}`; g.textAlign = 'right'; g.fillStyle = '#f4f5f4'; g.fillText('10', c + R * 0.27, c + 4);
    g.textAlign = 'left'; g.fillStyle = G; g.fillText('10', c + R * 0.28, c + 4);
    g.font = `500 34px ${FONT}`; g.fillStyle = '#cfd4cf'; g.fillText('38', c + R * 0.78, c - 2);
    g.font = `600 32px ${FONT}`; g.fillStyle = '#e8ebe8'; g.fillText('SAT 01', c + R * 0.2, c + R * 0.36);
    g.fillStyle = G; rr(g, c - R * 0.02, c + R * 0.36 - 8, 30, 16, 3); g.fill();
  });
}

// Black minute ring printed under the bezel: ticks every minute, numbers every
// five. Mapped flat onto a ring whose outer edge is the texture's edge.
export function minuteRingTex(res = 512, inner = 0.91) {
  return canvasTex(res, res, (g) => {
    const W = 512; g.scale(res / W, res / W);
    const c = W / 2;
    g.fillStyle = '#0c0d0e'; g.fillRect(0, 0, W, W);
    g.fillStyle = '#e9ecef'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const rIn = c * inner, rOut = c;
    for (let i = 0; i < 60; i++) {
      const a = (i / 60) * Math.PI * 2, s = Math.sin(a), k = -Math.cos(a);
      if (i % 5) {
        g.save(); g.translate(c + s * (rOut - 6), c + k * (rOut - 6)); g.rotate(a); g.fillRect(-1.2, -3, 2.4, 6); g.restore();
      } else {
        g.save(); g.translate(c + s * (rIn + rOut) / 2, c + k * (rIn + rOut) / 2); g.rotate(a);
        g.font = `600 ${Math.round((rOut - rIn) * 0.62)}px ${FONT}`; g.fillText(String(i === 0 ? 60 : i), 0, 0); g.restore();
      }
    }
  });
}
