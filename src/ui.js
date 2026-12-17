import { CATEGORIES, PRODUCTS, productById } from './catalog.js';
import { cart } from './cart.js';
import { t, catName, localTag, fmt, money, getLang, setLang, onLang, priced, priceStr } from './i18n.js';
import { BOUNDS } from './store.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const catColor = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.color]));
// a total that leaves out products sold on request says so
const totalText = (total) => { const ask = cart.lines().some(({ p }) => !priced(p)); return !ask ? money(total) : total ? `${money(total)} + ${t('price.ask').toLowerCase()}` : t('price.ask'); };
const priceHTML = (p) => (priced(p) ? `${fmt(p.price)} <small>${t('sum')}</small>${p.old ? ` <s>${fmt(p.old)}</s>` : ''}` : `<small>${t('price.ask')}</small>`);

export class UI {
  constructor(app) {
    this.app = app;           // { thumbs, showWay(pid), wayToCounter(), preview, player, nav, zones, colliders, settings, saveSettings }
    this.root = $('#ui');
    this.open = null;         // id of the open panel
    this.cat = 'all';
    this.toastTimer = 0;
    this.isTouch = matchMedia('(pointer: coarse)').matches;
    this.root.classList.toggle('is-touch', this.isTouch);

    this.translate();
    onLang(() => { this.translate(); this.renderCart(); if (this.open === 'p-search') this.renderSearch(); if (this.open === 'p-product') this.renderProduct(this.pdId); });

    $$('[data-lang-switch] button').forEach((b) => b.addEventListener('click', () => setLang(b.dataset.lang)));
    $$('[data-close]').forEach((b) => b.addEventListener('click', () => this.close(true)));
    $$('.modal').forEach((m) => m.addEventListener('pointerdown', (e) => { if (e.target === m) this.close(true); }));

    $('#b-search').addEventListener('click', () => this.toggle('p-search'));
    $('#b-cart').addEventListener('click', () => this.toggle('p-cart'));
    $('#b-settings').addEventListener('click', () => this.toggle('p-settings'));
    $('#minimap-btn').addEventListener('click', () => this.toggle('p-map'));
    $('#nav-stop').addEventListener('click', () => app.stopNav());
    $('#q').addEventListener('input', () => this.renderSearch());
    $('#c-checkout').addEventListener('click', () => this.openPanel('p-checkout'));
    $('#c-way').addEventListener('click', () => { this.close(true); app.wayToCounter(); });
    $('#co-form').addEventListener('submit', (e) => { e.preventDefault(); this.pay(); });
    $$('#co-form [name=ship]').forEach((r) => r.addEventListener('change', () => { $('#co-addr-f').hidden = $('#co-form').ship.value !== 'delivery'; }));
    $$('#co-form input, #co-form textarea').forEach((el) => el.addEventListener('keydown', (e) => { if (e.key !== 'Escape') e.stopPropagation(); })); // typing must not walk or take
    $('#co-form').addEventListener('input', () => { $('#co-err').hidden = true; });
    $('#pd-add').addEventListener('click', () => { this.app.take(this.pdId, { fromUI: true }); this.renderProduct(this.pdId); });
    $('#pd-way').addEventListener('click', () => { const id = this.pdId; this.close(true); app.showWay(id); });

    cart.onChange(() => this.renderCart());
    this.renderCart();
    this.bindSettings();
    this.bindKeys();
  }

  translate() {
    $$('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
    $$('[data-i18n-ph]').forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    $$('[data-lang-switch] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === getLang())));
    const n = cart.count();
    $('#saved').hidden = !n;
    $('#saved').textContent = t('intro.saved', { n });
  }

  // ── panels ─────────────────────────────────────────
  get busy() { return !!this.open; }
  toggle(id) { this.open === id ? this.close(true) : this.openPanel(id); }

  openPanel(id) {
    if (this.open) this.hidePanel(this.open);
    this.open = id;
    $('#' + id).hidden = false;
    this.app.onPanel(true);
    if (id === 'p-search') { this.renderSearch(); setTimeout(() => !this.isTouch && $('#q').focus(), 30); }
    if (id === 'p-cart') this.renderCart();
    if (id === 'p-checkout') this.renderCheckout();
    if (id === 'p-map') requestAnimationFrame(() => this.drawBigMap());
  }
  hidePanel(id) {
    $('#' + id).hidden = true;
    if (id === 'p-product') this.app.preview.stop();
    if (id === 'p-checkout') { $('#co-form').hidden = false; $('#co-done').hidden = true; }
  }
  close(byPointer = false) {
    if (!this.open) return;
    this.hidePanel(this.open);
    this.open = null;
    document.activeElement?.blur?.();
    this.app.onPanel(false, byPointer);
  }

  toast(msg, ms = 2200) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => el.classList.remove('on'), ms);
  }

  // ── keyboard ───────────────────────────────────────
  bindKeys() {
    addEventListener('keydown', (e) => {
      if (!this.app.started) return;
      const typing = e.target instanceof HTMLInputElement && e.target.type !== 'checkbox' && e.target.type !== 'radio' && e.target.type !== 'range';
      if (e.code === 'Escape') { if (this.open) { e.preventDefault(); this.close(); } return; }
      if (typing) return;
      const map = { KeyF: 'p-search', Slash: 'p-search', KeyB: 'p-cart', Tab: 'p-cart', KeyH: 'p-settings', KeyM: 'p-map' };
      if (map[e.code]) { e.preventDefault(); this.toggle(map[e.code]); return; }
      if (this.open) return;
      if (e.code === 'KeyE') this.app.interact();
      if (e.code === 'KeyQ') this.app.inspect();
      if (e.code === 'KeyX') this.app.stopNav();
    });
  }

  // ── hover card ─────────────────────────────────────
  setHover(target) {
    const el = $('#hover');
    $('#cross').classList.toggle('on', !!target);
    if (!target) { el.hidden = true; return; }
    el.hidden = false;
    const door = target.userData?.door; // the E hint says what E will do
    $('#hk-take').lastElementChild.textContent = t(door ? (door.open ? 'hover.close' : 'hover.open') : 'hover.take');
    if (target === 'counter') {
      $('#hover-cat').textContent = t('map.checkout'); $('#hover-cat').style.color = 'var(--sky)';
      $('#hover-name').textContent = t('hover.counter');
      $('#hover-price').innerHTML = cart.count() ? esc(totalText(cart.totals().total)) : '';
      $('#hk-info').hidden = true;
      return;
    }
    if (target.userData?.door) {
      $('#hover-cat').textContent = t('hover.cabinet'); $('#hover-cat').style.color = 'var(--sky)';
      $('#hover-name').textContent = t(target.userData.door.open ? 'hover.doorClose' : 'hover.doorOpen');
      $('#hover-price').innerHTML = '';
      $('#hk-info').hidden = true;
      return;
    }
    const p = productById.get(target);
    $('#hover-cat').textContent = catName(p.cat); $('#hover-cat').style.color = catColor[p.cat];
    $('#hover-name').textContent = p.name;
    const hp = $('#hover-price');
    hp.className = 'hover-price' + (p.old ? ' sale' : '');
    hp.innerHTML = priceHTML(p);
    $('#hk-info').hidden = false;
  }

  // ── search ─────────────────────────────────────────
  renderSearch() {
    const q = $('#q').value.trim().toLowerCase();
    const counts = { all: PRODUCTS.length, sale: PRODUCTS.filter((p) => p.old).length };
    for (const c of CATEGORIES) counts[c.id] = PRODUCTS.filter((p) => p.cat === c.id).length;
    const cats = [{ id: 'sale', color: 'var(--sale)', label: t('search.sale') }, { id: 'all', color: 'var(--ink)', label: t('search.all') },
      ...CATEGORIES.map((c) => ({ ...c, label: catName(c.id) }))];
    $('#cats').innerHTML = cats.map((c) => `<li><button data-cat="${c.id}" aria-pressed="${!q && this.cat === c.id}"><i class="dot" style="background:${c.color}"></i>${esc(c.label)}<span class="n">${counts[c.id]}</span></button></li>`).join('');
    $$('#cats button').forEach((b) => b.addEventListener('click', () => { this.cat = b.dataset.cat; $('#q').value = ''; this.renderSearch(); }));

    let list;
    if (q) list = PRODUCTS.filter((p) => (p.name + ' ' + catName(p.cat) + ' ' + p.cat + ' ' + localTag(p)).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(q.normalize('NFD').replace(/[̀-ͯ]/g, '')));
    else if (this.cat === 'sale') list = PRODUCTS.filter((p) => p.old);
    else if (this.cat === 'all') list = PRODUCTS;
    else list = PRODUCTS.filter((p) => p.cat === this.cat);
    $('#res-title').textContent = q ? `“${$('#q').value.trim()}”` : cats.find((c) => c.id === this.cat).label;
    $('#grid').innerHTML = list.length ? list.map((p) => this.cardHTML(p)).join('') : `<p class="none">${t('search.empty')}</p>`;
    $$('#grid [data-add]').forEach((b) => b.addEventListener('click', () => { this.app.take(b.dataset.add, { fromUI: true }); this.renderSearch(); }));
    $$('#grid [data-way]').forEach((b) => b.addEventListener('click', () => { this.close(true); this.app.showWay(b.dataset.way); }));
    $$('#grid [data-info]').forEach((b) => b.addEventListener('click', () => this.showProduct(b.dataset.info)));
  }

  cardHTML(p) {
    const inCart = cart.qty(p.id);
    return `<article class="card">
      <button class="card-thumb" data-info="${p.id}" aria-label="${esc(p.name)}"><img src="${this.app.thumbs.get(p.id) || ''}" data-thumb="${p.id}" alt="">${p.old ? `<span class="off">−${Math.round((1 - p.price / p.old) * 100)}%</span>` : ''}</button>
      <div class="card-info">
        <div class="card-price num ${p.old ? 'sale' : ''}">${priceHTML(p)}</div>
        <div class="card-name">${esc(p.name)}</div>
        <button class="btn ${inCart ? 'is-done' : ''}" data-add="${p.id}"><svg class="ico"><use href="#i-${inCart ? 'check' : 'bag'}"/></svg>${inCart ? `${t('btn.added')} · ${inCart}` : t('btn.add')}</button>
        <button class="link" data-way="${p.id}"><svg class="ico"><use href="#i-route"/></svg>${t('btn.way')}</button>
      </div></article>`;
  }

  // ── product detail ─────────────────────────────────
  showProduct(id) {
    this.pdId = id;
    this.openPanel('p-product');
    this.renderProduct(id);
    this.app.preview.show(productById.get(id), $('#pd-canvas'));
  }
  renderProduct(id) {
    const p = productById.get(id);
    $('#pd-name').textContent = p.name;
    const chip = $('#pd-cat'); chip.textContent = catName(p.cat); chip.style.background = catColor[p.cat];
    $('#pd-tag').textContent = localTag(p);
    $('#pd-specs').innerHTML = ['display', 'battery', 'size'].map((k) => `<dt>${t('spec.' + k)}</dt><dd>${esc(p.specs[k])}</dd>`).join('');
    const pr = $('#pd-price');
    pr.className = 'pd-price num' + (p.old ? ' sale' : '');
    pr.innerHTML = priced(p) ? `${p.old ? `<s>${fmt(p.old)} ${t('sum')}</s>` : ''}${fmt(p.price)} <small>${t('sum')}</small>` : `<small>${t('price.ask')}</small>`;
    const n = cart.qty(id), btn = $('#pd-add');
    btn.classList.toggle('is-done', !!n);
    btn.querySelector('span').textContent = n ? `${t('btn.added')} · ${n}` : t('btn.add');
  }

  // ── cart ───────────────────────────────────────────
  renderCart() {
    const n = cart.count(), { total, saved, full } = cart.totals();
    $('#cart-count').textContent = n;
    // a '+' says products sold on request are still to be priced
    const ask = cart.lines().some(({ p }) => !priced(p));
    $('#cart-total').textContent = ask ? (total ? fmt(total) + ' +' : '—') : fmt(total);
    $('#cart-n').textContent = t('cart.items', { n });
    $('#cart-empty').hidden = !!n;
    $('#cart-foot').hidden = !n;
    $('#c-sub').textContent = money(full);
    $('#c-saved').textContent = '−' + money(saved);
    $('#c-saved').parentElement.hidden = !saved;
    $('#c-total').textContent = totalText(total);
    $('#lines').innerHTML = cart.lines().map(({ p, qty }) => `<li class="line">
      <img src="${this.app.thumbs.get(p.id) || ''}" data-thumb="${p.id}" alt="">
      <div><div class="line-name">${esc(p.name)}</div><div class="muted small">${priceStr(p)}</div></div>
      <div class="line-sum num">${p.old ? `<s>${fmt(p.old * qty)}</s>` : ''}${priced(p) ? fmt(p.price * qty) : '—'}</div>
      <div class="line-ctl">
        <span class="step"><button data-dec="${p.id}" aria-label="−"><svg class="ico"><use href="#i-minus"/></svg></button><b class="num">${qty}</b><button data-inc="${p.id}" aria-label="+"><svg class="ico"><use href="#i-plus"/></svg></button></span>
        <button class="link" data-where="${p.id}"><svg class="ico"><use href="#i-pin"/></svg>${t('cart.where')}</button>
        <button class="trash" data-del="${p.id}" aria-label="${t('cart.remove')}"><svg class="ico"><use href="#i-trash"/></svg></button>
      </div></li>`).join('');
    $$('#lines [data-dec]').forEach((b) => b.addEventListener('click', () => cart.set(b.dataset.dec, cart.qty(b.dataset.dec) - 1)));
    $$('#lines [data-inc]').forEach((b) => b.addEventListener('click', () => cart.add(b.dataset.inc)));
    $$('#lines [data-del]').forEach((b) => b.addEventListener('click', () => cart.set(b.dataset.del, 0)));
    $$('#lines [data-where]').forEach((b) => b.addEventListener('click', () => { this.close(true); this.app.showWay(b.dataset.where); }));
    if (this.open === 'p-checkout' && !$('#co-form').hidden) this.renderCheckout();
  }
  bumpCart() {
    const b = $('#b-cart');
    b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump');
  }

  renderCheckout() {
    const lines = cart.lines();
    $('#co-lines').innerHTML = lines.map(({ p, qty }) => `<li><span>${esc(p.name)} × ${qty}</span><b class="num">${priced(p) ? fmt(p.price * qty) : t('price.ask')}</b></li>`).join('') || `<li class="muted">${t('cart.empty')}</li>`;
    $('#co-total').textContent = totalText(cart.totals().total);
    $('#co-pay').disabled = !lines.length || this.sending;
    $('#co-err').hidden = true;
  }
  // Sends the order to /api/order (see api/order.js), which forwards it to the shop.
  async pay() {
    if (!cart.count() || this.sending) return;
    const f = $('#co-form'), err = $('#co-err'), btn = $('#co-pay');
    const data = { name: f.name.value.trim(), phone: f.phone.value.trim(), ship: f.ship.value, address: f.address.value.trim(),
      note: f.note.value.trim(), website: f.website.value, lang: getLang(), items: cart.lines().map(({ p, qty }) => ({ id: p.id, qty })) };
    const fail = (key, field) => { err.textContent = t('co.err.' + key); err.hidden = false; if (field) f[field].focus(); };
    if (data.name.length < 2) return fail('name', 'name');
    if (!/^[+\d\s()-]{7,}$/.test(data.phone) || data.phone.replace(/\D/g, '').length < 9) return fail('phone', 'phone');
    if (data.ship === 'delivery' && data.address.length < 5) return fail('address', 'address');
    err.hidden = true; this.sending = true; btn.disabled = true; btn.firstElementChild.textContent = t('co.sending');
    try {
      const r = await fetch('/api/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      const out = await r.json().catch(() => ({}));
      if (!r.ok || !out.ok) return fail(['name', 'phone', 'address', 'items'].includes(out.error) ? out.error : 'net', ['name', 'phone', 'address'].includes(out.error) ? out.error : null);
      $('#co-num').textContent = out.number;
      cart.clear(); f.note.value = '';
      f.hidden = true; $('#co-done').hidden = false;
      this.app.sound('pay');
    } catch { fail('net'); } finally {
      this.sending = false; btn.disabled = !cart.count(); btn.firstElementChild.textContent = t('co.pay');
    }
  }

  // ── settings ───────────────────────────────────────
  bindSettings() {
    const s = this.app.settings;
    const sens = $('#s-sens'), sv = $('#sens-v');
    sens.value = s.sens; sv.textContent = Math.round(s.sens * 100) + ' %';
    sens.addEventListener('input', () => { s.sens = +sens.value; sv.textContent = Math.round(s.sens * 100) + ' %'; this.app.saveSettings(); });
    for (const k of ['invert', 'bob', 'sound']) {
      const el = $('#s-' + k);
      el.checked = !!s[k];
      el.addEventListener('change', () => { s[k] = el.checked; this.app.saveSettings(); });
    }
    $$('input[name=gfx]').forEach((r) => {
      r.checked = r.value === s.gfx;
      r.addEventListener('change', () => { s.gfx = r.value; this.app.saveSettings(); });
    });
  }

  // ── maps ───────────────────────────────────────────
  drawMap(ctx, w, h, { follow, scale, labels }) {
    const { map, player, nav } = this.app;
    ctx.save();
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#d9dee4'; ctx.fillRect(0, 0, w, h);
    ctx.translate(w / 2, h / 2);
    if (follow) { ctx.rotate(player.yaw); ctx.scale(scale, scale); ctx.translate(-player.pos.x, -player.pos.y); }
    else { ctx.scale(scale, scale); ctx.translate(-(BOUNDS.minX + BOUNDS.maxX) / 2, -(BOUNDS.minZ + BOUNDS.maxZ) / 2); }
    ctx.fillStyle = '#f7f4ee';
    ctx.fillRect(BOUNDS.minX, BOUNDS.minZ, BOUNDS.maxX - BOUNDS.minX, BOUNDS.maxZ - BOUNDS.minZ);
    for (const r of map.rects) {
      ctx.fillStyle = r.color;
      ctx.fillRect(r.minX, r.minZ, r.maxX - r.minX, r.maxZ - r.minZ);
    }
    if (nav.path && nav.target) {
      ctx.strokeStyle = '#0a74e8'; ctx.lineWidth = 0.12; ctx.setLineDash([0.25, 0.18]); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(player.pos.x, player.pos.y);
      for (const p of nav.path.slice(1)) ctx.lineTo(p.x, p.y);
      ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#0a74e8';
      ctx.beginPath(); ctx.arc(nav.target.x, nav.target.y, 0.22, 0, Math.PI * 2); ctx.fill();
    }
    if (labels) {
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = '600 0.22px Barlow Condensed, sans-serif';
      ctx.fillStyle = '#0f1114';
      for (const l of map.labels) ctx.fillText(l.text().toUpperCase(), l.x, l.z);
    }
    ctx.translate(player.pos.x, player.pos.y);
    ctx.rotate(-player.yaw);
    const s = follow ? 0.6 : 0.7;
    ctx.fillStyle = '#0f1114'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 0.07;
    ctx.beginPath(); ctx.moveTo(0, -0.55 * s); ctx.lineTo(0.38 * s, 0.4 * s); ctx.lineTo(0, 0.2 * s); ctx.lineTo(-0.38 * s, 0.4 * s); ctx.closePath();
    ctx.fill(); ctx.stroke();
    ctx.restore();
  }
  drawMini() {
    const c = $('#minimap');
    this.drawMap(c.getContext('2d'), c.width, c.height, { follow: true, scale: 16 });
  }
  drawBigMap() {
    const c = $('#bigmap');
    const r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio);
    c.width = r.width * dpr; c.height = r.height * dpr;
    const scale = Math.min(c.width / (BOUNDS.maxX - BOUNDS.minX + 1), c.height / (BOUNDS.maxZ - BOUNDS.minZ + 1));
    this.drawMap(c.getContext('2d'), c.width, c.height, { follow: false, scale, labels: true });
  }
}
