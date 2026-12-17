// Cuts the white studio background out of every product photo in
// src/assets/products and packs them into one picture, src/assets/atlas.webp,
// with src/assets/atlas.json saying where each product sits in it. The shop
// then loads a single file instead of cutting out ~90 photos on every visit.
//
// Run after adding or changing a photo:  npm run atlas
import sharp from 'sharp';
import { readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const DIR = 'src/assets/products', OUT = 'src/assets';
const SRC = 512, CELL = 256, COLS = 8, PAD = 4;

// Clear the backdrop: flood in from the border over near-white pixels, so
// white parts inside the product (a white strap, a screen) stay.
function cutout(rgb) {
  const N = SRC * SRC, px = Buffer.alloc(N * 4);
  for (let k = 0; k < N; k++) { px[k * 4] = rgb[k * 3]; px[k * 4 + 1] = rgb[k * 3 + 1]; px[k * 4 + 2] = rgb[k * 3 + 2]; px[k * 4 + 3] = 255; }
  const white = (k) => { const r = px[k * 4], g = px[k * 4 + 1], b = px[k * 4 + 2], lo = Math.min(r, g, b); return lo >= 236 && Math.max(r, g, b) - lo <= 14; };
  const bg = new Uint8Array(N), stack = [];
  for (let i = 0; i < SRC; i++) for (const k of [i, (SRC - 1) * SRC + i, i * SRC, i * SRC + SRC - 1]) if (!bg[k] && white(k)) { bg[k] = 1; stack.push(k); }
  while (stack.length) {
    const k = stack.pop(), x = k % SRC, y = (k / SRC) | 0;
    for (const n of [x > 0 ? k - 1 : -1, x < SRC - 1 ? k + 1 : -1, y > 0 ? k - SRC : -1, y < SRC - 1 ? k + SRC : -1]) if (n >= 0 && !bg[n] && white(n)) { bg[n] = 1; stack.push(n); }
  }
  let x0 = SRC, y0 = SRC, x1 = -1, y1 = -1;
  for (let k = 0; k < N; k++) {
    // backdrop pixels take a dark tone so blurring at a distance never rings the product white
    if (bg[k]) { px[k * 4] = px[k * 4 + 1] = px[k * 4 + 2] = 40; px[k * 4 + 3] = 0; continue; }
    const x = k % SRC, y = (k / SRC) | 0;
    // soften the rim: a pixel touching the backdrop fades by how pale it is
    if ((x > 0 && bg[k - 1]) || (x < SRC - 1 && bg[k + 1]) || (y > 0 && bg[k - SRC]) || (y < SRC - 1 && bg[k + SRC])) {
      const lo = Math.min(px[k * 4], px[k * 4 + 1], px[k * 4 + 2]);
      px[k * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0.35, (252 - lo) / 40)));
    }
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return x1 < 0 ? null : { px, x0, y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}

const files = (await readdir(DIR)).filter((f) => f.endsWith('.webp')).sort();
const rows = Math.ceil(files.length / COLS), W = COLS * CELL, H = rows * CELL;
const layers = [], items = {};
for (const [i, f] of files.entries()) {
  const id = f.replace(/\.webp$/, '');
  const rgb = await sharp(join(DIR, f)).resize(SRC, SRC, { fit: 'contain', background: '#ffffff' }).flatten({ background: '#ffffff' }).removeAlpha().raw().toBuffer();
  const c = cutout(rgb);
  if (!c) { console.warn('skipped (nothing left after cut-out):', f); continue; }
  const aspect = c.w / c.h, room = CELL - PAD * 2;
  const w = Math.round(aspect >= 1 ? room : room * aspect), h = Math.round(aspect >= 1 ? room / aspect : room);
  const cx = (i % COLS) * CELL + Math.round((CELL - w) / 2), cy = Math.floor(i / COLS) * CELL + Math.round((CELL - h) / 2);
  const tile = await sharp(c.px, { raw: { width: SRC, height: SRC, channels: 4 } }).extract({ left: c.x0, top: c.y0, width: c.w, height: c.h }).resize(w, h, { kernel: 'lanczos3' }).png().toBuffer();
  layers.push({ input: tile, left: cx, top: cy });
  items[id] = { x: cx, y: cy, w, h, aspect: +aspect.toFixed(4) };
}
await sharp({ create: { width: W, height: H, channels: 4, background: { r: 40, g: 40, b: 40, alpha: 0 } } })
  .composite(layers).webp({ quality: 90, alphaQuality: 100, effort: 6 }).toFile(join(OUT, 'atlas.webp'));
await writeFile(join(OUT, 'atlas.json'), JSON.stringify({ width: W, height: H, items }));
console.log(`atlas: ${Object.keys(items).length} products, ${W}×${H}`);
