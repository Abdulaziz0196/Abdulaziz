'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const cfg = require('./config');
const { open } = require('./db');
const make = require('./service');
const { HttpError } = make;

function createServer(db, svc = make(db)) {
  const page = path.join(__dirname, '..', 'web', 'index.html');
  const routes = {
    'GET /api/config': { open: true, h: () => ({ demo: !cfg.production, gateway: cfg.gateway, click: svc.click.enabled() ? true : false }) },
    'POST /api/topup/click': { h: (u, b) => svc.click.createTopup(u.id, Number(b.amount)) },
    'GET /api/topup/status': { h: (u, b, t, q) => svc.click.status(u.id, Number(q.get('id'))) || {} },
    'POST /click/prepare': { open: true, h: (u, b) => svc.click.prepare(b) },
    'POST /click/complete': { open: true, h: (u, b) => svc.click.complete(b) },
    'POST /api/auth/start': { open: true, h: (u, b) => svc.startAuth(b.phone) },
    'POST /api/auth/verify': { open: true, h: (u, b) => svc.verifyAuth(b.phone, b.code) },
    'POST /api/auth/logout': { h: (u, b, tok) => (svc.logout(tok), {}) },
    'GET /api/me': { h: u => svc.me(u.id) },
    'POST /api/me': { h: (u, b) => (svc.setName(u, b.name), {}) },
    'GET /api/history': { h: u => svc.history(u.id) },
    'POST /api/cards': { h: (u, b) => svc.linkCard(u.id, b) },
    'POST /api/cards/confirm': { h: (u, b) => (svc.confirmCard(u.id, b.cardId, b.code), {}) },
    'POST /api/cards/remove': { h: (u, b) => (svc.removeCard(u.id, b.cardId), {}) },
    'POST /api/topup': { h: (u, b) => (svc.topup(u.id, b.cardId, b.amount), {}) },
    'POST /api/transfer': { h: (u, b) => (svc.transfer(u.id, b.phone, b.amount), {}) },
    'POST /api/pay': { h: (u, b) => (svc.pay(u.id, b.service, b.account, b.amount, b.funding), {}) },
    'POST /api/repay': { h: (u, b) => svc.repay(u.id, b.loanId, b.amount) },
  };
  const hits = new Map(); // tiny per-IP rate limit
  return http.createServer((req, res) => {
    const send = (code, obj, type = 'application/json') => {
      res.writeHead(code, { 'content-type': type + '; charset=utf-8', 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
      res.end(type === 'application/json' ? JSON.stringify(obj) : obj);
    };
    const url = req.url.split('?')[0];
    if (req.method === 'GET' && (url === '/' || url === '/index.html')) return send(200, fs.readFileSync(page, 'utf8'), 'text/html');
    const route = routes[`${req.method} ${url}`];
    const query = new URL(req.url, 'http://x').searchParams;
    if (!route) return send(404, { error: 'Topilmadi' });
    const ip = req.socket.remoteAddress, t = Date.now(), h = (hits.get(ip) || []).filter(x => t - x < 60000);
    h.push(t); hits.set(ip, h);
    if (h.length > 120) return send(429, { error: "So'rovlar juda ko'p" });
    let raw = '';
    req.on('data', c => { raw += c; if (raw.length > 10000) req.destroy(); });
    req.on('end', () => {
      try {
        const form = /urlencoded/.test(req.headers['content-type'] || '');
        const body = !raw ? {} : form ? Object.fromEntries(new URLSearchParams(raw)) : JSON.parse(raw);
        const auth = (req.headers.authorization || '').replace(/^Bearer /, '');
        let user = null;
        if (!route.open) { user = svc.userByToken(auth); if (!user) return send(401, { error: 'Qayta kiring' }); }
        send(200, route.h(user, body, auth, query) ?? {});
      } catch (e) {
        if (e instanceof HttpError) return send(e.status, { error: e.message });
        if (e instanceof SyntaxError) return send(400, { error: "Noto'g'ri so'rov" });
        console.error(e); send(500, { error: 'Server xatosi' });
      }
    });
  });
}

if (require.main === module) {
  const db = open(cfg.dbFile);
  createServer(db).listen(cfg.port, () => console.log(`MyPay: http://localhost:${cfg.port}  (${cfg.production ? 'production' : 'test mode, mock gateway'})`));
}
module.exports = { createServer };
