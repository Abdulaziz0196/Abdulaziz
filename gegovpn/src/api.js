'use strict';
// Mini App uchun HTTP API. Foydalanuvchi Telegram initData orqali tanib olinadi (parol kerak emas).
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const P = require('./pricing');

function verifyInitData(initData, botToken, maxAgeSec = 86400, nowSec = Math.floor(Date.now() / 1000)) {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash'); if (!hash) return null;
  params.delete('hash');
  const check = [...params.entries()].sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${k}=${v}`).join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = crypto.createHmac('sha256', secret).update(check).digest('hex');
  const a = Buffer.from(calc), b = Buffer.from(hash);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  if (nowSec - Number(params.get('auth_date') || 0) > maxAgeSec) return null;
  try { const u = JSON.parse(params.get('user')); return u && u.id ? { id: u.id, username: u.username, start: params.get('start_param') } : null; }
  catch { return null; }
}

function createApi({ cfg, core, tgApi = null }) {
  const page = (f) => fs.readFileSync(path.join(__dirname, '..', 'public', f));
  const isAdmin = (id) => cfg.adminIds.includes(id);
  const notify = (id, text) => tgApi && tgApi.sendMessage(id, text).catch(() => {});
  let broadcasting = false;
  const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

  // tarix yozuvini oddiy turga aylantiradi (ichki izohni foydalanuvchiga ko'rsatmaymiz)
  const kind = (r) => (/^buy/.test(r) ? 'buy' : /^promo/.test(r) ? 'promo' : /^referral/.test(r) ? 'ref' : /^refund/.test(r) ? 'refund' : /^admin/.test(r) ? 'bonus' : 'topup');
  function me(u) {
    const rate = core.getRate(); const sub = core.sub(u.id); const active = !!sub && sub.expire > core.clock();
    return {
      balance_rub: u.balance / 100, balance_uzs: Math.round((u.balance / 100) * rate), rate,
      sub: sub ? { expire: sub.expire, devices: sub.devices, active } : null,
      keys: core.keys(u.id).map((k) => ({ idx: k.idx, url: k.sub_url })),
      trial_available: !u.trial_used && !u.paid_once,
      ref_link: `https://t.me/${cfg.botUsername}?start=ref_${u.id}`,
      prices: { monthly: P.MONTHLY, extra_device: P.EXTRA_DEVICE, max_devices: P.MAX_DEVICES, referral: P.REFERRAL_BONUS, trial_days: P.TRIAL_DAYS },
      countries: cfg.countries, support: cfg.support, site: cfg.siteUrl, bot: cfg.botUsername,
      name: u.username || '', id: u.id,
      history: core.history(u.id, 15).map((h) => ({ rub: h.delta / 100, ts: h.ts, kind: kind(h.reason) })),
    };
  }

  async function handle(req, res) {
    const url = req.url.split('?')[0];
    const STATIC = { '/logo.png': 'image/png', '/icon.png': 'image/png', '/banner.jpg': 'image/jpeg' };
    if (req.method === 'GET' && STATIC[url]) {
      res.writeHead(200, { 'content-type': STATIC[url], 'cache-control': 'public, max-age=86400' });
      return res.end(page(url.slice(1)));
    }
    if (req.method === 'GET' && (url === '/' || url === '/app' || url === '/admin')) {
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache' });
      return res.end(page(url === '/admin' ? 'admin.html' : 'index.html'));
    }
    if (!url.startsWith('/api/')) return false;
    const tg = verifyInitData(req.headers['x-init-data'], cfg.botToken);
    if (!tg) return send(res, 401, { error: 'auth' });
    const isAdm = url.startsWith('/api/admin/');
    if (isAdm && !isAdmin(tg.id)) return send(res, 403, { error: 'admin' });
    const u = isAdm ? null : core.ensureUser(tg.id, tg.username, /^ref_(\d+)$/.test(tg.start || '') ? Number(tg.start.slice(4)) : null);
    let body = {};
    if (req.method === 'POST') {
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > 5000) return send(res, 413, {}); }
      try { body = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { error: 'json' }); }
    }
    try {
      if (isAdm) return await admin(url.slice(11), body, res);
      if (url === '/api/me') return send(res, 200, me(u));
      if (url === '/api/trial') { const r = await core.startTrial(u.id); return send(res, r.ok ? 200 : 400, r.ok ? me(core.user(u.id)) : { error: 'trial_used' }); }
      if (url === '/api/buy') {
        const r = await core.purchase(u.id, Number(body.months), Number(body.devices));
        if (!r.ok) return send(res, 402, { error: 'balance', need_rub: r.need / 100, need_uzs: Math.ceil((r.need / 100) * core.getRate()) });
        return send(res, 200, { ...me(core.user(u.id)), bonusTo: r.bonusTo });
      }
      if (url === '/api/topup') {
        const method = body.method, amount = Math.floor(Number(body.amount)); const p = cfg.pay;
        if (!(amount >= 1000 || (method === 'ru' && amount >= 10)) || amount > 5_000_000) return send(res, 400, { error: 'amount' });
        if (method === 'humo') { const inv = core.createHumoInvoice(u.id, amount); return send(res, 200, { method, invoice: inv.id, card: p.humoCard, owner: p.humoOwner, amount: inv.amount, currency: 'UZS', expires: inv.expires }); }
        if (method === 'uz' || method === 'ru') {
          const inv = core.createManualInvoice(u.id, method === 'ru' ? 'RUB' : 'UZS', amount);
          return send(res, 200, { method, invoice: inv.id, card: method === 'ru' ? p.ruCard : p.uzCard, owner: method === 'ru' ? p.ruOwner : '', amount, currency: inv.currency, send_proof: true });
        }
        return send(res, 400, { error: 'method' });
      }
      if (url === '/api/promo') {
        const r = core.redeemPromo(u.id, body.code);
        if (!r.ok) return send(res, 400, { error: r.reason });
        return send(res, 200, { ...me(core.user(u.id)), added: r.kop / 100 });
      }
      if (url === '/api/invoice') { const inv = core.invoice(Number(body.id)); return send(res, 200, inv && inv.user_id === u.id ? { status: inv.status } : { status: 'none' }); }
      return send(res, 404, { error: 'not_found' });
    } catch (e) { console.error('api', e); return send(res, 500, { error: 'server' }); }
  }
  // ---- admin panel API (faqat ADMIN_IDS)
  async function admin(op, body, res) {
    const rub = (k) => k / 100;
    if (op === 'stats') { const s = core.adminStats(); return send(res, 200, { ...s, balance: rub(s.balance), income7: rub(s.income7), income30: rub(s.income30) }); }
    if (op === 'invoices') return send(res, 200, core.pendingInvoices().map((i) => ({ id: i.id, user_id: i.user_id, username: i.username, amount: i.amount, currency: i.currency, created: i.created })));
    if (op === 'invoice') {
      const id = Number(body.id); const inv = core.invoice(id);
      if (!inv) return send(res, 404, { error: 'not_found' });
      if (body.action === 'ok') {
        const r = core.settle(id, 'manual'); if (!r) return send(res, 409, { error: 'done' });
        notify(inv.user_id, `✅ To'lov tasdiqlandi: +${rub(r.kopeks)} ₽ balansga tushdi.`);
        return send(res, 200, { ok: true });
      }
      if (!core.reject(id)) return send(res, 409, { error: 'done' });
      notify(inv.user_id, "❌ To'lov tasdiqlanmadi. Savol bo'lsa yordamga yozing.");
      return send(res, 200, { ok: true });
    }
    if (op === 'proof') {
      const inv = core.invoice(Number(body.id));
      if (!inv || !inv.proof || !tgApi) return send(res, 404, {});
      const f = await tgApi.getFile(inv.proof);
      const r = await fetch(`https://api.telegram.org/file/bot${cfg.botToken}/${f.file_path}`);
      if (!r.ok) return send(res, 502, {});
      res.writeHead(200, { 'content-type': r.headers.get('content-type') || 'image/jpeg', 'cache-control': 'private, max-age=3600' });
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    if (op === 'users') return send(res, 200, core.findUsers(body.q).map((u) => ({
      id: u.id, username: u.username, balance: rub(u.balance), paid: !!u.paid_once, trial: !!u.trial_used, created: u.created,
      expire: u.expire || null, devices: u.devices || 0, active: !!u.expire && u.expire > core.clock() })));
    if (op === 'credit') {
      const id = Number(body.id), r = Number(body.rub);
      if (!core.user(id) || !Number.isFinite(r) || r === 0 || Math.abs(r) > 100000) return send(res, 400, { error: 'bad' });
      core.credit(id, Math.round(r * 100), 'admin panel');
      if (r > 0) notify(id, `🎁 Balansingizga +${r} ₽ qo'shildi.`);
      return send(res, 200, { ok: true, balance: rub(core.user(id).balance) });
    }
    if (op === 'promos') return send(res, 200, core.promos().map((p) => ({ code: p.code, rub: p.kop / 100, left: p.uses_left, used: p.used })));
    if (op === 'promo_add') { try { const p = core.createPromo(body.code, Number(body.rub), Number(body.uses)); return send(res, 200, { ok: true, code: p.code }); } catch { return send(res, 400, { error: 'bad' }); } }
    if (op === 'promo_del') return send(res, 200, { ok: core.deletePromo(body.code) });
    if (op === 'rate') { const v = Number(body.rate); if (!(v > 0 && v < 10000)) return send(res, 400, { error: 'bad' }); core.setRate(v); return send(res, 200, { ok: true, rate: v }); }
    if (op === 'broadcast') {
      const text = String(body.text || '').trim();
      if (!text || text.length > 3500 || !tgApi) return send(res, 400, { error: 'bad' });
      if (broadcasting) return send(res, 409, { error: 'busy' });
      const ids = core.userIds(); broadcasting = true;
      (async () => { // fonda: Telegram limiti ~25 xabar/soniya
        try { for (const id of ids) { await tgApi.sendMessage(id, text).catch(() => {}); await new Promise((r) => setTimeout(r, 45)); } }
        finally { broadcasting = false; }
      })();
      return send(res, 200, { ok: true, count: ids.length });
    }
    return send(res, 404, { error: 'not_found' });
  }
  return { handle };
}
module.exports = { createApi, verifyInitData };
