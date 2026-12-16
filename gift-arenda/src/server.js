'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const cfg = require('./config');
const { open } = require('./db');
const { realTg, fakeTg } = require('./tg');
const { verifyInitData } = require('./auth');
const make = require('./service');
const makeBot = require('./bot');
const { HttpError } = make;

const EMOJI = { 'Ice Bag': '🧊', 'Rocket Cat': '🚀', 'Lucky Duck': '🐥', 'Diamond Ring': '💍', 'Snow Globe': '🔮', 'Neon Heart': '💜', 'Toy Bear': '🧸', 'Party Frog': '🐸' };
const hex = n => '#' + (Number(n) >>> 0).toString(16).padStart(6, '0').slice(-6);
// Picture for listings without a Telegram sticker (demo gifts, usernames, numbers).
function svgFor(l) {
  const c1 = l.color_center != null ? hex(l.color_center) : { username: '#7c4dff', number: '#2f80ff', other: '#ff7a59' }[l.kind] || '#555';
  const c2 = l.color_edge != null ? hex(l.color_edge) : { username: '#2a0f6b', number: '#0b2a6b', other: '#5a1a0b' }[l.kind] || '#222';
  const sym = l.kind === 'gift' ? (EMOJI[l.collection] || '🎁') : l.kind === 'username' ? '@' : l.kind === 'number' ? '☎' : '★';
  const pat = Array.from({ length: 12 }, (_, i) => `<text x="${(i % 4) * 26 + 6}" y="${Math.floor(i / 4) * 34 + 18}" font-size="11" opacity=".16">${l.kind === 'gift' ? sym : '✦'}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#g)"/>${pat}<text x="50" y="${l.kind === 'gift' ? 66 : 64}" font-size="${l.kind === 'gift' ? 46 : 44}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" fill="#fff">${sym}</text></svg>`;
}

function seedDemo(db, svc, tg) {
  if (db.prepare('SELECT COUNT(*) AS n FROM users').get().n) return;
  const owners = [{ id: 101, first_name: 'Aziz', username: 'aziz_gifts' }, { id: 102, first_name: 'Madina', username: 'madina_nft' }];
  const gifts = [
    [101, 'Ice Bag', 'Frost', 'Onyx Black', 0x3a3a3a, 0x121212, 25], [101, 'Rocket Cat', 'Fishy', 'Lime', 0x8fbf5a, 0x3f7a2e, 0],
    [101, 'Lucky Duck', 'Santa', 'Ice Blue', 0x8ec5ff, 0x2f6fd6, 25], [102, 'Diamond Ring', 'Royal', 'Purple', 0xa98bff, 0x4a2a9a, 0],
    [102, 'Snow Globe', 'Village', 'Midnight', 0x3a5bd9, 0x0d1a4a, 0], [102, 'Neon Heart', 'Pulse', 'Pink', 0xff7ab8, 0x9a1f5c, 25],
    [101, 'Toy Bear', 'Classic', 'Caramel', 0xe0a865, 0x7a4a1a, 0], [102, 'Party Frog', 'Disco', 'Emerald', 0x3ad99a, 0x0d5a3a, 0],
  ];
  for (const o of owners) { svc.saveConnection(tg.connect(o.id)); svc.upsertUser(o); tg.acc(o.id).stars = 500; }
  // The demo visitor (id 777) starts connected, with stars for testing.
  svc.saveConnection(tg.connect(777)); svc.upsertUser({ id: 777, first_name: 'Mehmon' }); tg.acc(777).stars = 200;
  svc.paid(777, { currency: 'XTR', total_amount: 1000, invoice_payload: 'topup:777:1000', telegram_payment_charge_id: 'demo_seed' });
  gifts.forEach(([uid, base, model, backdrop, center, edge, cost], i) =>
    tg.addGift(uid, { base, name: `${base.replace(/ /g, '')}-${1000 + i * 137}`, number: 1000 + i * 137, model, backdrop, center, edge, cost }));
  return (async () => {
    // Usernames and numbers first, so the newest-first market opens with gifts.
    svc.saveListing(101, { kind: 'username', title: 'crypto', price_per_day: 80, deposit: 300, max_days: 30 });
    svc.saveListing(102, { kind: 'username', title: 'tashkent', price_per_day: 60, deposit: 200, max_days: 30 });
    svc.saveListing(101, { kind: 'number', title: '+888 0123 4567', price_per_day: 45, deposit: 150, max_days: 30 });
    svc.saveListing(102, { kind: 'number', title: '+888 7777 0007', price_per_day: 90, deposit: 300, max_days: 30 });
    for (const o of owners) await svc.syncGifts(o.id);
    const prices = [35, 20, 50, 120, 40, 30, 15, 25];
    db.prepare(`SELECT id, owner_id FROM listings WHERE kind='gift' ORDER BY id`).all().forEach((l, i) =>
      svc.saveListing(l.owner_id, { id: l.id, price_per_day: prices[i], deposit: prices[i] * 3, min_days: 1, max_days: 14 }));
  })();
}

function createApp({ db, tg, svc = make(db, tg) }) {
  const bot = makeBot(svc, tg);
  const page = path.join(__dirname, '..', 'web', 'index.html');
  const cache = new Map();
  async function file(fileId) {
    if (cache.has(fileId)) return cache.get(fileId);
    const f = await tg.download(fileId);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    cache.set(fileId, f);
    return f;
  }
  // Web panel (/admin): password login -> short-lived signed token (no Telegram needed).
  const sign = exp => crypto.createHmac('sha256', 'panel:' + cfg.adminPassword + cfg.botToken).update(String(exp)).digest('hex');
  const newToken = () => { const exp = Date.now() + 12 * 3600e3; return `${exp}.${sign(exp)}`; };
  const okToken = t => {
    if (!cfg.adminPassword || !t) return false;
    const [exp, sig] = String(t).split('.');
    if (!(Number(exp) > Date.now()) || !sig) return false;
    const a = Buffer.from(sig), b = Buffer.from(sign(exp));
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  };
  const failed = new Map(); // ip -> failed login count (cleared every 15 min)
  setInterval(() => failed.clear(), 15 * 60e3).unref();
  const panelPage = path.join(__dirname, '..', 'web', 'admin.html');
  const panelData = () => ({
    ...svc.admin(),
    users: db.prepare('SELECT id, username, first_name, balance, created_at FROM users ORDER BY created_at DESC LIMIT 200').all(),
    listings: db.prepare(`SELECT l.id, l.kind, l.title, l.status, l.price_per_day, l.deposit, l.rent_count, l.owner_id, u.username AS owner FROM listings l JOIN users u ON u.id=l.owner_id ORDER BY l.id DESC LIMIT 200`).all(),
    rentals: db.prepare(`SELECT r.id, r.status, r.days, r.price, r.fee, r.deposit, r.renter_id, r.owner_id, r.end_at, r.created_at, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id ORDER BY r.id DESC LIMIT 200`).all(),
  });
  const admin = u => { if (!svc.isAdmin(u.id)) throw new HttpError(403, 'Faqat administrator'); };
  const routes = {
    'GET /api/config': { open: true, h: () => ({ demo: cfg.demo, bot: cfg.botUsername || null, commission: cfg.commissionPct, minTopup: cfg.minTopup, minWithdraw: cfg.minWithdraw, graceHours: cfg.returnGraceMs / 3600e3 }) },
    'GET /api/me': { h: u => svc.me(u) },
    'GET /api/listings': { open: true, h: (u, b, q) => svc.listings(Object.fromEntries(q)) },
    'GET /api/listing': { open: true, h: (u, b, q) => svc.listing(Number(q.get('id'))) || (() => { throw new HttpError(404, 'Topilmadi'); })() },
    'GET /api/filters': { open: true, h: () => svc.filters() },
    'GET /api/top': { open: true, h: () => svc.top() },
    'POST /api/rent': { h: (u, b) => svc.rent(u.id, b.listingId, b.days) },
    'POST /api/rentals/extend': { h: (u, b) => svc.extend(u.id, b.rentalId, b.days) },
    'POST /api/rentals/confirm': { h: (u, b) => svc.confirmManual(u.id, b.rentalId, b.action) },
    'GET /api/rentals': { h: u => svc.myRentals(u.id) },
    'POST /api/gifts/sync': { h: u => svc.syncGifts(u.id) },
    'GET /api/my/listings': { h: u => svc.myListings(u.id) },
    'POST /api/my/listings': { h: (u, b) => svc.saveListing(u.id, b) },
    'POST /api/topup': { h: async (u, b) => {
      if (!cfg.demo) return svc.topupLink(u.id, b.stars);
      const n = Number(b.stars);
      svc.paid(u.id, { currency: 'XTR', total_amount: n, invoice_payload: `topup:${u.id}:${n}`, telegram_payment_charge_id: `demo_${Date.now()}_${Math.random()}` }) || (() => { throw new HttpError(400, `Miqdor: ${cfg.minTopup}..${cfg.maxTopup}`); })();
      return { demoPaid: true };
    } },
    'POST /api/withdraw': { h: (u, b) => svc.withdraw(u.id, b.amount, b.details) },
    'GET /api/history': { h: u => svc.history(u.id) },
    'GET /api/admin': { h: u => (admin(u), svc.admin()) },
    'POST /api/admin/withdrawal': { h: (u, b) => (admin(u), svc.adminWithdrawal(b.id, b.action)) },
    'POST /api/admin/credit': { h: (u, b) => (admin(u), svc.adminCredit(b.userId, b.amount, b.memo)) },
    'POST /api/admin/rental': { h: (u, b) => (admin(u), svc.adminResolve(b.id, b.action)) },
    'POST /panel/login': { panel: 'login', h: (u, b, q, ip) => {
      if (!cfg.adminPassword) throw new HttpError(404, 'Panel o\'chirilgan: ADMIN_PASSWORD qo\'yilmagan');
      if ((failed.get(ip) || 0) >= 8) throw new HttpError(429, 'Urinishlar ko\'p, 15 daqiqadan so\'ng qayta urining');
      const a = crypto.createHash('sha256').update(String(b.password || '')).digest();
      const c = crypto.createHash('sha256').update(cfg.adminPassword).digest();
      if (!crypto.timingSafeEqual(a, c)) { failed.set(ip, (failed.get(ip) || 0) + 1); throw new HttpError(401, 'Parol noto\'g\'ri'); }
      return { token: newToken() };
    } },
    'GET /panel/data': { panel: true, h: () => panelData() },
    'POST /panel/withdrawal': { panel: true, h: (u, b) => svc.adminWithdrawal(b.id, b.action) },
    'POST /panel/credit': { panel: true, h: (u, b) => svc.adminCredit(b.userId, b.amount, b.memo) },
    'POST /panel/rental': { panel: true, h: (u, b) => svc.adminResolve(b.id, b.action) },
    // Demo only: end a rental now to watch the automatic return.
    'POST /api/demo/expire': { h: async (u, b) => {
      if (!cfg.demo) throw new HttpError(404, 'Topilmadi');
      const r = svc.rental(Number(b.rentalId));
      if (!r || (r.renter_id !== u.id && r.owner_id !== u.id)) throw new HttpError(404, 'Topilmadi');
      db.prepare(`UPDATE rentals SET end_at=? WHERE id=? AND status='active'`).run(Date.now() - 1, r.id);
      await svc.tick();
      return svc.rental(r.id);
    } },
    'POST /api/demo/connect': { h: u => {
      if (!cfg.demo) throw new HttpError(404, 'Topilmadi');
      svc.saveConnection(tg.connect(u.id)); tg.acc(u.id).stars = Math.max(tg.acc(u.id).stars, 100);
      return svc.me(u);
    } },
  };

  const hits = new Map();
  setInterval(() => hits.clear(), 60000).unref();
  return http.createServer(async (req, res) => {
    const send = (code, body, type = 'application/json', extra = {}) => {
      res.writeHead(code, { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-store', ...extra });
      res.end(type === 'application/json' ? JSON.stringify(body) : body);
    };
    const url = new URL(req.url, 'http://x'), p = url.pathname;
    try {
      if (req.method === 'GET' && (p === '/' || p === '/index.html')) return send(200, fs.readFileSync(page), 'text/html; charset=utf-8');
      if (req.method === 'GET' && (p === '/admin' || p === '/admin/')) return send(200, fs.readFileSync(panelPage), 'text/html; charset=utf-8');
      if (req.method === 'GET' && (p === '/img' || p === '/sticker')) {
        const l = db.prepare('SELECT * FROM listings WHERE id=?').get(Number(url.searchParams.get('id')));
        if (!l) return send(404, { error: 'Topilmadi' });
        const fid = p === '/img' ? l.thumb_file_id : l.sticker_file_id;
        if (!fid || fid.startsWith('demo:')) return p === '/img' ? send(200, svgFor(l), 'image/svg+xml', { 'cache-control': 'public, max-age=3600' }) : send(404, { error: 'Yo\'q' });
        const f = await file(fid);
        const type = /\.tgs$/.test(f.path) ? 'application/octet-stream' : /\.webm$/.test(f.path) ? 'video/webm' : /\.png$/.test(f.path) ? 'image/png' : /\.jpe?g$/.test(f.path) ? 'image/jpeg' : 'image/webp';
        return send(200, f.data, type, { 'cache-control': 'public, max-age=86400', 'x-file-kind': path.extname(f.path).slice(1) });
      }
      let raw = '';
      for await (const c of req) { raw += c; if (raw.length > 100000) return send(413, { error: 'Juda katta' }); }
      if (req.method === 'POST' && cfg.webhookSecret && p === `/tg/${cfg.webhookSecret}`) {
        if (req.headers['x-telegram-bot-api-secret-token'] !== cfg.webhookSecret) return send(403, {});
        send(200, {});
        return bot.handle(JSON.parse(raw)).catch(e => console.error('update', e));
      }
      const route = routes[`${req.method} ${p}`];
      if (!route) return send(404, { error: 'Topilmadi' });
      const ip = req.headers['x-forwarded-for']?.split(',')[0] || req.socket.remoteAddress;
      const n = (hits.get(ip) || 0) + 1; hits.set(ip, n);
      if (n > 240) return send(429, { error: 'So\'rovlar juda ko\'p' });
      if (route.panel) {
        if (route.panel !== 'login' && !okToken((req.headers.authorization || '').replace(/^Bearer /, ''))) return send(401, { error: 'Qayta kiring' });
        return send(200, (await route.h(null, raw ? JSON.parse(raw) : {}, url.searchParams, ip)) ?? {});
      }
      let user = null;
      if (cfg.demo && req.headers['x-demo-user']) {
        const id = Number(req.headers['x-demo-user']);
        if (Number.isSafeInteger(id) && id > 0) user = svc.upsertUser({ id, first_name: decodeURIComponent(req.headers['x-demo-name'] || 'Mehmon').slice(0, 40) });
      } else {
        const tu = verifyInitData(req.headers['x-init-data'], cfg.botToken, cfg.initDataTtlS);
        if (tu) user = svc.upsertUser(tu);
      }
      if (!route.open && !user) return send(401, { error: 'Ilovani Telegram ichida oching' });
      const body = raw ? JSON.parse(raw) : {};
      send(200, (await route.h(user, body, url.searchParams)) ?? {});
    } catch (e) {
      if (e instanceof HttpError) return send(e.status, { error: e.message });
      if (e instanceof SyntaxError) return send(400, { error: 'Noto\'g\'ri so\'rov' });
      console.error(e); send(500, { error: 'Server xatosi' });
    }
  });
}

if (require.main === module) {
  (async () => {
    const db = open(cfg.dbFile);
    const tg = cfg.demo ? fakeTg() : realTg(cfg.botToken);
    const svc = make(db, tg);
    if (cfg.demo) {
      // The fake Telegram lives in memory, so the demo starts from a clean database each run.
      db.exec('DELETE FROM ledger; DELETE FROM rentals; DELETE FROM listings; DELETE FROM connections; DELETE FROM payments; DELETE FROM withdrawals; DELETE FROM users;');
      await seedDemo(db, svc, tg);
    } else await makeBot(svc, tg).setup();
    createApp({ db, tg, svc }).listen(cfg.port, () => console.log(`IjaragaOl: http://localhost:${cfg.port} (${cfg.demo ? 'DEMO, Telegram yo\'q' : '@' + cfg.botUsername})`));
    setInterval(() => svc.tick(), cfg.tickMs);
  })().catch(e => { console.error(e); process.exit(1); });
}
module.exports = { createApp, seedDemo, svgFor };
