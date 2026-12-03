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

function createApi({ cfg, core, notifyAdmins = () => {} }) {
  const html = () => fs.readFileSync(path.join(__dirname, '..', 'public', 'index.html'));
  const send = (res, code, obj) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(obj)); };

  function me(u) {
    const rate = core.getRate(); const sub = core.sub(u.id); const active = !!sub && sub.expire > core.clock();
    return {
      balance_rub: u.balance / 100, balance_uzs: Math.round((u.balance / 100) * rate), rate,
      sub: sub ? { expire: sub.expire, devices: sub.devices, active } : null,
      keys: core.keys(u.id).map((k) => ({ idx: k.idx, url: k.sub_url })),
      trial_available: !u.trial_used && !u.paid_once,
      ref_link: `https://t.me/${cfg.botUsername}?start=ref_${u.id}`,
      prices: { monthly: P.MONTHLY, extra_device: P.EXTRA_DEVICE, max_devices: P.MAX_DEVICES, referral: P.REFERRAL_BONUS, trial_days: P.TRIAL_DAYS },
      countries: cfg.countries, support: cfg.support,
    };
  }

  async function handle(req, res) {
    const url = req.url.split('?')[0];
    if (req.method === 'GET' && (url === '/' || url === '/app')) { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(html()); }
    if (!url.startsWith('/api/')) return false;
    const tg = verifyInitData(req.headers['x-init-data'], cfg.botToken);
    if (!tg) return send(res, 401, { error: 'auth' });
    const u = core.ensureUser(tg.id, tg.username, /^ref_(\d+)$/.test(tg.start || '') ? Number(tg.start.slice(4)) : null);
    let body = {};
    if (req.method === 'POST') {
      let raw = ''; for await (const c of req) { raw += c; if (raw.length > 5000) return send(res, 413, {}); }
      try { body = raw ? JSON.parse(raw) : {}; } catch { return send(res, 400, { error: 'json' }); }
    }
    try {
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
      if (url === '/api/invoice') { const inv = core.invoice(Number(body.id)); return send(res, 200, inv && inv.user_id === u.id ? { status: inv.status } : { status: 'none' }); }
      return send(res, 404, { error: 'not_found' });
    } catch (e) { console.error('api', e); return send(res, 500, { error: 'server' }); }
  }
  return { handle };
}
module.exports = { createApi, verifyInitData };
