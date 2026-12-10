'use strict';
const crypto = require('node:crypto');
const cfg = require('./config');

// ---- SMS --------------------------------------------------------------
// Add a real adapter (Eskiz, PlayMobile ...) with a send(phone, text) method.
const sms = {
  console: { send(phone, text) { console.log(`[SMS -> +998${phone}] ${text}`); } },
  eskiz: eskiz(),
};

// Eskiz (notify.eskiz.uz): login -> Bearer token (cached) -> send. Credentials only from env.
function eskiz() {
  const base = 'https://notify.eskiz.uz/api';
  let token = null;
  async function call(path, fields, auth) {
    const body = new URLSearchParams(fields);
    const headers = { 'content-type': 'application/x-www-form-urlencoded' };
    if (auth) headers.authorization = 'Bearer ' + token;
    const r = await fetch(base + path, { method: 'POST', headers, body, signal: AbortSignal.timeout(10000) });
    return { status: r.status, json: await r.json().catch(() => ({})) };
  }
  async function login() {
    const { email, password } = cfg.eskiz;
    if (!email || !password) throw new Error('ESKIZ_EMAIL / ESKIZ_PASSWORD not set');
    const r = await call('/auth/login', { email, password }, false);
    token = r.json && r.json.data && r.json.data.token;
    if (!token) throw new Error('Eskiz login failed (' + r.status + ')');
  }
  async function send(phone, text) {
    try {
      if (!token) await login();
      let r = await call('/message/sms/send', { mobile_phone: '998' + phone, message: text, from: cfg.eskiz.from }, true);
      if (r.status === 401) { await login(); r = await call('/message/sms/send', { mobile_phone: '998' + phone, message: text, from: cfg.eskiz.from }, true); }
      if (r.status >= 300) console.error('Eskiz SMS rad etildi:', r.status, JSON.stringify(r.json).slice(0, 200));
    } catch (e) { console.error('Eskiz SMS xato:', e.message); }
  }
  return { send };
}
function smsProvider() {
  const p = sms[cfg.smsProvider];
  if (!p) throw new Error(`SMS provider "${cfg.smsProvider}" is not configured`);
  if (cfg.production && cfg.smsProvider === 'console') throw new Error('Set a real SMS provider for production');
  return p;
}

// ---- Card gateway -------------------------------------------------------
// Interface: linkCard({number, expire}) -> {token, last4, brand, needsCode}
//            confirmCard(token, code)     -> true/false
//            charge(token, amount)        -> {ok, ref}
// A real adapter (Payme Subscribe API, Click, Uzcard/Humo processing) needs merchant credentials
// and should receive card data in the browser directly, so card numbers never touch this server.
const mock = {
  code: '123456',
  linkCard({ number, expire }) {
    const n = String(number).replace(/\D/g, '');
    if (!/^(8600|9860)\d{12}$/.test(n)) throw new Error('Faqat Uzcard (8600) yoki Humo (9860) kartalari qabul qilinadi');
    if (!luhnOk(n)) throw new Error('Karta raqami noto\'g\'ri');
    if (expire !== undefined) {
      const m = /^(\d{2})\/(\d{2})$/.exec(String(expire)), now = new Date();
      if (!m || +m[1] < 1 || +m[1] > 12 || 2000 + +m[2] < now.getFullYear() || (2000 + +m[2] === now.getFullYear() && +m[1] < now.getMonth() + 1))
        throw new Error("Amal qilish muddati noto'g'ri");
    }
    return { token: 'mock_' + crypto.randomBytes(12).toString('hex'), last4: n.slice(-4),
             brand: n.startsWith('8600') ? 'Uzcard' : 'Humo', needsCode: true };
  },
  confirmCard(_token, code) { return String(code) === this.code; },
  charge(_token, amount) { return { ok: amount > 0, ref: 'mock_' + crypto.randomBytes(6).toString('hex') }; },
};
function luhnOk(n) {
  let s = 0, d = false;
  for (let i = n.length - 1; i >= 0; i--) { let x = +n[i]; if (d) { x *= 2; if (x > 9) x -= 9; } s += x; d = !d; }
  return s % 10 === 0;
}
function gateway() {
  if (cfg.gateway === 'mock') {
    if (cfg.production) throw new Error('Mock gateway cannot run in production');
    return mock;
  }
  if (cfg.gateway === 'click') throw new Error("Karta ulash o'chirilgan: hisobni Click orqali to'ldiring");
  throw new Error(`Gateway "${cfg.gateway}" is not implemented.`);
}

module.exports = { smsProvider, gateway, luhnOk };
