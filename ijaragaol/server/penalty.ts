/** «Penalti 3D»: bepul o'yin, robot yoki odam bilan 1 ga 1. Pul tikilmaydi: faqat kubok (sotilmaydi, almashtirilmaydi).
 *  Natijani server hisoblaydi. Darvoza 6 joy: 0-2 past (chap, o'rta, o'ng: tepuvchi ko'zi bilan), 3-5 tepa. */
import { randomInt, randomBytes } from 'node:crypto';
import { AppError, type Service } from './service.ts';
import { config } from './config.ts';

export type Out = 'goal' | 'save' | 'miss';
/** s: kim tepdi (0/1), z: qayerga, p: kuch 0-100, d: darvozabon qayerga sakradi */
export interface Kick { s: 0 | 1; z: number; p: number; d: number; out: Out }
type Side = { uid: number; name: string; miss: number };
interface Match { id: string; bot: number; p: [Side, Side]; hist: Kick[]; mv: [{ z: number; p: number } | null, { z: number; p: number } | null]; dead: number; end: number; win: -1 | 0 | 1 | 2; why: '' | 'left' | 'time'; cups: [number, number]; seen: number }

/** Kuch: 55 gacha kuchsiz, 55-85 aniq zarba, 85 dan ko'pi darvozadan oshib ketadi */
export const WEAK = 55, OVER = 85, ROUNDS = 5, MAX_ROUNDS = 8, BOT_WIN = [0, 3, 6, 10], BOT_DAY = 60, WIN = 25, LOSE = 10, DRAW = 5;
const TURN = 25, ANIM = 5, FIRST_FRIEND = 90, KEEP = 600, INVITE = 1800, WEEK = 7 * 86400, TK = 5 * 3600, LVL = ['', 'Oson', "O'rta", 'Qiyin'];
export const kick = (z: number, p: number, d: number): Out => p > OVER ? 'miss' : z === d || (p < WEAK && z % 3 === d % 3) ? 'save' : 'goal';
export const score = (h: Kick[]): [number, number] => [h.filter(k => k.s === 0 && k.out === 'goal').length, h.filter(k => k.s === 1 && k.out === 'goal').length];
/** Tugadimi: 5 tadan keyin (yoki qolgan zarbalar bilan yetib bo'lmasa), teng bo'lsa 8 tagacha birma-bir. null = davom etadi, 2 = durang */
export function verdict(h: Kick[]): 0 | 1 | 2 | null {
  const [a, b] = score(h), na = h.filter(k => k.s === 0).length, nb = h.length - na, la = Math.max(0, ROUNDS - na), lb = Math.max(0, ROUNDS - nb);
  if (na <= ROUNDS && (la || lb)) return a > b + lb ? 0 : b > a + la ? 1 : null;
  if (na !== nb) return null;
  return a > b ? 0 : b > a ? 1 : na >= MAX_ROUNDS ? 2 : null;
}
const list = (s: string): number[] => { try { const x = JSON.parse(s); return Array.isArray(x) ? x.filter(n => n >= 0 && n < 6) : []; } catch { return []; } };

export function makePenalty(svc: Service, d: { clock?: () => number; rnd?: (n: number) => number } = {}) {
  svc.run("CREATE TABLE IF NOT EXISTS game_user(user_id INTEGER PRIMARY KEY, cups INTEGER NOT NULL DEFAULT 0, games INTEGER NOT NULL DEFAULT 0, wins INTEGER NOT NULL DEFAULT 0, streak INTEGER NOT NULL DEFAULT 0, shots TEXT NOT NULL DEFAULT '[]', dives TEXT NOT NULL DEFAULT '[]', day INTEGER NOT NULL DEFAULT 0, bot_cups INTEGER NOT NULL DEFAULT 0)");
  svc.run('CREATE TABLE IF NOT EXISTS game_week(week INTEGER NOT NULL, user_id INTEGER NOT NULL, cups INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(week,user_id))');
  const clock = d.clock ?? (() => Math.floor(Date.now() / 1000)), rnd = d.rnd ?? ((n: number) => randomInt(n));
  const on = () => svc.setting('game_on', 1) === 1, today = () => Math.floor((clock() + TK) / 86400), week = () => Math.floor((clock() + TK + 3 * 86400) / WEEK); // hafta dushanbadan, Toshkent vaqti
  const matches = new Map<string, Match>(), at = new Map<number, string>(), queue = new Map<number, number>(), invites = new Map<string, { uid: number; t: number }>(), pairs = new Map<string, number>();
  type Row = { cups: number; games: number; wins: number; streak: number; shots: string; dives: string; day: number; bot_cups: number };
  const row = (uid: number) => { svc.run('INSERT OR IGNORE INTO game_user(user_id) VALUES(?)', uid); return svc.get<Row>('SELECT * FROM game_user WHERE user_id=?', uid)!; };
  const name = (uid: number) => svc.user(uid)?.first_name || 'Mijoz';
  const code = () => randomBytes(6).toString('hex');

  function start(a: number, b: number, bot = 0, first = TURN) {
    const id = code(), m: Match = { id, bot, p: [{ uid: a, name: name(a), miss: 0 }, { uid: b, name: bot ? 'Robo' : name(b), miss: 0 }], hist: [], mv: [null, null], dead: bot ? 0 : clock() + first, end: 0, win: -1, why: '', cups: [0, 0], seen: clock() };
    matches.set(id, m); at.set(a, id); queue.delete(a); if (b) { at.set(b, id); queue.delete(b); }
    return m;
  }
  const side = (m: Match, uid: number): 0 | 1 => m.p[0].uid === uid ? 0 : 1;
  const mine = (uid: number) => { const m = matches.get(at.get(uid) ?? ''); return m ?? null; };

  function give(uid: number, n: number, won: boolean) {
    const r = row(uid);
    svc.run('UPDATE game_user SET cups=MAX(0,cups+?), games=games+1, wins=wins+?, streak=? WHERE user_id=?', n, won ? 1 : 0, won ? r.streak + 1 : 0, uid);
    if (n > 0) svc.run('INSERT INTO game_week(week,user_id,cups) VALUES(?,?,?) ON CONFLICT(week,user_id) DO UPDATE SET cups=cups+excluded.cups', week(), uid, n);
  }
  function finish(m: Match, win: 0 | 1 | 2, why: Match['why'] = '') {
    if (m.end) return; m.end = clock(); m.win = win; m.why = why;
    if (m.bot) {
      const uid = m.p[0].uid, r = row(uid), got = r.day === today() ? r.bot_cups : 0, n = win === 0 ? Math.max(0, Math.min(BOT_WIN[m.bot], BOT_DAY - got)) : 0; // robotdan kuniga 60 tagacha kubok
      if (n) svc.run('UPDATE game_user SET day=?, bot_cups=? WHERE user_id=?', today(), got + n, uid);
      m.cups[0] = n; return give(uid, n, win === 0);
    }
    // Bir juftlik kuniga 3 marta kubok uchun o'ynaydi: do'sti bilan kelishib yig'ib olmasin
    const [a, b] = [m.p[0].uid, m.p[1].uid], k = `${today()}:${Math.min(a, b)}:${Math.max(a, b)}`, n = (pairs.get(k) ?? 0) + 1; pairs.set(k, n);
    for (const i of [0, 1] as const) { const v = n > 3 ? 0 : win === 2 ? DRAW : win === i ? WIN : -Math.min(LOSE, row(m.p[i].uid).cups); m.cups[i] = v; give(m.p[i].uid, v, win === i); }
  }

  /** Robot o'yinchining oldingi zarba va sakrashlariga qarab o'rganadi. Hozirgi tanlovini ko'rmaydi */
  const learn = [0, 0, 40, 70];
  const often = (h: number[]) => { const c = [0, 0, 0, 0, 0, 0]; h.slice(-14).forEach(z => c[z]++); return c; };
  function botDive(m: Match) { const h = list(row(m.p[0].uid).shots); return h.length >= 3 && rnd(100) < learn[m.bot] ? h.slice(-14)[rnd(Math.min(14, h.length))] : rnd(6); }
  function botShot(m: Match) {
    const h = list(row(m.p[0].uid).dives), r = rnd(100), p = m.bot === 1 ? (r < 40 ? 40 : r < 55 ? 95 : 70) : m.bot === 2 ? (r < 18 ? 45 : r < 24 ? 92 : 72) : r < 5 ? 48 : 78;
    if (h.length >= 3 && rnd(100) < learn[m.bot]) { const c = often(h), min = Math.min(...c), z = [0, 1, 2, 3, 4, 5].filter(i => c[i] === min); return { z: z[rnd(z.length)], p }; }
    return { z: rnd(6), p };
  }
  const shooter = (m: Match): 0 | 1 => (m.hist.length % 2) as 0 | 1;
  function resolve(m: Match) {
    const s = shooter(m), k = (1 - s) as 0 | 1, a = m.mv[s]!, b = m.mv[k]!;
    m.hist.push({ s, z: a.z, p: a.p, d: b.z, out: kick(a.z, a.p, b.z) }); m.mv = [null, null]; m.dead = m.bot ? 0 : clock() + TURN + ANIM;
    const v = verdict(m.hist); if (v !== null) finish(m, v);
  }
  /** Vaqti o'tgan yurishlar: yurmagan odam o'rniga tasodifiy yurish, ketma-ket 2 marta yurmasa yutqazadi */
  function due(m: Match) {
    if (m.end || m.bot || clock() < m.dead) return;
    const lazy = ([0, 1] as const).filter(i => !m.mv[i]); lazy.forEach(i => m.p[i].miss++);
    const out = lazy.filter(i => m.p[i].miss >= 2);
    if (out.length) return finish(m, out.length === 2 ? 2 : ((1 - out[0]) as 0 | 1), 'time');
    lazy.forEach(i => { m.mv[i] = { z: rnd(6), p: 45 }; }); resolve(m);
  }
  function tick() {
    const t = clock();
    for (const m of matches.values()) { due(m); if ((m.end && t - m.end > KEEP) || (m.bot && t - m.seen > 3 * KEEP)) { matches.delete(m.id); m.p.forEach(x => { if (at.get(x.uid) === m.id) at.delete(x.uid); }); } }
    for (const [u, x] of queue) if (t - x > 5) queue.delete(u);
    for (const [c, x] of invites) if (t - x.t > INVITE) invites.delete(c);
    const day = today() + ':'; for (const k of pairs.keys()) if (!k.startsWith(day)) pairs.delete(k);
  }

  function view(m: Match, uid: number) {
    const i = side(m, uid), f = (1 - i) as 0 | 1, sc = score(m.hist);
    return { id: m.id, bot: m.bot, me: m.p[i].name, foe: m.p[f].name, lvl: LVL[m.bot], n: m.hist.length, hist: m.hist.map(k => ({ ...k, s: k.s === i ? 0 : 1 })), role: m.end ? 'end' : shooter(m) === i ? 'shoot' : 'dive', sent: !!m.mv[i], left: m.dead ? Math.max(0, m.dead - clock()) : 0, score: [sc[i], sc[f]], end: !!m.end, res: !m.end ? '' : m.win === 2 ? 'draw' : m.win === i ? 'win' : 'lose', why: m.why, cups: m.cups[i] };
  }
  const guard = () => { if (!on()) throw new AppError("O'yin hozir yopiq", 403); };
  const free = (uid: number) => { const m = mine(uid); if (m && !m.end) { if (!m.bot) throw new AppError("Sizda tugamagan o'yin bor", 409); finish(m, 1, 'left'); } };

  function state(uid: number) { const m = mine(uid); if (!m) return null; m.seen = clock(); due(m); return view(m, uid); }
  function bot(uid: number, lvl: number) { guard(); if (![1, 2, 3].includes(lvl)) throw new AppError("Darajani tanlang"); free(uid); return view(start(uid, 0, lvl), uid); }
  /** Raqib qidirish: ilova har soniyada so'raydi. Topilmasa null, ilova robotni taklif qiladi */
  function find(uid: number) {
    guard(); const cur = mine(uid); if (cur && !cur.end && !cur.bot) return state(uid); free(uid);
    const t = clock(), foe = [...queue].find(([u, x]) => u !== uid && t - x <= 5)?.[0];
    if (!foe) { queue.set(uid, t); return null; }
    return view(start(foe, uid), uid);
  }
  const stop = (uid: number) => { queue.delete(uid); return { ok: true }; };
  function invite(uid: number) {
    guard(); free(uid); for (const [c, x] of invites) if (x.uid === uid) invites.delete(c);
    const c = code(); invites.set(c, { uid, t: clock() }); return { code: c, url: `https://t.me/${config.botUsername}?start=pn_${c}` };
  }
  const host = (c: string) => { const x = invites.get(c); return x && clock() - x.t <= INVITE ? x.uid : 0; };
  function accept(uid: number, c: string) {
    guard(); const h = host(c); if (h === uid) throw new AppError("Bu sizning havolangiz. Uni do'stingizga yuboring"); if (!h) throw new AppError('Taklif eskirgan. Yangisini so\'rang', 404);
    const hm = mine(h); if (hm && !hm.end) { if (!hm.bot) throw new AppError("Do'stingiz hozir boshqa o'yinda", 409); finish(hm, 1, 'left'); }
    free(uid); invites.delete(c); const m = start(h, uid, 0, FIRST_FRIEND);
    svc.notify(h, `⚽ ${name(uid)} taklifingizni qabul qildi. Ilovada «Penalti 3D» ni oching: birinchi zarba sizda.`);
    return view(m, uid);
  }
  function move(uid: number, b: { n?: unknown; z?: unknown; p?: unknown }) {
    const m = mine(uid); if (!m) throw new AppError("O'yin topilmadi. Qaytadan boshlang", 404); due(m); if (m.end) return view(m, uid);
    const n = Number(b?.n), z = Number(b?.z), p = Number(b?.p ?? 0), i = side(m, uid), sh = shooter(m) === i;
    if (n !== m.hist.length || m.mv[i]) return view(m, uid); // kechikkan yoki takror so'rov
    if (!Number.isInteger(z) || z < 0 || z > 5 || !(p >= 0 && p <= 100)) throw new AppError("Joyni tanlang");
    m.seen = clock(); m.p[i].miss = 0;
    if (m.bot) m.mv[1] = sh ? { z: botDive(m), p: 0 } : botShot(m);
    m.mv[i] = { z, p: sh ? Math.round(p) : 0 };
    const col = sh ? 'shots' : 'dives', h = [...list(row(uid)[col]), z].slice(-30); svc.run(`UPDATE game_user SET ${col}=? WHERE user_id=?`, JSON.stringify(h), uid);
    if (m.mv[0] && m.mv[1]) resolve(m);
    return view(m, uid);
  }
  function leave(uid: number) { queue.delete(uid); const m = mine(uid); if (m && !m.end) finish(m, (1 - side(m, uid)) as 0 | 1, 'left'); return { ok: true }; }
  function info(uid: number) {
    const r = row(uid), top = svc.all<{ user_id: number; first_name: string; cups: number }>('SELECT g.user_id, u.first_name, g.cups FROM game_week g JOIN users u ON u.id=g.user_id WHERE g.week=? AND g.cups>0 ORDER BY g.cups DESC, g.user_id LIMIT 20', week());
    const my = svc.get<{ cups: number }>('SELECT cups FROM game_week WHERE week=? AND user_id=?', week(), uid)?.cups ?? 0;
    const place = my ? svc.get<{ n: number }>('SELECT COUNT(*) n FROM game_week WHERE week=? AND (cups>? OR (cups=? AND user_id<?))', week(), my, my, uid)!.n + 1 : 0, m = mine(uid);
    return { on: on(), cups: r.cups, games: r.games, wins: r.wins, streak: r.streak, week: my, place, botLeft: Math.max(0, BOT_DAY - (r.day === today() ? r.bot_cups : 0)), live: !!m && !m.end, top: top.map(x => ({ name: x.first_name, cups: x.cups, me: x.user_id === uid })) };
  }
  return { on, info, state, bot, find, stop, invite, accept, host, move, leave, tick };
}
export type Penalty = ReturnType<typeof makePenalty>;
