'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const cfg = require('./config');
const { open } = require('./db');
const { realTg, fakeTg } = require('./tg');
const { verifyInitData } = require('./auth');
const make = require('./service');
const makeBot = require('./bot');
const { HttpError } = make;
const STATIC = { '/manifest.webmanifest': 'application/manifest+json', '/icon.svg': 'image/svg+xml', '/icon-192.png': 'image/png', '/icon-512.png': 'image/png', '/apple-touch-icon.png': 'image/png', '/favicon.png': 'image/png', '/logo.png': 'image/png', '/og.jpg': 'image/jpeg' };

const EMOJI = { 'Ice Bag': '🧊', 'Rocket Cat': '🚀', 'Lucky Duck': '🐥', 'Diamond Ring': '💍', 'Snow Globe': '🔮', 'Neon Heart': '💜', 'Toy Bear': '🧸', 'Party Frog': '🐸' };
const hex = n => '#' + (Number(n) >>> 0).toString(16).padStart(6, '0').slice(-6);
// Picture for listings without a Telegram sticker (demo gifts, usernames, numbers).
function svgFor(l) {
  const c1 = l.color_center != null ? hex(l.color_center) : { username: '#7c4dff', number: '#2f80ff', other: '#ff7a59' }[l.kind] || '#555';
  const c2 = l.color_edge != null ? hex(l.color_edge) : { username: '#2a0f6b', number: '#0b2a6b', other: '#5a1a0b' }[l.kind] || '#222';
  const sym = l.kind === 'gift' ? (EMOJI[l.collection] || '🎁') : l.kind === 'username' ? '@' : l.kind === 'number' ? '☎' : '★';
  const pat = Array.from({ length: 12 }, (_, i) => `<text x="${(i % 4) * 26 + 6}" y="${Math.floor(i / 4) * 34 + 18}" font-size="11" opacity=".16">${l.kind === 'gift' ? sym : '✦'}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><defs><radialGradient id="g" cx="50%" cy="45%" r="70%"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>
<rect width="100" height="100" fill="url(#g)"/>${pat}<text x="50" y="${l.kind === 'gift' ? 54 : 56}" font-size="${l.kind === 'gift' ? 38 : 40}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" fill="#fff">${sym}</text></svg>`;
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
  svc.paid(777, { currency: 'XTR', total_amount: 400, invoice_payload: 'topup:777:400', telegram_payment_charge_id: 'demo_seed' });
  gifts.forEach(([uid, base, model, backdrop, center, edge, cost], i) =>
    tg.addGift(uid, { base, name: `${base.replace(/ /g, '')}-${1000 + i * 137}`, number: 1000 + i * 137, model, backdrop, center, edge, cost }));
  const wasOpen = cfg.openMarket; cfg.openMarket = true;   // the demo owners are not administrators
  return (async () => {
    // Usernames and numbers first, so the newest-first market opens with gifts.
    svc.saveListing(101, { kind: 'username', title: 'crypto', price_per_day: 40000, deposit: 100000, max_days: 30 });
    svc.saveListing(102, { kind: 'username', title: 'tashkent', price_per_day: 30000, deposit: 80000, max_days: 30 });
    svc.saveListing(101, { kind: 'username', title: 'nftgift', price_per_day: 60000, deposit: 150000, max_days: 30, description: 'Qisqa, esda qoladigan username' });
    for (const o of owners) await svc.syncGifts(o.id);
    const prices = [15000, 10000, 25000, 60000, 20000, 15000, 8000, 12000];
    db.prepare(`SELECT id, owner_id FROM listings WHERE kind='gift' ORDER BY id`).all().forEach((l, i) =>
      svc.saveListing(l.owner_id, { id: l.id, price_per_day: prices[i], deposit: prices[i] * 3, max_days: 14 }));
    cfg.openMarket = wasOpen;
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
  const avatars = new Map();
  const admin = u => { if (!svc.isAdmin(u.id)) throw new HttpError(403, 'Faqat administrator'); };
  const routes = {
    'GET /api/config': { open: true, h: () => ({ demo: cfg.demo, bot: cfg.botUsername || null, support: cfg.support || null, refPct: cfg.refPct, openMarket: cfg.openMarket, commission: cfg.commissionPct, starRate: cfg.starRate, minMinutes: cfg.minMinutes, minTopup: cfg.minTopup, minWithdraw: cfg.minWithdraw, graceHours: cfg.returnGraceMs / 3600e3 }) },
    'GET /api/me': { h: u => ({ ...svc.me(u), favorites: svc.favoriteIds(u.id) }) },
    'GET /api/stats': { open: true, h: () => svc.publicStats() },
    'POST /api/auth/start': { open: true, h: () => svc.startLogin() },
    'GET /api/auth/check': { open: true, h: (u, b, q) => svc.checkLogin(q.get('code')) },
    'POST /api/auth/logout': { h: (u, b, q, tok) => (svc.logout(tok), {}) },
    'POST /api/admin/login': { open: true, h: (u, b, q, tok, ip) => svc.adminLogin(b.password, ip) },
    'POST /api/auth/demo': { open: true, h: () => {
      if (!cfg.demo) throw new HttpError(404, 'Topilmadi');
      return { token: svc.createSession(777) };
    } },
    'GET /api/favorites': { h: u => svc.favorites(u.id) },
    'POST /api/favorites': { h: (u, b) => svc.toggleFavorite(u.id, b.listingId) },
    'GET /api/my/stats': { h: u => svc.myStats(u.id) },
    'GET /api/listings': { open: true, h: (u, b, q) => svc.listings(Object.fromEntries(q)) },
    'GET /api/listing': { open: true, h: (u, b, q) => svc.listing(Number(q.get('id'))) || (() => { throw new HttpError(404, 'Topilmadi'); })() },
    'GET /api/filters': { open: true, h: () => svc.filters() },
    'GET /api/top': { open: true, h: (u, b, q) => svc.top(q.get('period') || 'all', u && u.id) },
    'GET /api/ref': { h: u => svc.refInfo(u.id) },
    'POST /api/ref': { h: (u, b) => ({ ok: svc.setRef(u.id, b.ref) }) },
    'GET /api/services': { open: true, h: () => svc.services() },
    'POST /api/services/buy': { h: (u, b) => svc.buyService(u.id, b) },
    'POST /api/rent': { h: (u, b) => svc.rent(u.id, b.listingId, b.minutes) },
    'POST /api/rentals/extend': { h: (u, b) => svc.extend(u.id, b.rentalId, b.minutes) },
    'POST /api/rentals/confirm': { h: (u, b) => svc.confirmManual(u.id, b.rentalId, b.action) },
    'GET /api/rentals': { h: u => svc.myRentals(u.id) },
    'POST /api/gifts/sync': { h: u => svc.syncGifts(u.id) },
    'GET /api/my/listings': { h: u => svc.myListings(u.id) },
    'POST /api/my/listings': { h: (u, b) => svc.saveListing(u.id, b) },
    'POST /api/topup': { h: async (u, b) => {
      if (!cfg.demo) return svc.topupLink(u.id, b.sum);
      const soms = Number(b.sum);
      if (!(soms >= cfg.minTopup && soms <= cfg.maxTopup)) throw new HttpError(400, `Miqdor: ${cfg.minTopup}..${cfg.maxTopup} so'm`);
      const n = Math.ceil(soms / cfg.starRate);
      svc.paid(u.id, { currency: 'XTR', total_amount: n, invoice_payload: `topup:${u.id}:${n}`, telegram_payment_charge_id: `demo_${Date.now()}_${Math.random()}` });
      return { demoPaid: true };
    } },
    'POST /api/withdraw': { h: (u, b) => svc.withdraw(u.id, b.amount, b.details) },
    'GET /api/history': { h: u => svc.history(u.id) },
    'GET /api/admin': { h: u => (admin(u), svc.admin()) },
    'POST /api/admin/withdrawal': { h: (u, b) => (admin(u), svc.adminWithdrawal(b.id, b.action)) },
    'POST /api/admin/credit': { h: (u, b) => (admin(u), svc.adminCredit(b.userId, b.amount, b.memo)) },
    'GET /api/admin/users': { h: (u, b, q) => (admin(u), svc.adminUsers(q.get('q'))) },
    'GET /api/admin/rentals': { h: (u, b, q) => (admin(u), svc.adminRentals(q.get('status'))) },
    'GET /api/admin/listings': { h: (u, b, q) => (admin(u), svc.adminListings(q.get('q'))) },
    'GET /api/admin/orders': { h: u => (admin(u), svc.adminOrders()) },
    'GET /api/admin/ledger': { h: (u, b, q) => (admin(u), svc.adminLedger(q.get('user'))) },
    'POST /api/admin/user': { h: (u, b) => (admin(u), svc.adminBan(u.id, b.id, b.ban)) },
    'POST /api/admin/listing': { h: (u, b) => (admin(u), svc.adminListing(b.id, b.action)) },
    'POST /api/admin/settings': { h: (u, b) => (admin(u), svc.adminSettings(b)) },
    'POST /api/admin/broadcast': { h: (u, b) => (admin(u), svc.adminBroadcast(b.text)) },
    'POST /api/admin/rental': { h: (u, b) => (admin(u), svc.adminResolve(b.id, b.action)) },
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
      if (req.method === 'GET' && (p === '/admin' || p === '/admin/')) return send(200, fs.readFileSync(path.join(__dirname, '..', 'web', 'admin.html')), 'text/html; charset=utf-8');
      if (req.method === 'GET' && p === '/healthz') return send(200, { ok: true });
      if (req.method === 'GET' && STATIC[p]) return send(200, fs.readFileSync(path.join(__dirname, '..', 'web', p.slice(1))), STATIC[p], { 'cache-control': 'public, max-age=86400' });
      if (req.method === 'GET' && (p === '/img' || p === '/sticker')) {
        const l = db.prepare('SELECT * FROM listings WHERE id=?').get(Number(url.searchParams.get('id')));
        if (!l) return send(404, { error: 'Topilmadi' });
        const fid = p === '/img' ? l.thumb_file_id : l.sticker_file_id;
        if (!fid || fid.startsWith('demo:')) return p === '/img' ? send(200, svgFor(l), 'image/svg+xml', { 'cache-control': 'public, max-age=3600' }) : send(404, { error: 'Yo\'q' });
        const f = await file(fid);
        const type = /\.tgs$/.test(f.path) ? 'application/octet-stream' : /\.webm$/.test(f.path) ? 'video/webm' : /\.png$/.test(f.path) ? 'image/png' : /\.jpe?g$/.test(f.path) ? 'image/jpeg' : 'image/webp';
        return send(200, f.data, type, { 'cache-control': 'public, max-age=86400', 'x-file-kind': path.extname(f.path).slice(1) });
      }
      if (req.method === 'GET' && p === '/avatar') {
        const id = Number(url.searchParams.get('id'));
        let a = avatars.get(id);
        if (!a || Date.now() - a.at > 3600e3) {
          a = { at: Date.now(), f: null };
          try {
            const ph = await tg.call('getUserProfilePhotos', { user_id: id, limit: 1 });
            const sizes = ph.photos && ph.photos[0];
            if (sizes) { const sz = sizes.find(x => x.width >= 160) || sizes[sizes.length - 1]; a.f = await file(sz.file_id); }
          } catch {}
          if (avatars.size > 500) avatars.delete(avatars.keys().next().value);
          avatars.set(id, a);
        }
        if (!a.f) return send(404, { error: 'Yo\'q' });
        return send(200, a.f.data, /\.png$/.test(a.f.path) ? 'image/png' : 'image/jpeg', { 'cache-control': 'public, max-age=3600' });
      }
      if (req.method === 'GET' && p === '/gimg') {
        const g = svc.giftFile(String(url.searchParams.get('id')));
        if (!g) return send(404, { error: 'Topilmadi' });
        const fid = g.thumb || g.sticker;
        if (!fid || fid.startsWith('demo:')) return send(200, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><text x="50" y="66" font-size="56" text-anchor="middle">${g.emoji || '🎁'}</text></svg>`, 'image/svg+xml', { 'cache-control': 'public, max-age=3600' });
        const f = await file(fid);
        const type = /\.tgs$/.test(f.path) ? 'application/octet-stream' : /\.webm$/.test(f.path) ? 'video/webm' : /\.png$/.test(f.path) ? 'image/png' : 'image/webp';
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
      const token = (req.headers.authorization || '').replace(/^Bearer /, '');
      let user = token ? svc.userByToken(token) : null;
      if (!user && req.headers['x-init-data']) {
        const tu = verifyInitData(req.headers['x-init-data'], cfg.botToken, cfg.initDataTtlS);
        if (tu) user = svc.upsertUser(tu);
      }
      if (user && user.banned) return send(403, { error: 'Hisobingiz bloklangan' });
      if (!route.open && !user) return send(401, { error: 'Ilovani Telegram ichida oching' });
      const body = raw ? JSON.parse(raw) : {};
      send(200, (await route.h(user, body, url.searchParams, token, ip)) ?? {});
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
      db.exec('DELETE FROM favorites; DELETE FROM orders; DELETE FROM sessions; DELETE FROM login_codes; DELETE FROM ledger; DELETE FROM rentals; DELETE FROM listings; DELETE FROM connections; DELETE FROM payments; DELETE FROM withdrawals; DELETE FROM users;');
      await seedDemo(db, svc, tg);
    } else await makeBot(svc, tg).setup();
    createApp({ db, tg, svc }).listen(cfg.port, () => console.log(`Gift Arenda: http://localhost:${cfg.port} (${cfg.demo ? 'DEMO, Telegram yo\'q' : '@' + cfg.botUsername})`));
    setInterval(() => svc.tick(), cfg.tickMs);
  })().catch(e => { console.error(e); process.exit(1); });
}
module.exports = { createApp, seedDemo, svgFor };
