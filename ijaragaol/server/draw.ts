/** Kanaldagi konkurs («1 oylik Premium» va h.k.): post → «Qatnashish» → ilova → tasodifiy g'oliblar. G'oliblar ega tasdiqlagandan keyin e'lon qilinadi, ega istagancha qayta tanlay oladi */
import { randomInt } from 'node:crypto';
import { AppError, type Service } from './service.ts';
import { channelsOf } from './members.ts';
import { config } from './config.ts';

export interface Draw { id: number; prize: string; winners: number; channel: string; image: string; start_at: number; end_at: number; bal_n: number; bal_min: number; bal_max: number; prem_bal: number; msg: number; shown: number; status: 'open' | 'picked' | 'done' | 'cancelled'; done_at: number }
export interface DrawIo {
  post: (chat: string, html: string, o: { image?: string; btn?: { text: string; url: string }; reply?: number }) => Promise<number>;
  count: (chat: string, msg: number, btn: { text: string; url: string }) => Promise<void>;
  /** Bot yoza oladimi: o'chirilgan akkaunt yoki botni bloklagan = false; tarmoq xatosi = throw */
  alive: (uid: number) => Promise<boolean>;
  /** Kanal a'zosimi; tekshirib bo'lmasa throw */
  member: (uid: number, chat: string) => Promise<boolean>;
}
const DAY = 86400, TK = 5 * 3600, CAP = 10, MON = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const esc = (s: string) => s.replace(/[<>&"]/g, c => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]!));

export function makeDraw(svc: Service, io: DrawIo, d: { clock?: () => number; rnd?: (n: number) => number; picked?: (dr: Draw, w: Win[]) => void } = {}) {
  svc.run("CREATE TABLE IF NOT EXISTS draws(id INTEGER PRIMARY KEY AUTOINCREMENT, prize TEXT NOT NULL, winners INTEGER NOT NULL, channel TEXT NOT NULL, image TEXT NOT NULL DEFAULT '', start_at INTEGER NOT NULL, end_at INTEGER NOT NULL, msg INTEGER NOT NULL DEFAULT 0, shown INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'open', done_at INTEGER NOT NULL DEFAULT 0)");
  // at=0: havolani bosgan, hali qatnashmagan
  svc.run('CREATE TABLE IF NOT EXISTS draw_in(draw_id INTEGER NOT NULL, user_id INTEGER NOT NULL, ref INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(draw_id,user_id))');
  // st: 1 g'olib, 2 almashtirilgan, 3 tanlanganda o'chirilgan / kanaldan chiqqan ekan
  svc.run('CREATE TABLE IF NOT EXISTS draw_win(draw_id INTEGER NOT NULL, user_id INTEGER NOT NULL, st INTEGER NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(draw_id,user_id))');
  // Balans sovg'asi: birinchi winners ta o'ringa prize, keyingi bal_n ta o'ringa tasodifiy balans. draw_win.bal: summa, got: mijoz qutini ochib olgan
  for (const [t, c] of [['draws', 'bal_n'], ['draws', 'bal_min'], ['draws', 'bal_max'], ['draw_win', 'place'], ['draw_win', 'bal'], ['draw_win', 'got']]) if (!svc.all<{ name: string }>(`PRAGMA table_info(${t})`).some(x => x.name === c)) svc.run(`ALTER TABLE ${t} ADD COLUMN ${c} INTEGER NOT NULL DEFAULT 0`);
  if (!svc.all<{ name: string }>('PRAGMA table_info(draws)').some(x => x.name === 'prem_bal')) svc.run('ALTER TABLE draws ADD COLUMN prem_bal INTEGER NOT NULL DEFAULT 35000'); // asosiy sovg'a o'rniga balans; ega aytgan 35 000 ketayotgan konkursga ham tegishli
  const clock = d.clock ?? (() => Math.floor(Date.now() / 1000)), rnd = d.rnd ?? ((n: number) => randomInt(n));
  const get = (id: number) => svc.get<Draw>('SELECT * FROM draws WHERE id=?', id), must = (id: number) => { const x = get(id); if (!x) throw new AppError('Topilmadi', 404); return x; };
  const open = () => svc.get<Draw>("SELECT * FROM draws WHERE status='open' AND msg>0 AND end_at>? ORDER BY id DESC LIMIT 1", clock());
  const count = (id: number) => svc.get<{ n: number }>('SELECT COUNT(*) n FROM draw_in WHERE draw_id=? AND at>0', id)!.n;
  const friends = (id: number, uid: number) => svc.get<{ n: number }>('SELECT COUNT(*) n FROM draw_in WHERE draw_id=? AND ref=? AND at>0', id, uid)!.n;
  const link = (id: number, uid = 0) => `https://t.me/${config.botUsername}?start=gv_${id}${uid ? '_' + uid : ''}`;
  const when = (t: number) => { const x = new Date((t + TK) * 1000); return `${x.getUTCDate()}-${MON[x.getUTCMonth()]}, ${String(x.getUTCHours()).padStart(2, '0')}:${String(x.getUTCMinutes()).padStart(2, '0')}`; };
  type W = Win;
  const wins = (id: number): W[] => svc.all<any>('SELECT w.user_id, w.place, w.bal, w.got, u.first_name, u.username FROM draw_win w JOIN users u ON u.id=w.user_id WHERE w.draw_id=? AND w.st=1 ORDER BY w.place, w.at, w.user_id', id).map(x => ({ ...x, tickets: 1 + Math.min(CAP, friends(id, x.user_id)) }));
  const nameOf = (w: W) => w.username ? '@' + w.username : `<a href="tg://user?id=${w.user_id}">${esc(w.first_name.slice(0, 40))}</a>`;
  const gift = (x: Draw, w: W) => w.bal > 0 ? 'tasodifiy balans' : esc(x.prize), range = (a: number, b: number) => a === b ? `${a}-o'rin` : `${a}–${b}-o'rin`;
  const btn = (x: Draw, n: number) => ({ text: `🎁 Qatnashish${n ? ` (${n})` : ''}`, url: link(x.id) });

  async function create(b: any) {
    if (svc.get("SELECT 1 FROM draws WHERE status IN ('open','picked')")) throw new AppError("Avvalgi konkurs hali tugamagan", 409);
    const prize = String(b?.prize ?? '').replace(/\s+/g, ' ').trim(), n = Math.floor(Number(b?.winners)), days = Math.floor(Number(b?.days)), image = String(b?.image ?? ''), bn = Math.floor(Number(b?.balN) || 0), lo = Math.floor(Number(b?.balMin) || 0), hi = Math.floor(Number(b?.balMax) || 0), pb = b?.premBal === undefined || b.premBal === '' ? 0 : Math.floor(Number(b.premBal)); if (!(pb >= 0 && pb <= 1_000_000)) throw new AppError("Sovg'a o'rniga balans 0 dan 1 000 000 so'mgacha"); let ch = String(b?.channel ?? '').trim().replace(/^https:\/\/t\.me\//i, '@') || channelsOf(svc)[0] || ''; if (ch && !ch.startsWith('@')) ch = '@' + ch;
    if (prize.length < 3 || prize.length > 60) throw new AppError("Sovg'a nomini yozing (3–60 belgi)");
    if (!(n >= 1 && n <= 100)) throw new AppError("G'oliblar 1 tadan 100 tagacha"); if (bn < 0 || bn > 100) throw new AppError('Balans yutadiganlar 0 tadan 100 tagacha'); if (bn && !(lo >= 100 && hi >= lo && hi <= 100_000)) throw new AppError("Balans summasi 100 dan 100 000 so'mgacha, eng kami eng ko'pidan katta bo'lmasin"); const at = /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(String(b?.end ?? '')) ? Date.parse(b.end + ':00Z') / 1000 - TK : 0; // aniq vaqt, Toshkent
    if (at ? at < clock() + 600 || at > clock() + 31 * DAY : !(days >= 1 && days <= 30)) throw new AppError("Tugash vaqti kamida 10 daqiqadan keyin va 31 kun ichida bo'lsin");
    if (!/^@[A-Za-z0-9_]{4,32}$/.test(ch)) throw new AppError("Kanalni yozing: @kanalim"); if (image && !/^\/uploads\/[A-Za-z0-9._-]+$/.test(image)) throw new AppError("Rasm noto'g'ri");
    const t = clock(), end = at || Math.floor((t + TK) / DAY) * DAY + days * DAY + 20 * 3600 - TK; // oxirgi kuni soat 20:00, Toshkent
    const id = Number(svc.run('INSERT INTO draws(prize,winners,channel,image,start_at,end_at,bal_n,bal_min,bal_max,prem_bal) VALUES(?,?,?,?,?,?,?,?,?,?)', prize, n, ch, image, t, end, bn, lo, hi, pb).lastInsertRowid), x = get(id)!;
    try {
      const msg = await io.post(ch, `🎁 <b>KONKURS: ${esc(prize)}</b>\n\n🏆 G'oliblar: <b>${n + bn} ta</b>\n${bn ? `⭐ ${range(1, n)}: <b>${esc(prize)}</b>\n💰 ${range(n + 1, n + bn)}: <b>tasodifiy balans</b>\n` : ''}⏰ Tugaydi: <b>${when(end)}</b> (Toshkent)\n\n<b>Qanday qatnashasiz?</b>\n1. ${ch} kanaliga obuna bo'ling\n2. «Qatnashish» tugmasini bosing\n3. Do'stlaringizni chaqiring: har bir yangi do'st uchun yana 1 ta imkoniyat (${CAP} tagacha)\n\nG'oliblarni bot tasodifiy tanlaydi va shu kanalda e'lon qilinadi. Konkursni IjaragaOl o'tkazadi.`, { image, btn: btn(x, 0) });
      svc.run('UPDATE draws SET msg=? WHERE id=?', msg, id);
    } catch (e) { svc.run('DELETE FROM draws WHERE id=?', id); throw new AppError(`Kanalga post chiqmadi. Botni ${ch} kanaliga admin qiling. (${String((e as any)?.description || (e as Error).message).slice(0, 100)})`); }
    return { ok: true, id };
  }
  /** /start gv_…: do'st faqat botda YANGI odam bo'lsa va chaqirgan odam o'zi qatnashayotgan bo'lsa yoziladi */
  function visit(id: number, uid: number, ref: number) {
    const x = open(); if (!x || x.id !== id) return null;
    const u = svc.user(uid), ok = ref > 0 && ref !== uid && !!u && u.created_at >= x.start_at && !!svc.get('SELECT 1 FROM draw_in WHERE draw_id=? AND user_id=? AND at>0', id, ref);
    svc.run('INSERT OR IGNORE INTO draw_in(draw_id,user_id,ref) VALUES(?,?,?)', id, uid, ok ? ref : 0);
    return x;
  }
  function info(uid: number) {
    const mine = svc.get<Draw>("SELECT d.* FROM draws d JOIN draw_win w ON w.draw_id=d.id WHERE w.user_id=? AND w.st=1 AND (w.bal>0 OR d.prem_bal>0) AND w.got=0 AND d.status='done' ORDER BY d.id LIMIT 1", uid); // ochilmagan sovg'a birinchi chiqadi
    const x = mine ?? open() ?? svc.get<Draw>("SELECT * FROM draws WHERE msg>0 AND (status='picked' OR (status='open' AND end_at<=?) OR (status='done' AND done_at>?)) ORDER BY id DESC LIMIT 1", clock(), clock() - 3 * DAY);
    if (!x) return null; const joined = !!svc.get('SELECT 1 FROM draw_in WHERE draw_id=? AND user_id=? AND at>0', x.id, uid), f = friends(x.id, uid);
    return { id: x.id, prize: x.prize, winners: x.winners, balN: x.bal_n, premBal: x.prem_bal, end_at: x.end_at, channel: x.channel, live: x.status === 'open' && x.end_at > clock(), count: count(x.id), joined, friends: f, tickets: joined ? 1 + Math.min(CAP, f) : 0, cap: CAP, link: link(x.id, uid),
      list: x.status === 'done' ? wins(x.id).map(w => ({ name: w.username ? '@' + w.username : w.first_name, me: w.user_id === uid, place: w.place, bal: w.bal > 0, ...(w.user_id === uid ? { got: w.got, ...(w.got === 1 ? { sum: w.bal || x.prem_bal } : {}) } : {}) })) : [] };
  }
  /** Mijoz sovg'asini oladi, bir marta. Balans yutgan: summa balansiga. Asosiy sovg'ani yutgan: uning o'zi (admin beradi) yoki o'rniga prem_bal so'm balansga */
  function claim(uid: number, id: number, take = 'bal') {
    const w = svc.get<{ bal: number; prem_bal: number; prize: string; place: number }>("SELECT w.bal, w.place, d.prem_bal, d.prize FROM draw_win w JOIN draws d ON d.id=w.draw_id WHERE w.draw_id=? AND w.user_id=? AND w.st=1 AND w.got=0 AND d.status='done'", id, uid), sum = w ? w.bal || w.prem_bal : 0;
    if (!w || (take !== 'prize' && sum <= 0) || (take === 'prize' && w.bal > 0)) throw new AppError("Sovg'a topilmadi yoki olib bo'lingan", 409);
    const u = svc.user(uid)!, who = `${u.first_name}${u.username ? ' @' + u.username : ''} (ID ${uid})`;
    svc.run('UPDATE draw_win SET got=? WHERE draw_id=? AND user_id=?', take === 'prize' ? 2 : 1, id, uid); // 2 = asosiy sovg'ani tanladi: endi pul ololmaydi
    if (take !== 'prize') svc.drawPrize(uid, sum, id);
    if (!w.bal) for (const a of config.adminIds) svc.notify(a, take === 'prize' ? `🎁 Konkurs, ${w.place}-o'rin: ${who} sovg'aning o'zini tanladi: ${w.prize}. Uni siz berasiz.` : `🎁 Konkurs, ${w.place}-o'rin: ${who} ${w.prize} o'rniga ${sum} so'm balans oldi. Boshqa hech narsa bermang.`);
    return { sum: take === 'prize' ? 0 : sum };
  }
  async function join(uid: number, id: number) {
    const x = open(); if (!x || x.id !== id) throw new AppError('Konkurs tugagan', 409);
    if (!(await io.member(uid, x.channel))) throw new AppError("Avval kanalga obuna bo'ling", 403);
    svc.run('INSERT INTO draw_in(draw_id,user_id,at) VALUES(?,?,?) ON CONFLICT(draw_id,user_id) DO UPDATE SET at=excluded.at WHERE at=0', id, uid, clock());
    return info(uid);
  }
  const busy = new Set<number>();
  const locked = async <T>(id: number, f: () => Promise<T>): Promise<T> => { if (busy.has(id)) throw new AppError('Bir oz kuting', 409); busy.add(id); try { return await f(); } finally { busy.delete(id); } };
  /** n ta yangi g'olib. Har biri tekshiriladi: o'chirilgan, botni bloklagan, kanaldan chiqqanlar tashlab ketiladi */
  async function fill(x: Draw, slots: { place: number; bal: boolean }[]): Promise<W[]> {
    const out: number[] = [];
    while (out.length < slots.length) {
      const pool = svc.all<{ user_id: number }>('SELECT i.user_id FROM draw_in i JOIN users u ON u.id=i.user_id WHERE i.draw_id=? AND i.at>0 AND u.banned=0 AND i.user_id NOT IN (SELECT user_id FROM draw_win WHERE draw_id=?)', x.id, x.id).filter(p => !config.adminIds.includes(p.user_id));
      if (!pool.length) break;
      const f = new Map(svc.all<{ ref: number; n: number }>('SELECT ref, COUNT(*) n FROM draw_in WHERE draw_id=? AND at>0 AND ref>0 GROUP BY ref', x.id).map(r => [r.ref, r.n])), wt = pool.map(p => 1 + Math.min(CAP, f.get(p.user_id) ?? 0));
      let r = rnd(wt.reduce((a, b) => a + b, 0)), i = 0; while (r >= wt[i]) r -= wt[i++];
      const uid = pool[i].user_id, ok = (await io.alive(uid)) && (await io.member(uid, x.channel));
      const sl = slots[out.length], bal = ok && sl.bal ? x.bal_min + Math.min(x.bal_max - x.bal_min, 100 * rnd(Math.floor((x.bal_max - x.bal_min) / 100) + 1)) : 0;
      svc.run('INSERT INTO draw_win(draw_id,user_id,st,at,place,bal) VALUES(?,?,?,?,?,?)', x.id, uid, ok ? 1 : 3, clock(), sl.place, bal); if (ok) out.push(uid);
    }
    return wins(x.id).filter(w => out.includes(w.user_id));
  }
  const tellWin = (x: Draw, w: W[]) => { for (const k of w) svc.notify(k.user_id, k.bal > 0 ? `🎁 Tabriklaymiz! Konkursda ${k.place}-o'rin: sizga tasodifiy balans tushdi.\nQancha ekanini bilish uchun ilovani ochib, sovg'a qutisini oching.` : `🎉 Tabriklaymiz! Siz konkursda yutdingiz: ${x.prize}.\n${x.prem_bal > 0 ? `3 kun ichida ilovani ochib tanlang: sovg'aning o'zi yoki o'rniga ${x.prem_bal} so'm balans.` : "Sovg'ani olish uchun 3 kun ichida ilovadagi Chat bo'limiga yozing."}\n⚠️ Telegram kodi va parolingizni hech kimga bermang.`); };
  const act = (id: number, a: string, uid = 0) => locked(id, async () => {
    const x = must(id);
    if (a === 'finish') { if (x.status !== 'open') throw new AppError('Konkurs tugagan', 409); svc.run('UPDATE draws SET end_at=MIN(end_at,?) WHERE id=?', clock(), id); await end(get(id)!); }
    else if (a === 'cancel') { if (x.status !== 'open' && x.status !== 'picked') throw new AppError('Konkurs tugagan', 409); svc.run("UPDATE draws SET status='cancelled', done_at=? WHERE id=?", clock(), id); await io.post(x.channel, `Konkurs bekor qilindi: ${esc(x.prize)}. Uzr so'raymiz.`, { reply: x.msg }).catch(() => {}); }
    else if (a === 'approve') {
      const w = wins(id); if (x.status !== 'picked') throw new AppError("Hozir e'lon qilib bo'lmaydi", 409); if (!w.length) throw new AppError("G'olib yo'q", 409);
      svc.run("UPDATE draws SET status='done', done_at=? WHERE id=?", clock(), id);
      try { await io.post(x.channel, `🏆 <b>Konkurs yakunlandi: ${esc(x.prize)}</b>\n\n👥 Qatnashdi: ${count(id)} kishi\n\n<b>G'oliblar:</b>\n${w.map(k => `${k.place}. ${nameOf(k)}${x.bal_n ? `: ${gift(x, k)}` : ''}`).join('\n')}\n\nTabriklaymiz! ${esc(x.prize)} yutganlar 3 kun ichida ${x.prem_bal > 0 ? "ilovani ochib, sovg'asini tanlasin" : "botdagi Chat bo'limiga yozsin"}, bo'lmasa o'rniga boshqa odam tanlanadi.${w.some(k => k.bal > 0) ? " Balans yutganlar ilovani ochib, sovg'a qutisini ochsin." : ''}`, { reply: x.msg }); }
      catch (e) { svc.run("UPDATE draws SET status='picked', done_at=0 WHERE id=?", id); throw new AppError(`Kanalga chiqmadi: ${String((e as any)?.description || (e as Error).message).slice(0, 100)}`); }
      tellWin(x, w);
    } else if (a === 'redraw' || a === 'more' || a === 'morebal') {
      if (x.status !== 'picked' && x.status !== 'done') throw new AppError('Avval konkurs tugasin', 409); let old: W | undefined;
      if (a === 'redraw') { old = wins(id).find(w => w.user_id === uid); if (!old) throw new AppError("Bu odam g'oliblar ichida yo'q", 404); if (old.got === 1) throw new AppError("Bu odam sovg'ani olib bo'lgan", 409); }
      if (a === 'morebal' && !x.bal_n) throw new AppError("Bu konkursda balans sovg'asi yo'q", 409);
      const n = await fill(x, [old ? { place: old.place, bal: old.bal > 0 } : { place: Math.max(0, ...wins(id).map(w => w.place)) + 1, bal: a === 'morebal' }]); if (!n.length) throw new AppError('Boshqa qatnashchi qolmadi', 409);
      if (old) svc.run('UPDATE draw_win SET st=2 WHERE draw_id=? AND user_id=?', id, uid);
      if (x.status === 'done') { await io.post(x.channel, old ? `🔄 G'olib almashdi: ${nameOf(old)} o'rniga ${nameOf(n[0])}. Tabriklaymiz!` : `🎉 Yana bitta g'olib: ${nameOf(n[0])}${x.bal_n ? `, ${gift(x, n[0])}` : ''}. Tabriklaymiz!`, { reply: x.msg }).catch(e => console.error('konkurs', e)); tellWin(x, n); }
    } else throw new AppError("So'rov noto'g'ri");
    return { ok: true };
  });
  async function end(x: Draw) {
    const has = new Set(wins(x.id).map(w => w.place));
    await fill(x, Array.from({ length: x.winners + x.bal_n }, (_, i) => ({ place: i + 1, bal: i >= x.winners })).filter(k => !has.has(k.place))); svc.run("UPDATE draws SET status='picked' WHERE id=? AND status='open'", x.id); d.picked?.(get(x.id)!, wins(x.id));
    await io.count(x.channel, x.msg, btn(x, count(x.id))).catch(() => {});
  }
  async function tick() {
    for (const x of svc.all<Draw>("SELECT * FROM draws WHERE status='open' AND msg>0")) {
      if (busy.has(x.id)) continue;
      if (x.end_at <= clock()) { await locked(x.id, () => end(x)); continue; }
      const n = count(x.id); if (n !== x.shown) { svc.run('UPDATE draws SET shown=? WHERE id=?', n, x.id); await io.count(x.channel, x.msg, btn(x, n)).catch(() => {}); }
    }
  }
  const banner = (uid: number) => { const i = info(uid), x = open(); if (i && !i.live && i.list.some(w => w.me && (w.bal || i.premBal > 0) && !w.got)) return [{ id: -1_000_000 - i.id, title: "Sizga sovg'a bor", subtitle: 'Qutini oching', image_url: null, color: 'gold', link_kind: 'draw' }];
    return x ? [{ id: -1_000_000 - x.id, title: x.prize, subtitle: "Konkurs: bepul qatnashing", image_url: null, color: 'violet', link_kind: 'draw' }] : []; };
  const adminList = () => svc.all<Draw>('SELECT * FROM draws ORDER BY id DESC LIMIT 10').map(x => ({ ...x, count: count(x.id), wins: wins(x.id), out: svc.all<any>('SELECT w.user_id, w.st, u.first_name, u.username FROM draw_win w JOIN users u ON u.id=w.user_id WHERE draw_id=? AND st>1 ORDER BY w.at DESC LIMIT 20', x.id) }));
  return { create, visit, info, join, claim, act, tick, banner, adminList };
}
export type Win = { user_id: number; first_name: string; username: string | null; tickets: number; place: number; bal: number; got: number };
export type DrawSvc = ReturnType<typeof makeDraw>;
