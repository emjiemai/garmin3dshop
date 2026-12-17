import { canvasTex, FONT, FONT_BODY } from './textures.js';
import { drawPhoto } from './photos.js';

// Flat artwork drawn on canvas: shop posters, box fronts, floor, blinds,
// the street outside, signs. Nothing here is a photo.

// ── small 2D product drawings ───────────────────────────
export function drawWatch(g, x, y, r, look = {}, tilt = 0) {
  const { strap = '#1d1f22', bezel = '#3a3d42', accent = '#16a3ff', shape, face } = look;
  const cas = look.case ?? '#2b2e33';
  g.save(); g.translate(x, y); g.rotate(tilt);
  // strap, tapering away from the case
  g.fillStyle = strap;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(-r * 0.62, s * r * 0.6); g.lineTo(r * 0.62, s * r * 0.6);
    g.lineTo(r * 0.46, s * r * 1.75); g.lineTo(-r * 0.46, s * r * 1.75); g.closePath(); g.fill();
  }
  g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(-r * 0.5, r * 0.95, r, r * 0.07); g.fillRect(-r * 0.48, -r * 1.05, r * 0.96, r * 0.07);
  // buttons
  g.fillStyle = '#85898f';
  for (const [a, sx] of [[-0.5, 1], [0.5, 1], [-0.5, -1], [0, -1], [0.5, -1]]) g.fillRect(sx * Math.cos(a) * r - r * 0.06, Math.sin(a) * r - r * 0.08, r * 0.14, r * 0.16);
  const ring = (rad, c) => {
    g.fillStyle = c; g.beginPath();
    if (shape === 'square') g.roundRect(-rad * 0.86, -rad, rad * 1.72, rad * 2, rad * 0.3);
    else if (shape === 'rugged') g.roundRect(-rad, -rad, rad * 2, rad * 2, rad * 0.72);
    else g.arc(0, 0, rad, 0, Math.PI * 2);
    g.fill();
  };
  ring(r, cas); ring(r * 0.93, bezel); ring(r * 0.78, face === 'classic' ? '#efe8dc' : '#07090b');
  if (face === 'classic') {
    g.strokeStyle = '#3b3530'; g.lineWidth = r * 0.07; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-r * 0.36, -r * 0.22); g.lineTo(0, 0); g.lineTo(r * 0.42, -r * 0.3); g.stroke();
  } else {
    g.strokeStyle = accent; g.lineWidth = r * 0.07;
    g.beginPath(); g.arc(0, 0, r * 0.66, 2.4, 5.2); g.stroke();
    g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillStyle = accent; g.font = `700 ${r * 0.62}px ${FONT}`; g.fillText('10', -r * 0.1, r * 0.02);
    g.fillStyle = '#fff'; g.fillText('10', r * 0.14, r * 0.5);
  }
  g.restore();
}

function verticalBrand(g, x, y0, size, color = '#f4f4f2') {
  g.save(); g.translate(x, y0); g.rotate(Math.PI / 2);
  g.fillStyle = color; g.font = `700 ${size}px ${FONT_BODY}`; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.fillText('GARMIN.', 0, 0); g.restore();
}

function infinity(g, x, y, r, w) {
  const grd = g.createLinearGradient(x - r * 2, y - r, x + r * 2, y + r);
  grd.addColorStop(0, '#8d4a24'); grd.addColorStop(0.45, '#f2a65a'); grd.addColorStop(0.6, '#c96f35'); grd.addColorStop(1, '#f7c88b');
  g.strokeStyle = grd; g.lineWidth = w; g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i <= 80; i++) {
    const a = (i / 80) * Math.PI * 2, d = 1 + Math.sin(a) ** 2;
    const px = x + (r * 2 * Math.cos(a)) / d, py = y + (r * 2.5 * Math.sin(a) * Math.cos(a)) / d;
    i ? g.lineTo(px, py) : g.moveTo(px, py);
  }
  g.stroke();
}

// ── counter posters ─────────────────────────────────────
const ridge = (g, w, h, base, amp, color, seed) => {
  g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) g.lineTo(x, base - Math.abs(Math.sin(x * 0.011 + seed) * amp + Math.sin(x * 0.037 + seed * 3) * amp * 0.35 + Math.sin(x * 0.11 + seed) * amp * 0.08));
  g.lineTo(w, h); g.fill();
};

export function posterArt(kind) {
  if (kind === 'screen') { // demo screen, switched off like in the shop
    return canvasTex(64, 40, (g, w, h) => {
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#0b0f17'); gr.addColorStop(0.5, '#1b2230'); gr.addColorStop(1, '#070a0f');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    });
  }
  return canvasTex(1024, kind === 'hiker' ? 620 : 700, (g, w, h) => {
    if (kind === 'fenix' || kind === 'infinity') {
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#101c46'); sky.addColorStop(0.65, '#33487e'); sky.addColorStop(1, '#151d3a');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      if (kind === 'fenix') {
        ridge(g, w, h, h * 0.74, 40, '#5a5f7d', 1.2); ridge(g, w, h, h * 0.9, 46, '#2a2f4d', 4);
        g.fillStyle = '#fff'; g.font = `700 86px ${FONT}`; g.fillText('FĒNIX 8', 100, 105);
        g.font = `500 32px ${FONT}`; g.fillStyle = '#cfd6ea'; g.fillText('B E   L I M I T L E S S', 100, 152);
        infinity(g, 235, 222, 54, 22);
        drawWatch(g, 385, 470, 104, { case: '#8c9097', bezel: '#5b6068', strap: '#a02a2a', accent: '#ffb07a' }, 1.45);
        drawWatch(g, 620, 240, 100, { case: '#9a9ea4', bezel: '#777c84', strap: '#9ea3aa', accent: '#8fd48a' }, 0.05);
        drawWatch(g, 825, 400, 96, { case: '#c9ccd1', bezel: '#8b9098', strap: '#dfe2e6', accent: '#ffb07a' }, -0.45);
      } else {
        g.fillStyle = 'rgba(190,210,255,.18)'; g.beginPath(); g.ellipse(170, 360, 90, 290, 0.1, 0, 7); g.fill();
        infinity(g, 500, 300, 150, 74);
        drawWatch(g, 690, 540, 90, { case: '#e6e8eb', bezel: '#c6cace', strap: '#eef0f2', accent: '#9fd3ff' }, -0.12);
        drawWatch(g, 875, 530, 96, { case: '#26386e', bezel: '#1a2750', strap: '#26386e', accent: '#ff7a6b' }, 0.14);
      }
    } else if (kind === 'enduro') {
      const sky = g.createLinearGradient(0, 0, 0, h * 0.6); sky.addColorStop(0, '#9dc0df'); sky.addColorStop(1, '#eef3f8');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      ridge(g, w, h, h * 0.55, 150, '#aab6c6', 0.4); ridge(g, w, h, h * 0.68, 120, '#7c8898', 2.1);
      g.fillStyle = 'rgba(255,255,255,.75)';
      for (let i = 0; i < 160; i++) { const x = (i * 97) % w, y = h * 0.3 + ((i * 61) % (h * 0.45)); g.beginPath(); g.moveTo(x, y); g.lineTo(x + 26, y + 16); g.lineTo(x - 8, y + 12); g.fill(); }
      ridge(g, w, h, h * 0.98, 190, '#59616d', 5.2);
      // runner
      g.lineCap = 'round'; g.lineJoin = 'round';
      const limb = (c, lw, ...p) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
      limb('#d5a88a', 26, 480, 400, 520, 470, 492, 560); limb('#d5a88a', 26, 455, 400, 440, 470, 470, 530);
      limb('#20242c', 40, 468, 360, 500, 430); limb('#20242c', 40, 462, 360, 446, 430);
      limb('#cf1f35', 72, 478, 210, 466, 350); limb('#cf1f35', 28, 450, 215, 385, 265, 350, 215); limb('#cf1f35', 28, 506, 215, 568, 285, 560, 350);
      limb('#1c2a55', 22, 462, 200, 500, 290);
      g.fillStyle = '#d5a88a'; g.beginPath(); g.arc(486, 140, 32, 0, 7); g.fill();
      g.fillStyle = '#2d1f1a'; g.beginPath(); g.arc(486, 128, 33, Math.PI, 0); g.fill(); g.fillStyle = '#2a7fd0'; g.fillRect(462, 128, 50, 15);
      drawWatch(g, 850, 440, 118, { case: '#1b2a4e', bezel: '#101a33', strap: '#15213f', accent: '#cfe0ff' }, 0.2);
      const fade = g.createLinearGradient(0, h - 130, 0, h); fade.addColorStop(0, 'rgba(32,52,100,0)'); fade.addColorStop(1, 'rgba(32,52,100,.95)');
      g.fillStyle = fade; g.fillRect(0, h - 130, w, 130);
      g.fillStyle = '#fff'; g.font = `700 78px ${FONT}`; g.fillText('ENDURO 3', 46, h - 44);
    } else { // hiker
      const sky = g.createLinearGradient(0, 0, 0, h); sky.addColorStop(0, '#79c9d8'); sky.addColorStop(1, '#c9e8e4');
      g.fillStyle = sky; g.fillRect(0, 0, w, h);
      const dots = (x0, x1, y0, y1, cols, n, s) => { for (let i = 0; i < n; i++) { g.fillStyle = cols[i % cols.length]; const a = Math.random(), b = Math.random(); g.beginPath(); g.ellipse(x0 + a * (x1 - x0), y0 + b * (y1 - y0), s * (0.5 + Math.random()), s * (0.4 + Math.random() * 0.6), Math.random() * 3, 0, 7); g.fill(); } };
      dots(0, 560, 400, h, ['#f0e2a9', '#d9c27a', '#f7f0d6', '#a9b98a'], 520, 18);
      dots(760, w, 0, h, ['#c0672f', '#e39a5a', '#5b8fb0', '#8a4a2a', '#f1c48d', '#3f6b86'], 900, 20);
      g.lineCap = 'round';
      const limb = (c, lw, ...p) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
      limb('#2d3c47', 92, 700, 190, 716, 320); limb('#f0a032', 108, 640, 250, 650, 440);
      limb('#31424c', 40, 585, 240, 560, 360); limb('#31424c', 40, 700, 240, 745, 350); limb('#d9a07a', 26, 560, 370, 570, 480); limb('#d9a07a', 26, 748, 360, 730, 470);
      limb('#26323a', 16, 612, 205, 622, 400); limb('#26323a', 16, 676, 205, 678, 400); limb('#26323a', 26, 600, 410, 704, 410);
      limb('#39434a', 110, 650, 500, 650, h + 60);
      g.fillStyle = '#d9a07a'; g.beginPath(); g.ellipse(640, 145, 36, 46, 0, 0, 7); g.fill();
      g.fillStyle = '#7a4526'; g.beginPath(); g.ellipse(640, 112, 40, 26, 0, Math.PI, 0); g.fill(); g.fillStyle = '#5b1f1f'; g.fillRect(608, 136, 58, 13);
    }
  });
}

// ── box fronts ──────────────────────────────────────────
// One canvas per box type: [ front | side | top ], mapped by packaging.js.
export function boxArt(kind, look, name, aspect, tone = null) {
  const H = 256, F = Math.round(H * aspect), S = 64, T = 64;
  return { front: F, side: S, top: T, tex: canvasTex(F + S + T, H, (g) => {
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, tone ?? '#7c7d7c'); bg.addColorStop(1, tone ?? '#5a5b5b');
    g.fillStyle = bg; g.fillRect(0, 0, F, H);
    g.save(); g.beginPath(); g.rect(0, 0, F, H); g.clip();
    const cx = F * 0.43, cy = H * 0.5;
    const dev = (w, h, r, c) => { g.fillStyle = c; g.beginPath(); g.roundRect(cx - w / 2, cy - h / 2, w, h, r); g.fill(); };
    if (kind === 'watch') drawWatch(g, cx, cy, F * 0.27, look);
    else if (kind === 'band') { dev(F * 0.42, H * 0.46, 5, look.strap); g.fillStyle = 'rgba(0,0,0,.25)'; for (let i = 0; i < 5; i++) g.fillRect(cx - F * 0.12, cy - H * 0.14 + i * H * 0.07, F * 0.24, 4); }
    else if (kind === 'handheld') {
      dev(F * 0.36, H * 0.5, 9, look.trim ?? '#333'); dev(F * 0.3, H * 0.48, 8, look.body ?? '#222');
      g.fillStyle = look.trim ?? '#222'; g.fillRect(cx + F * 0.04, cy - H * 0.34, F * 0.09, H * 0.11);
      g.fillStyle = '#dfe9d4'; g.fillRect(cx - F * 0.12, cy - H * 0.2, F * 0.24, H * 0.22); g.fillStyle = '#c33'; g.fillRect(cx - F * 0.12, cy - H * 0.02, F * 0.24, 6);
    } else if (kind === 'messenger') {
      dev(F * 0.38, H * 0.42, 14, look.body); g.fillStyle = look.body; g.fillRect(cx - F * 0.13, cy - H * 0.3, F * 0.1, H * 0.12);
      g.fillStyle = '#15181c'; g.beginPath(); g.roundRect(cx - F * 0.14, cy - H * 0.1, F * 0.28, H * 0.24, 8); g.fill();
    } else if (kind === 'bike') {
      dev(F * 0.36, H * 0.56, 10, '#e9ebee'); dev(F * 0.32, H * 0.53, 9, '#121417');
      g.fillStyle = '#2c55b8'; g.fillRect(cx - F * 0.12, cy - H * 0.18, F * 0.24, H * 0.12); g.fillStyle = look.accent ?? '#2fbf71'; g.fillRect(cx - F * 0.12, cy, F * 0.24, 8);
    } else if (kind === 'launch') {
      g.strokeStyle = '#26282b'; g.lineWidth = F * 0.07; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx - F * 0.2, cy + H * 0.32); g.moveTo(cx, cy); g.lineTo(cx + F * 0.2, cy + H * 0.32); g.moveTo(cx, cy); g.lineTo(cx, cy + H * 0.3); g.stroke();
      g.fillStyle = '#1b1d20'; g.beginPath(); g.roundRect(cx - F * 0.24, cy - H * 0.28, F * 0.48, H * 0.34, 8); g.fill();
      g.fillStyle = '#cfd3d7'; g.font = `700 15px ${FONT_BODY}`; g.textAlign = 'center'; g.fillText('GARMIN', cx, cy - H * 0.01);
    } else if (kind === 'tablet' || kind === 'fish') {
      const w = F * 0.66, h = kind === 'fish' ? H * 0.46 : H * 0.42; dev(w, h, 8, '#17191c');
      const iw = kind === 'fish' ? w * 0.72 : w * 0.9, x0 = cx - w * 0.45, y0 = cy - h * 0.4, ih = h * 0.8;
      if (kind === 'fish') sonar(g, x0, y0, iw, ih);
      else { g.fillStyle = '#33502f'; g.fillRect(x0, y0, iw, ih); g.strokeStyle = '#c44ad0'; g.lineWidth = 5; g.beginPath(); g.moveTo(x0 + 8, y0 + ih - 8); g.lineTo(x0 + iw * 0.4, y0 + ih * 0.5); g.lineTo(x0 + iw * 0.6, y0 + ih * 0.65); g.lineTo(x0 + iw - 8, y0 + 10); g.stroke(); g.fillStyle = '#2f6fd0'; g.fillRect(x0, y0, iw, 12); }
      if (kind === 'fish') { g.fillStyle = '#4b4f54'; for (let i = 0; i < 8; i++) g.fillRect(cx + w * 0.31 + (i % 2) * w * 0.08, y0 + 6 + Math.floor(i / 2) * ih * 0.23, w * 0.06, ih * 0.14); }
    } else if (kind === 'hrm') {
      g.strokeStyle = '#1c1d20'; g.lineWidth = H * 0.1; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx - F * 0.22, cy - 22); g.lineTo(cx + F * 0.22, cy - 6); g.moveTo(cx - F * 0.2, cy + 26); g.lineTo(cx + F * 0.2, cy + 18); g.stroke();
      g.fillStyle = '#0f1012'; g.beginPath(); g.ellipse(cx, cy + 22, F * 0.16, H * 0.09, 0, 0, 7); g.fill();
      g.fillStyle = '#ff8a1f'; g.fillRect(0, H - 26, F, 8);
    } else if (kind === 'phones') {
      g.strokeStyle = '#3a3560'; g.lineWidth = 8; g.beginPath(); g.arc(cx, cy, F * 0.25, 0.6, 2.6 + Math.PI); g.stroke(); g.fillStyle = '#b9a9e6'; g.beginPath(); g.ellipse(cx, cy + F * 0.24, F * 0.16, 8, 0, 0, 7); g.fill();
    } else if (kind === 'radar') { dev(F * 0.3, H * 0.5, 12, '#15171a'); g.fillStyle = '#3a0d0d'; g.fillRect(cx - F * 0.09, cy - H * 0.16, F * 0.18, H * 0.2); }
    else if (kind === 'scale') { g.fillStyle = '#eef0f3'; g.beginPath(); g.roundRect(F * 0.12, H * 0.14, F * 0.6, H * 0.66, 18); g.fill(); g.fillStyle = '#4b5a6a'; g.fillRect(cx - F * 0.08, H * 0.2, F * 0.16, H * 0.1); }
    else if (kind === 'camera') { dev(F * 0.36, H * 0.3, 8, '#15171a'); g.fillStyle = '#33383f'; g.beginPath(); g.arc(cx - 6, cy, H * 0.09, 0, 7); g.fill(); g.fillStyle = '#15171a'; g.beginPath(); g.arc(cx, cy - H * 0.24, H * 0.05, 0, 7); g.fill(); }
    verticalBrand(g, F * 0.86, H * 0.07, Math.min(F * 0.23, H * 0.19));
    g.fillStyle = '#f1f1ef'; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    let size = H * 0.085; g.font = `600 ${size}px ${FONT}`;
    while (g.measureText(name.toUpperCase()).width > F * 0.72 && size > 9) { size -= 1; g.font = `600 ${size}px ${FONT}`; }
    g.fillText(name.toUpperCase(), F * 0.05, H * 0.955);
    g.restore();
    // side and top
    g.fillStyle = tone ?? '#4a4b4c'; g.fillRect(F, 0, S, H);
    g.fillStyle = 'rgba(255,255,255,.35)'; for (let i = 0; i < 5; i++) g.fillRect(F + 10, H * 0.6 + i * 12, 34 - (i % 3) * 8, 3);
    g.fillStyle = tone ?? '#858685'; g.fillRect(F + S, 0, T, H);
    g.fillStyle = '#e9e9e6'; g.fillRect(F + S + 34, 20, 26, 60);
    g.save(); g.translate(F + S + 32, H * 0.56); g.font = `700 15px ${FONT_BODY}`; g.textAlign = 'center'; g.fillText('GARMIN', 0, 0); g.restore();
  }) };
}

function sonar(g, x, y, w, h) {
  const cell = (cx, cy, cols) => {
    g.save(); g.beginPath(); g.rect(x + cx * w / 2, y + cy * h / 2, w / 2 - 2, h / 2 - 2); g.clip();
    g.fillStyle = cols[0]; g.fillRect(x, y, w, h);
    for (let i = 0; i < 60; i++) { g.fillStyle = cols[1 + (i % (cols.length - 1))]; g.fillRect(x + cx * w / 2 + (i * 17) % (w / 2), y + cy * h / 2 + h * 0.18 + Math.sin(i) * h * 0.1, w * 0.05, h * (0.05 + (i % 5) * 0.05)); }
    g.restore();
  };
  cell(0, 0, ['#5a1a6e', '#ff7a1f', '#ffd21f', '#e8372a']); cell(1, 0, ['#2a1030', '#ff5a1f', '#ffb01f', '#a1207a']);
  cell(0, 1, ['#ffe63a', '#2fbf71', '#fff6a0']); cell(1, 1, ['#2fb8a8', '#e8f5e0', '#1c7f9c']);
}

export const sonarTex = () => canvasTex(320, 200, (g, w, h) => sonar(g, 0, 0, w, h));

export function carton(draw, w = 256, h = 256) { return canvasTex(w, h, draw); }

// ── surfaces ────────────────────────────────────────────
// Large greige stone-look tiles in a running bond, 1.2 × 0.4 m each.
export function plankFloorTex(size) {
  return canvasTex(1536, 1536, (g, W) => {
    const rows = 6, rh = W / rows, tw = W / 2;
    for (let r = 0; r < rows; r++) for (let i = -1; i < 2; i++) {
      const x = i * tw + ((r * 2) % 3) * tw / 3, y = r * rh;
      const l = 190 + ((r * 7 + i * 13 + 20) % 5) * 4;
      g.save(); g.beginPath(); g.rect(x, y, tw, rh); g.clip();
      g.fillStyle = `rgb(${l},${l - 6},${l - 17})`; g.fillRect(x, y, tw, rh);
      for (let k = 0; k < 70; k++) { // soft clouds and veins
        const a = Math.random(), up = k % 2;
        g.fillStyle = up ? `rgba(255,252,244,${0.02 + a * 0.05})` : `rgba(104,94,78,${0.015 + a * 0.035})`;
        g.beginPath(); g.ellipse(x + Math.random() * tw, y + Math.random() * rh, 40 + a * 190, 5 + a * 26, (Math.random() - 0.5) * 0.35, 0, 7); g.fill();
      }
      g.strokeStyle = 'rgba(92,82,68,.10)'; g.lineWidth = 1.5;
      for (let k = 0; k < 5; k++) { const yy = y + Math.random() * rh; g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + tw * 0.3, yy + 30 * (Math.random() - 0.5), x + tw * 0.6, yy + 50 * (Math.random() - 0.5), x + tw, yy + 30 * (Math.random() - 0.5)); g.stroke(); }
      g.restore();
      g.strokeStyle = '#9a917f'; g.lineWidth = 3; g.strokeRect(x, y, tw, rh);
    }
  }, { repeat: [size / 2.4, size / 2.4] });
}

// Zebra roller blind: textured dark bands alternating with paler sheer ones.
export function zebraTex(bands) {
  return canvasTex(512, 256, (g, w, h) => {
    const b = h / 2;
    g.fillStyle = '#8a8d97'; g.fillRect(0, 0, w, b);
    g.fillStyle = '#34363f'; g.fillRect(0, b, w, b);
    for (let i = 0; i < 900; i++) {
      const y = Math.random() * h, light = y < b;
      g.fillStyle = light ? `rgba(${Math.random() > 0.5 ? '225,228,238' : '70,72,84'},.10)` : `rgba(${Math.random() > 0.5 ? '120,124,140' : '10,10,16'},.16)`;
      g.fillRect(Math.random() * w, y, 30 + Math.random() * 130, 1.5);
    }
    const sh = (y, a, b2) => { const s = g.createLinearGradient(0, y, 0, y + 22); s.addColorStop(0, `rgba(0,0,0,${a})`); s.addColorStop(1, `rgba(0,0,0,${b2})`); g.fillStyle = s; g.fillRect(0, y, w, 22); };
    sh(0, 0.55, 0); sh(b, 0.6, 0);
  }, { repeat: [2, bands] });
}

// Dusk street outside the entrance.
export function duskTex() {
  return canvasTex(1024, 640, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h * 0.75); sky.addColorStop(0, '#1b2a55'); sky.addColorStop(0.6, '#4a5f97'); sky.addColorStop(1, '#a48fa0');
    g.fillStyle = sky; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1a1d2b';
    for (let i = 0; i < 26; i++) { const x = i * 42, t = 40 + ((i * 53) % 60); g.fillRect(x, h * 0.62 - t * 0.5, 44, 200); }
    g.fillStyle = '#6a4a35'; g.fillRect(120, h * 0.46, 420, 130); g.fillStyle = '#8a6244'; g.fillRect(120, h * 0.45, 420, 12);
    g.fillStyle = '#ffd08a'; for (let i = 0; i < 12; i++) { g.beginPath(); g.roundRect(136 + i * 34, h * 0.52, 20, 62, [10, 10, 0, 0]); g.fill(); }
    g.fillStyle = '#2b2c33'; g.fillRect(0, h * 0.68, w, h);
    for (let i = 0; i < 46; i++) { g.fillStyle = ['rgba(255,214,140,.9)', 'rgba(255,90,70,.8)', 'rgba(210,225,255,.9)'][i % 3]; g.beginPath(); g.arc((i * 151) % w, h * 0.63 + ((i * 37) % 34), 2 + (i % 3), 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(10,12,20,.8)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, 120); g.quadraticCurveTo(500, 190, w, 90); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.07)'; for (let i = 0; i < 24; i++) g.fillRect(0, h * 0.7 + i * 10, w, 2);
  });
}

export function exitTex() {
  return canvasTex(512, 220, (g, w, h) => {
    g.fillStyle = '#0f7a3c'; g.fillRect(0, 0, w, h); g.fillStyle = '#eafff1';
    g.beginPath(); g.moveTo(30, 110); g.lineTo(95, 55); g.lineTo(95, 88); g.lineTo(165, 88); g.lineTo(165, 132); g.lineTo(95, 132); g.lineTo(95, 165); g.fill();
    g.fillRect(200, 40, 78, 140); g.fillStyle = '#0f7a3c'; g.beginPath(); g.arc(245, 68, 11, 0, 7); g.fill();
    g.strokeStyle = '#0f7a3c'; g.lineWidth = 13; g.lineCap = 'round'; g.beginPath(); g.moveTo(241, 88); g.lineTo(236, 120); g.lineTo(256, 138); g.lineTo(250, 168); g.moveTo(236, 120); g.lineTo(218, 148); g.moveTo(241, 92); g.lineTo(262, 108); g.moveTo(241, 92); g.lineTo(217, 104); g.stroke();
    g.fillStyle = '#eafff1'; g.font = `700 50px ${FONT}`; g.fillText('CHIQISH', 306, 72); g.fillText('ВЫХОД', 306, 128); g.fillText('EXIT', 306, 184);
  });
}

// Desk card with a decorative (non-scanning) QR pattern.
export function qrCardTex(lines) {
  return canvasTex(300, 440, (g, w, h) => {
    g.fillStyle = '#f3f4f6'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#1b1d22'; g.textAlign = 'center'; g.font = `700 40px ${FONT}`;
    lines.forEach((l, i) => g.fillText(l, w / 2, 52 + i * 42));
    const n = 21, s = 10, x0 = (w - n * s) / 2, y0 = 60 + lines.length * 42;
    const finder = (c, r) => (c < 7 && r < 7) || (c > 13 && r < 7) || (c < 7 && r > 13);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (!finder(c, r) && ((c * 7 + r * 13 + c * r) % 5) < 2) g.fillRect(x0 + c * s, y0 + r * s, s, s);
    for (const [c, r] of [[0, 0], [14, 0], [0, 14]]) { g.fillRect(x0 + c * s, y0 + r * s, 70, 70); g.fillStyle = '#f3f4f6'; g.fillRect(x0 + c * s + 10, y0 + r * s + 10, 50, 50); g.fillStyle = '#1b1d22'; g.fillRect(x0 + c * s + 20, y0 + r * s + 20, 30, 30); }
  });
}

export function brandTex(text, color, { w = 512, h = 96, weight = 700, bg = null } = {}) {
  return canvasTex(w, h, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
    g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `${weight} ${h * 0.86}px ${FONT_BODY}`;
    g.save(); const m = g.measureText(text).width, k = Math.min(1, (w * 0.96) / m); g.translate(w / 2, h / 2 + h * 0.05); g.scale(k, 1); g.fillText(text, 0, 0); g.restore();
  });
}

// Lit banner over each cabinet, in a black frame: the line's name across the
// top and three of its products standing in a pool of light below, the
// flagship in the middle and a size larger. The products are the shop's own
// cut-out photos (photos.js), so the banner always shows what is inside.
const BANNERS = {
  'Forerunner': { show: ['fr265', 'fr970', 'fr570'], bg: ['#071430', '#1663c7'], accent: '#ff7a2f', scene: 'track' },
  'fēnix': { show: ['fenix9pro43', 'fenix8-51', 'fenix9pro47--i'], grad: [[0, '#1a0b2e'], [0.45, '#b8261c'], [0.78, '#ff6a1a'], [1, '#ffb23e']], vertical: true, accent: '#ffb23e', scene: 'sunset' },
  // the fourth band is the red one recoloured: swap in a real photo when there is one
  'Cirqa': { show: ['cirqa--1', 'cirqa', 'cirqa--2', ['cirqa--2', 'hue-rotate(155deg) saturate(1.15)']], grad: [[0, '#5a2be0'], [0.5, '#e8367c'], [1, '#ff9a3c']], accent: '#ffe14d', scene: 'confetti' },
  'MARQ': { show: ['marq-aviator', 'marq-carbon', 'marq-adventurer'], bg: ['#050506', '#2a2620'], accent: '#c9b27a', ink: '#efe3bf', scene: 'gold' },
  'Venu': { show: ['venu3--s', 'venu4', 'venux1--9'], grad: [[0, '#2a0a24'], [0.55, '#6e1f4a'], [1, '#c2577a']], accent: '#ffc2d4', scene: 'blobs' },
  'STRIKER': { show: ['striker4', 'striker9', 'striker'], bg: ['#010f1e', '#0b5f8e'], accent: '#5fd0ff', scene: 'sonar' },
  'GPSMAP · Montana': { show: ['gpsmap67i', 'montana760i', 'gpsmaph1i'], bg: ['#2a241a', '#8a7650'], accent: '#ffcf5a', scene: 'topo' },
  'tactix': { show: ['tactix8a47', 'tactix8ck', 'tactix8ck--o'], grad: [[0, '#0b0d0a'], [0.55, '#2c3424'], [1, '#56603f']], accent: '#9dff6a', scene: 'reticle' },
  'Lily': { show: ['lily2c', 'lily2c--m', 'lily2b'], grad: [[0, '#f7e3d6'], [0.5, '#e9b8a6'], [1, '#b9727a']], accent: '#7a2f46', ink: '#5a1f33', halo: 'rgba(255,255,255,.7)', scene: 'blobs' },
  'Approach': { show: ['approachs44', 'approachs70', 'approachs12'], bg: ['#123f1c', '#7cc576'], accent: '#ffffff', scene: 'fairway' },
};
export function bannerTex(name, aspect) {
  const B = BANNERS[name] ?? { show: [], bg: ['#16171b', '#34363d'], scene: null }; // no line yet: a plain lit panel
  const Hh = 512, W = Math.round(Hh * aspect);
  return canvasTex(W, Hh, (g) => {
    const grd = B.vertical ? g.createLinearGradient(0, 0, 0, Hh) : g.createLinearGradient(0, 0, W * 0.4, Hh);
    for (const [k, c] of B.grad ?? [[0, B.bg[0]], [1, B.bg[1]]]) grd.addColorStop(k, c);
    g.fillStyle = grd; g.fillRect(0, 0, W, Hh);
    scene(g, B.scene, W, Hh);
    if (name) {
      // the name, wide and tracked out, with a short accent rule under it
      g.fillStyle = B.ink ?? '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
      g.font = `700 118px ${FONT}`; g.letterSpacing = '10px';
      const tw = g.measureText(name).width, k = Math.min(1, (W * 0.86) / tw);
      // a soft shadow keeps the name legible on light and busy grounds
      g.save(); g.shadowColor = B.halo ?? 'rgba(0,0,0,.55)'; g.shadowBlur = 18; g.shadowOffsetY = 4; g.translate(W / 2 + 5, 132); g.scale(k, 1); g.fillText(name, 0, 0); g.restore();
      g.letterSpacing = '0px';
      g.fillStyle = B.accent; g.fillRect(W / 2 - 46, 152, 92, 6);
    }
    // a pool of light on the floor the products stand on
    const floor = Hh - 34, pool = g.createRadialGradient(W / 2, floor, 10, W / 2, floor, W * 0.5);
    pool.addColorStop(0, 'rgba(255,255,255,.34)'); pool.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = pool; g.fillRect(0, 170, W, Hh - 170);
    const n = B.show.length, slot = Math.min(W / (n + 0.4), 330);
    B.show.forEach((item, i) => {
      const [id, filter] = Array.isArray(item) ? item : [item, 'none'];
      // the middle one is the hero; with four, the middle two
      const hero = i === (n - 1) / 2 || (n === 2 && i === 1) || (n === 4 && (i === 1 || i === 2)), x = W / 2 + (i - (n - 1) / 2) * slot, h = hero ? (n === 4 ? 272 : 300) : 238;
      g.save(); g.fillStyle = 'rgba(0,0,0,.38)'; g.filter = 'blur(8px)'; g.beginPath(); g.ellipse(x, floor + 4, slot * 0.3, 9, 0, 0, Math.PI * 2); g.fill(); g.restore();
      g.save(); g.filter = filter; drawPhoto(g, id, x, floor, slot * 0.86, h); g.restore();
    });
    // fine light rule inside the frame
    g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 3; g.strokeRect(12, 12, W - 24, Hh - 24);
  });
}
function scene(g, kind, W, H) {
  g.save();
  if (kind === 'reticle') { // night-vision grid and a sight on the right
    g.strokeStyle = 'rgba(157,255,106,.10)'; g.lineWidth = 2;
    for (let x = 0; x < W; x += 48) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
    for (let y = 0; y < H; y += 48) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
    g.strokeStyle = 'rgba(157,255,106,.28)'; g.lineWidth = 4; const cx = W * 0.86, cy = H * 0.42;
    for (const r of [70, 130]) { g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke(); }
    g.beginPath(); g.moveTo(cx - 170, cy); g.lineTo(cx + 170, cy); g.moveTo(cx, cy - 170); g.lineTo(cx, cy + 170); g.stroke();
  } else if (kind === 'track') { // curved running lanes and a strip of orange
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 5;
    for (let i = 0; i < 7; i++) { g.beginPath(); g.ellipse(W * 0.7, H * 1.25, W * 0.35 + i * 46, H * 0.75 + i * 46, 0, Math.PI, Math.PI * 2); g.stroke(); }
    g.fillStyle = 'rgba(255,122,47,.85)'; g.fillRect(0, H - 18, W * 0.3, 18);
  } else if (kind === 'peaks') { // layered ridges
    const ridge = (y, amp, col, seed) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 24) g.lineTo(x, y - Math.abs(Math.sin(x / (90 + seed * 20) + seed)) * amp - Math.sin(x / 37 + seed) * amp * 0.15); g.lineTo(W, H); g.fill(); };
    ridge(H * 0.72, 120, 'rgba(255,255,255,.07)', 1); ridge(H * 0.84, 90, 'rgba(0,0,0,.22)', 2); ridge(H * 0.95, 60, 'rgba(0,0,0,.3)', 3);
  } else if (kind === 'rings') {
    g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 18;
    for (const [x, y, r] of [[W * 0.75, H * 0.1, 120], [W * 0.95, H * 0.95, 170], [W * 0.1, H * 1.05, 140]]) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); }
  } else if (kind === 'gold') {
    g.strokeStyle = 'rgba(201,178,122,.22)'; g.lineWidth = 2;
    for (let x = -H; x < W; x += 34) { g.beginPath(); g.moveTo(x, H); g.lineTo(x + H, 0); g.stroke(); }
    g.fillStyle = 'rgba(201,178,122,.9)'; g.fillRect(0, 0, W, 6); g.fillRect(0, H - 6, W, 6);
  } else if (kind === 'sunset') { // a low sun glowing between black ridges
    const sun = g.createRadialGradient(W / 2, H * 0.74, 10, W / 2, H * 0.74, H * 0.75);
    sun.addColorStop(0, 'rgba(255,236,170,.95)'); sun.addColorStop(0.18, 'rgba(255,170,60,.6)'); sun.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = sun; g.fillRect(0, 0, W, H);
    const ridge = (y, amp, col, seed) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, H); for (let x = 0; x <= W; x += 16) g.lineTo(x, y - Math.abs(Math.sin(x / (110 + seed * 30) + seed)) * amp - Math.abs(Math.sin(x / 41 + seed)) * amp * 0.22); g.lineTo(W, H); g.fill(); };
    ridge(H * 0.8, 130, 'rgba(70,14,20,.55)', 1); ridge(H * 0.9, 100, 'rgba(25,6,14,.8)', 2); ridge(H * 1.0, 70, '#0b0507', 3);
    g.fillStyle = 'rgba(255,200,120,.5)'; for (const [x, y] of [[0.12, 0.12], [0.2, 0.3], [0.83, 0.1], [0.9, 0.26], [0.7, 0.2], [0.33, 0.08]]) { g.beginPath(); g.arc(W * x, H * y, 2.2, 0, 7); g.fill(); }
  } else if (kind === 'confetti') { // soft colour bubbles and a few bright rings
    for (const [x, y, r, c] of [[0.08, 0.2, 170, 'rgba(255,225,77,.35)'], [0.92, 0.85, 210, 'rgba(46,224,196,.32)'], [0.7, 0.05, 140, 'rgba(120,200,255,.32)'], [0.3, 1.0, 160, 'rgba(255,255,255,.16)']]) { g.fillStyle = c; g.beginPath(); g.arc(W * x, H * y, r, 0, 7); g.fill(); }
    g.lineWidth = 10;
    for (const [x, y, r, c] of [[0.2, 0.75, 60, 'rgba(46,224,196,.7)'], [0.8, 0.35, 48, 'rgba(255,225,77,.75)'], [0.5, 0.06, 36, 'rgba(255,255,255,.5)']]) { g.strokeStyle = c; g.beginPath(); g.arc(W * x, H * y, r, 0, 7); g.stroke(); }
  } else if (kind === 'blobs') {
    for (const [x, y, r, c] of [[W * 0.7, H * 0.15, 200, 'rgba(255,255,255,.18)'], [W * 0.1, H * 0.95, 190, 'rgba(255,255,255,.14)']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
  } else if (kind === 'sonar') {
    g.strokeStyle = 'rgba(120,210,255,.18)'; g.lineWidth = 4;
    for (let i = 1; i < 9; i++) { g.beginPath(); g.arc(W * 0.75, -40, i * 70, 0.2, Math.PI - 0.2); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,.08)'; for (let x = 0; x < W; x += 6) g.fillRect(x, H - 50 - Math.sin(x / 50) * 12, 6, 80);
  } else if (kind === 'topo') {
    g.strokeStyle = 'rgba(255,230,180,.16)'; g.lineWidth = 3;
    for (let i = 0; i < 12; i++) { g.beginPath(); for (let x = -20; x <= W + 20; x += 20) g.lineTo(x, 30 + i * 44 + Math.sin(x / 120 + i * 0.7) * 26 + Math.sin(x / 47) * 6); g.stroke(); }
  } else if (kind === 'fairway') {
    for (let i = 0; i < 10; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,255,.06)' : 'rgba(0,0,0,.05)'; g.beginPath(); g.moveTo(i * W / 10, 0); g.lineTo((i + 1) * W / 10, 0); g.lineTo((i + 1) * W / 10 - 80, H); g.lineTo(i * W / 10 - 80, H); g.fill(); }
  }
  g.restore();
}
