import { productById } from './catalog.js';

// Cart state persisted in localStorage: { [productId]: qty }
const KEY = 'g3d.cart';
let items = {};
try { items = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch { items = {}; }
for (const id of Object.keys(items)) if (!productById.has(id) || !(items[id] > 0)) delete items[id];

const listeners = new Set();
const save = () => {
  try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {}
  listeners.forEach((fn) => fn());
};

export const cart = {
  onChange: (fn) => listeners.add(fn),
  qty: (id) => items[id] || 0,
  add(id, n = 1) { if (!productById.has(id)) return; items[id] = Math.min(99, (items[id] || 0) + n); save(); },
  set(id, n) { if (n <= 0) delete items[id]; else items[id] = Math.min(99, n); save(); },
  clear() { items = {}; save(); },
  lines: () => Object.entries(items).map(([id, qty]) => ({ p: productById.get(id), qty })),
  count: () => Object.values(items).reduce((a, b) => a + b, 0),
  totals() {
    let sub = 0, full = 0;
    for (const { p, qty } of cart.lines()) { if (p.price == null) continue; sub += p.price * qty; full += (p.old || p.price) * qty; }
    return { total: sub, full, saved: full - sub };
  },
};
