import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { timingSafeEqual } from 'node:crypto';
import { config } from './config.ts';
import { validateInitData, signToken, verifyToken, type TgUser } from './auth.ts';
import { AppError, type Service } from './service.ts';
import { providers } from './payments.ts';

declare module 'fastify' { interface FastifyRequest { uid: number } }

export function buildApi(svc: Service, webDir: string) {
  const app = Fastify({ logger: false, bodyLimit: 64 * 1024, trustProxy: true });

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof AppError) return reply.code(err.status).send({ error: err.message });
    if (err.validation || err.statusCode === 400 || err.statusCode === 413) return reply.code(400).send({ error: 'So\'rov noto\'g\'ri' });
    console.error(err);
    reply.code(500).send({ error: 'Server xatosi' });
  });

  // tiny per-IP rate limit for login attempts
  const attempts = new Map<string, { n: number; t: number }>();
  const limited = (ip: string) => {
    const a = attempts.get(ip), t = Date.now();
    if (!a || t - a.t > 15 * 60_000) { attempts.set(ip, { n: 1, t }); return false; }
    return ++a.n > 8;
  };

  // ---------- Mini App auth ----------
  const userAuth = async (req: FastifyRequest, reply: FastifyReply) => {
    let tg: TgUser | null = null;
    const init = req.headers['x-init-data'];
    if (typeof init === 'string' && init) tg = validateInitData(init, config.botToken);
    else if (config.devMode) tg = { id: Number(req.headers['x-dev-user'] || 1000), first_name: 'Demo', username: 'demo' };
    if (!tg) return reply.code(401).send({ error: 'Telegram orqali oching' });
    const u = svc.upsertUser(tg);
    if (u.banned) return reply.code(403).send({ error: 'Hisobingiz bloklangan' });
    req.uid = u.id;
  };

  const int = (v: unknown, d = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : d; };
  const withMeta = <T extends { meta: string }>(l: T) => ({ ...l, meta: safeJson(l.meta) });
  const safeJson = (s: string) => { try { return JSON.parse(s); } catch { return {}; } };

  app.register(async api => {
    api.addHook('preHandler', userAuth);

    api.get('/me', async req => {
      const u = svc.user(req.uid)!;
      const mine = svc.rentalsOf(req.uid, 'renter');
      return { user: u, fees: svc.fees(), activeRentals: mine.filter(r => ['pending', 'active', 'ended'].includes(r.status)).length, isAdmin: config.adminIds.includes(req.uid) };
    });

    api.get('/listings', async req => {
      const q = req.query as Record<string, string>;
      return svc.listListings({ kind: q.kind, search: q.search?.slice(0, 50), sort: q.sort, minPrice: int(q.minPrice), maxPrice: int(q.maxPrice), limit: int(q.limit, 40), offset: int(q.offset) }).map(withMeta);
    });

    api.get('/quote', async req => {
      const q = req.query as Record<string, string>;
      return svc.quote(req.uid, int(q.listing), int(q.days));
    });

    api.post('/rent', async req => {
      const b = req.body as { listing?: number; days?: number };
      return svc.rent(req.uid, int(b?.listing), int(b?.days));
    });

    api.get('/rentals', async req => ({ asRenter: svc.rentalsOf(req.uid, 'renter'), asOwner: svc.rentalsOf(req.uid, 'owner') }));
    api.post('/rentals/:id/delivered', async req => svc.confirmDelivered(int((req.params as any).id), req.uid));
    api.post('/rentals/:id/returned', async req => svc.confirmReturned(int((req.params as any).id), req.uid));
    api.post('/rentals/:id/cancel', async req => svc.cancelRental(int((req.params as any).id), req.uid));

    api.get('/my/listings', async req => svc.all('SELECT * FROM listings WHERE owner_id=? ORDER BY id DESC', req.uid));
    api.post('/my/listings', async req => svc.saveListing(req.uid, req.body as any));
    api.patch('/my/listings/:id', async req => svc.saveListing(req.uid, req.body as any, int((req.params as any).id)));

    api.get('/top', async req => svc.top((req.query as any).period === 'month' ? 'month' : 'week', req.uid));
    api.get('/referral', async req => svc.referralInfo(req.uid));
    api.get('/ledger', async req => svc.ledger(req.uid));

    api.post('/topup', async req => {
      const b = req.body as { amount?: number };
      const t = svc.requestTopup(req.uid, int(b?.amount));
      const p = providers[t.provider];
      const payUrl = p ? (await p.createInvoice(t.id, t.amount, req.uid)).payUrl : null;
      return { ...t, payUrl };
    });
  }, { prefix: '/api' });

  // ---------- Admin ----------
  const eq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

  app.post('/api/admin/login', async (req, reply) => {
    if (limited(req.ip)) return reply.code(429).send({ error: 'Ko\'p urinish. Keyinroq urinib ko\'ring' });
    const pw = String((req.body as any)?.password ?? '');
    if (!config.adminPassword || !eq(pw, config.adminPassword)) return reply.code(401).send({ error: 'Parol noto\'g\'ri' });
    return { token: signToken({ admin: true }, config.sessionSecret) };
  });

  app.register(async adm => {
    adm.addHook('preHandler', async (req, reply) => {
      const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
      if (!verifyToken(tok, config.sessionSecret)?.admin) return reply.code(401).send({ error: 'Kirish kerak' });
    });
    const q = (req: FastifyRequest) => req.query as Record<string, string>;

    adm.get('/stats', async () => svc.stats());
    adm.get('/users', async req => {
      const s = `%${q(req).search || ''}%`;
      return svc.all('SELECT * FROM users WHERE first_name LIKE ? OR username LIKE ? OR CAST(id AS TEXT) LIKE ? ORDER BY created_at DESC LIMIT 200', s, s, s);
    });
    adm.post('/users/:id/balance', async req => {
      const b = req.body as { amount?: number; note?: string };
      return svc.adjustBalance(int((req.params as any).id), int(b?.amount), String(b?.note ?? '').slice(0, 100));
    });
    adm.post('/users/:id/ban', async req => {
      const id = int((req.params as any).id);
      svc.run('UPDATE users SET banned=? WHERE id=?', (req.body as any)?.banned ? 1 : 0, id);
      return svc.user(id);
    });

    adm.get('/listings', async () => svc.all('SELECT l.*, u.first_name AS owner_name FROM listings l JOIN users u ON u.id=l.owner_id ORDER BY l.id DESC LIMIT 300'));
    adm.post('/listings', async req => {
      const b = req.body as any;
      const owner = int(b?.owner_id) || config.adminIds[0];
      if (!owner || !svc.user(owner)) throw new AppError('Egasi (Telegram id) topilmadi: u botga kamida bir marta kirgan bo\'lishi kerak');
      return svc.saveListing(owner, b);
    });
    adm.post('/listings/:id/hide', async req => {
      const id = int((req.params as any).id), hide = (req.body as any)?.hidden !== false;
      const l = svc.get<any>('SELECT status FROM listings WHERE id=?', id);
      if (!l) throw new AppError('Topilmadi', 404);
      if (l.status === 'rented') throw new AppError('Ijarada turgan e\'lonni yashirib bo\'lmaydi');
      svc.run('UPDATE listings SET status=? WHERE id=?', hide ? 'hidden' : 'active', id);
      return { ok: true };
    });

    adm.get('/rentals', async req => {
      const st = q(req).status;
      return svc.all(`SELECT r.*, l.title, a.first_name AS renter_name, o.first_name AS owner_name FROM rentals r
        JOIN listings l ON l.id=r.listing_id JOIN users a ON a.id=r.renter_id JOIN users o ON o.id=r.owner_id
        ${st ? 'WHERE r.status=?' : ''} ORDER BY r.id DESC LIMIT 300`, ...(st ? [st] : []));
    });
    adm.post('/rentals/:id/delivered', async req => svc.confirmDelivered(int((req.params as any).id), 'admin'));
    adm.post('/rentals/:id/returned', async req => svc.confirmReturned(int((req.params as any).id), 'admin'));
    adm.post('/rentals/:id/cancel', async req => svc.cancelRental(int((req.params as any).id), 'admin', '(admin)'));

    adm.get('/topups', async req => {
      const st = q(req).status;
      return svc.all(`SELECT t.*, u.first_name, u.username FROM topups t JOIN users u ON u.id=t.user_id ${st ? 'WHERE t.status=?' : ''} ORDER BY t.id DESC LIMIT 300`, ...(st ? [st] : []));
    });
    adm.post('/topups/:id/approve', async req => svc.decideTopup(int((req.params as any).id), true));
    adm.post('/topups/:id/reject', async req => svc.decideTopup(int((req.params as any).id), false));

    adm.get('/settings', async () => svc.fees());
    adm.post('/settings', async req => {
      const b = req.body as Record<string, number>;
      const map: Record<string, string> = { serviceFee: 'service_fee', commissionPct: 'owner_commission_pct', referralBonus: 'referral_bonus' };
      for (const [k, key] of Object.entries(map)) {
        if (b[k] === undefined) continue;
        const v = Math.round(Number(b[k]));
        if (!(v >= 0) || (k === 'commissionPct' && v > 100)) throw new AppError(`${k} noto'g'ri`);
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(v));
      }
      return svc.fees();
    });
  }, { prefix: '/api/admin' });

  // ---------- static Mini App + admin (SPA) ----------
  if (existsSync(webDir)) {
    app.register(fastifyStatic, { root: webDir, wildcard: false, index: false });
    const index = (_r: FastifyRequest, reply: FastifyReply) => reply.header('cache-control', 'no-store').sendFile('index.html');
    app.get('/', index);
    app.get('/admin', index);
    app.get('/admin/', index);
    app.setNotFoundHandler((req, reply) => req.url.startsWith('/api/') ? reply.code(404).send({ error: 'Topilmadi' }) : reply.code(404).send('Not found'));
  }
  return app;
}
