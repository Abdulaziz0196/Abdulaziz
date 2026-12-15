'use strict';
const crypto = require('node:crypto');

// Checks Telegram.WebApp.initData as described in the Mini Apps docs. Returns the user or null.
function verifyInitData(initData, botToken, maxAgeS, now = Date.now()) {
  if (!initData || !botToken) return null;
  const p = new URLSearchParams(initData);
  const hash = p.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return null;
  p.delete('hash');
  const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const calc = crypto.createHmac('sha256', secret).update(check).digest('hex');
  if (!crypto.timingSafeEqual(Buffer.from(calc, 'hex'), Buffer.from(hash, 'hex'))) return null;
  const authDate = Number(p.get('auth_date'));
  if (!authDate || now / 1000 - authDate > maxAgeS) return null;
  try { const u = JSON.parse(p.get('user')); return u && Number.isSafeInteger(u.id) ? u : null; }
  catch { return null; }
}

// Builds a valid initData string. Used only by tests.
function signInitData(user, botToken, authDate = Math.floor(Date.now() / 1000)) {
  const p = new URLSearchParams({ auth_date: String(authDate), query_id: 'AAE', user: JSON.stringify(user) });
  const check = [...p.entries()].map(([k, v]) => `${k}=${v}`).sort().join('\n');
  const secret = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  p.set('hash', crypto.createHmac('sha256', secret).update(check).digest('hex'));
  return p.toString();
}

module.exports = { verifyInitData, signInitData };
