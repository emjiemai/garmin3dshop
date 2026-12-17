// Receives an order from the 3D shop and sends it to the shop's Telegram chat.
//
// Runs on Vercel as a serverless function (POST /api/order). Needs two
// environment variables, set in the Vercel project settings (never in code):
//   TELEGRAM_BOT_TOKEN  token of the bot that posts orders (from @BotFather)
//   TELEGRAM_CHAT_ID    chat, group or channel the bot posts to
// With ORDER_DRY_RUN=1 the order is checked and printed but not sent (local tests).
//
// Prices are always taken from the catalogue here, never from the browser.
import { productById } from '../src/catalog.js';

const LIMITS = { name: 100, phone: 40, address: 300, note: 500, lines: 30, qty: 99 };
const clean = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : '');
const html = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const sum = (n) => Math.round(n).toLocaleString('ru-RU').replace(/ /g, ' ') + " so'm";

export function checkOrder(body) {
  if (!body || typeof body !== 'object') return { error: 'bad_request' };
  if (body.website) return { error: 'bad_request' };                    // hidden field only bots fill in
  const name = clean(body.name, LIMITS.name), phone = clean(body.phone, LIMITS.phone);
  const ship = body.ship === 'delivery' ? 'delivery' : 'pickup';
  const address = clean(body.address, LIMITS.address), note = clean(body.note, LIMITS.note);
  if (name.length < 2) return { error: 'name' };
  if (!/^[+\d\s()-]{7,}$/.test(phone) || phone.replace(/\D/g, '').length < 9) return { error: 'phone' };
  if (ship === 'delivery' && address.length < 5) return { error: 'address' };
  if (!Array.isArray(body.items) || !body.items.length || body.items.length > LIMITS.lines) return { error: 'items' };
  const lines = [];
  for (const it of body.items) {
    const p = productById.get(it?.id), qty = Math.floor(Number(it?.qty));
    if (!p || !(qty >= 1 && qty <= LIMITS.qty)) return { error: 'items' };
    lines.push({ id: p.id, name: p.name, price: p.price, qty });
  }
  const total = lines.reduce((a, l) => a + (l.price ?? 0) * l.qty, 0);
  return { order: { name, phone, ship, address, note, lines, total, lang: clean(body.lang, 5) } };
}

export function orderNumber(now = new Date()) {
  const d = now.toISOString().slice(2, 10).replace(/-/g, '');
  return `G3D-${d}-${Math.floor(1000 + Math.random() * 9000)}`;
}

export function telegramText(o, num) {
  return [
    `🛒 <b>Yangi buyurtma ${html(num)}</b> (3D doʻkon)`,
    '',
    ...o.lines.map((l) => `• ${html(l.name)} × ${l.qty} — ${l.price == null ? 'narxi soʻrov boʻyicha' : sum(l.price * l.qty)}`),
    `<b>Jami: ${sum(o.total)}</b>`,
    '',
    `👤 ${html(o.name)}`,
    `📞 ${html(o.phone)}`,
    o.ship === 'delivery' ? `🚚 Yetkazib berish: ${html(o.address)}` : '🏬 Doʻkondan olib ketish',
    o.note ? `💬 ${html(o.note)}` : '',
    o.lang ? `🌐 ${html(o.lang)}` : '',
  ].filter((l, i, a) => l !== '' || a[i - 1] !== '').join('\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return res.status(405).json({ error: 'method' }); }
  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
  const { error, order } = checkOrder(body);
  if (error) return res.status(400).json({ error });

  const num = orderNumber(), text = telegramText(order, num);
  if (process.env.ORDER_DRY_RUN === '1') { console.log('[order dry run]\n' + text); return res.status(200).json({ ok: true, number: num, dryRun: true }); }

  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return res.status(503).json({ error: 'not_configured' });
  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, parse_mode: 'HTML', disable_web_page_preview: true }),
    });
    if (!r.ok) { console.error('telegram', r.status, await r.text().catch(() => '')); return res.status(502).json({ error: 'send' }); }
  } catch (e) {
    console.error('telegram', e); return res.status(502).json({ error: 'send' });
  }
  return res.status(200).json({ ok: true, number: num });
}
