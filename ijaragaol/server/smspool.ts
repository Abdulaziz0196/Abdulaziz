/**
 * SMSPool (https://api.smspool.net/openapi.json): Telegram, Instagram va boshqa ilovalarda akkaunt ochish uchun bir martalik raqamlar.
 * Oqim: balansdan pul yechiladi → raqam olinadi → kod kelsa buyurtma yopiladi; kod kelmasa provayderda bekor qilinib, pul qaytadi.
 * SMSPool balansi yetmasa: buyurtma navbatda turadi, balans to'ldirilgach raqam o'zi olinadi. Mijoz navbatdan istalgan payt chiqadi, pul darhol qaytadi.
 * Har xaridda Idempotency-Key bor: javob yo'qolsa ham bitta buyurtmaga ikkita raqam olinmaydi.
 */
import { UZ_CC as UZ } from './countries.ts';
import { randomBytes } from 'node:crypto';
import { inLang } from './ru.ts';
import { AppError, type Service } from './service.ts';

export class SpError extends Error { constructor(public type: string, message: string, public unknown = false) { super(message); } }
export interface NumRow { order_id: number; user_id: number; cid: number; cc: string; name: string; cost: number; max: number; idem: string; sp: string; phone: string; code: string; full: string; svc: number; queued: number; state: 'buying' | 'wait' | 'queue' | 'manual' | 'done' | 'refunded'; want_cancel: number; created_at: number; exp: number }
interface Country { cid: number; cc: string; name: string; low: number; high: number; stock: number }

const TELEGRAM = 907, BUY_WAIT = 180, GRACE = 600, QUEUE = 12 * 3600;
/** SMSPool xizmat raqamlari (/service/retrieve_all) */
export const APPS: { id: number; k: string; name: string }[] = [
  { id: TELEGRAM, k: 'telegram', name: 'Telegram' }, { id: 457, k: 'instagram', name: 'Instagram' }, { id: 1012, k: 'whatsapp', name: 'WhatsApp' }, { id: 395, k: 'google', name: 'Google' }, { id: 924, k: 'tiktok', name: 'TikTok' },
  { id: 329, k: 'facebook', name: 'Facebook' }, { id: 671, k: 'openai', name: 'ChatGPT' }, { id: 978, k: 'viber', name: 'Viber' }, { id: 447, k: 'imo', name: 'imo' }, { id: 948, k: 'x', name: 'X (Twitter)' }, { id: 868, k: 'steam', name: 'Steam' },
  { id: 985, k: 'vk', name: 'VK' }, { id: 846, k: 'snapchat', name: 'Snapchat' }, { id: 1072, k: 'microsoft', name: 'Microsoft' }, { id: 926, k: 'tinder', name: 'Tinder' },
];
/** Ro'yxatda yo'q ilova yoki sayt uchun umumiy raqam */
const ANY = 817;
/** Qimor, davlat va soliq kabinetlari sotilmaydi (firibgarlik xavfi) */
const NOPE = /casino|poker|\bbet|bet\b|bet9|betting|id\.me|tax ?(usa|slayer)|turbotax|bank/i;
const TOP = ['UZ', 'ID', 'CO', 'CA', 'KZ', 'PH', 'KG', 'US', 'RU', 'CL', 'GB', 'TR'];
const iso = (s: string) => (/^[A-Z]{2}(_|$)/.test(s) ? s.slice(0, 2) : '');
const flag = (c: string) => (c ? String.fromCodePoint(...[...c].map(x => 0x1f1a5 + x.charCodeAt(0))) : '🌍');

export function makeSmspool(svc: Service, alert: (t: string) => void = () => {}, fetcher: typeof fetch = fetch, clock = () => Math.floor(Date.now() / 1000), base = 'https://api.smspool.net') {
  svc.run(`CREATE TABLE IF NOT EXISTS sms_num(order_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, cid INTEGER NOT NULL, cc TEXT NOT NULL, name TEXT NOT NULL, cost REAL NOT NULL, max REAL NOT NULL, idem TEXT NOT NULL,
    sp TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', code TEXT NOT NULL DEFAULT '', full TEXT NOT NULL DEFAULT '', state TEXT NOT NULL DEFAULT 'buying', want_cancel INTEGER NOT NULL DEFAULT 0, created_at INTEGER NOT NULL, exp INTEGER NOT NULL)`);
  svc.run('CREATE TABLE IF NOT EXISTS sms_svc(id INTEGER PRIMARY KEY, name TEXT NOT NULL)');
  for (const c of [`svc INTEGER NOT NULL DEFAULT ${TELEGRAM}`, 'queued INTEGER NOT NULL DEFAULT 0']) try { svc.run('ALTER TABLE sms_num ADD COLUMN ' + c); } catch { /* bor */ }
  svc.run("UPDATE sms_num SET state='queue', queued=1 WHERE state='manual' AND phone=''"); // eski "admin beradi" buyurtmalari endi avtomatik navbatda
  const put = (k: string, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
  const key = () => (svc.textSetting('smspool_key') || process.env.SMSPOOL_KEY || '').trim();
  const enabled = () => !!key();
  const row = (id: number) => svc.get<NumRow>('SELECT * FROM sms_num WHERE order_id=?', id);
  const open = () => svc.all<NumRow>("SELECT * FROM sms_num WHERE state IN ('buying','wait') ORDER BY order_id");

  async function call(path: string, body: Record<string, string> = {}, o: { idem?: string; key?: string; open?: boolean } = {}): Promise<any> {
    const k = o.key ?? key(); if (!o.open && !k) throw new SpError('NO_KEY', 'SMSPool kaliti kiritilmagan');
    let res: Response, j: any;
    try {
      res = await fetcher(base + path, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...(o.open ? {} : { Authorization: `Bearer ${k}` }), ...(o.idem ? { 'Idempotency-Key': o.idem } : {}) }, body: new URLSearchParams(body).toString(), signal: AbortSignal.timeout(25_000) });
      j = JSON.parse(await res.text());
    } catch (e: any) { throw new SpError('NETWORK', String(e?.message || e).slice(0, 120), true); }
    if (!res.ok || j?.success === 0) {
      const type = String(j?.type || res.status), msg = String(j?.message || type).replace(/<[^>]+>/g, '').slice(0, 160);
      throw new SpError(type, msg, res.status >= 500 || res.status === 409);
    }
    return j;
  }

  // ---------- barcha ilovalar (qidiruv uchun) ----------
  let svcAt = 0, svcBusy: Promise<void> | null = null;
  const loadSvcs = () => svcBusy ??= (async () => {
    const r = await call('/service/retrieve_all', {}, { open: true }); if (!Array.isArray(r)) throw new SpError('FORMAT', "ilovalar ro'yxati noto'g'ri keldi");
    const l = r.map((x: any) => ({ id: Number(x.ID), name: String(x.name || '').trim().slice(0, 50) })).filter(x => Number.isInteger(x.id) && x.id > 0 && x.name && !NOPE.test(x.name)); if (!l.length) return;
    svc.run('DELETE FROM sms_svc'); for (const x of l) svc.run('INSERT OR REPLACE INTO sms_svc(id,name) VALUES(?,?)', x.id, x.id === ANY ? 'Boshqa ilova' : x.name); svcAt = clock();
  })().finally(() => { svcBusy = null; });
  const svcs = async () => { if (clock() - svcAt > 86_400) { const p = loadSvcs().catch(() => {}); if (!svc.get('SELECT 1 x FROM sms_svc LIMIT 1')) await p; } };
  const known = (id: number) => { const a = APPS.find(x => x.id === id); if (a) return a; const s = svc.get<any>('SELECT name FROM sms_svc WHERE id=?', id); return s ? { id, k: '', name: s.name as string } : null; };
  const appOf = (id: number) => known(id) ?? { id, k: '', name: 'Ilova' };
  /** Qidiruv: nomi shu so'z bilan boshlanganlar oldin. Topilmasa «Boshqa ilova» taklif qilinadi */
  async function apps(q = '') {
    if (!on()) return { total: 0, items: [], any: null };
    await svcs();
    const s = q.trim().toLowerCase().slice(0, 40), pop = new Set(APPS.map(a => a.id)), rank = (n: string) => (n.toLowerCase() === s ? 0 : n.toLowerCase().startsWith(s) ? 1 : 2);
    const all = [...APPS, ...svc.all<any>('SELECT id, name FROM sms_svc WHERE id<>? ORDER BY name COLLATE NOCASE', ANY).filter(x => !pop.has(x.id)).map(x => ({ id: x.id as number, k: '', name: x.name as string }))];
    return { total: all.length, items: all.filter(x => !s || x.name.toLowerCase().includes(s)).sort((a, b) => (s ? rank(a.name) - rank(b.name) : 0)).slice(0, 60), any: known(ANY) };
  }

  // ---------- katalog ----------
  const cats = new Map<number, { l: Country[]; at: number }>(), catBusy = new Map<number, Promise<void>>(), cat = (sid: number) => cats.get(sid)?.l ?? [];
  let bal: number | null = null, balAt = 0;
  const lack = new Map<string, { n: number; until: number }>(); // raqam topilmagan davlat: 1-marta qimmatroq narxi, 2-marta 30 daqiqa yashiriladi
  const refresh = (sid: number): Promise<void> => { const b = catBusy.get(sid); if (b) return b; const p = (async () => {
    const r = await call('/request/success_rate', { service: String(sid) }, { open: true });
    if (!Array.isArray(r)) throw new SpError('FORMAT', "davlatlar ro'yxati noto'g'ri keldi");
    const l = r.map((x: any): Country => { const cc = iso(String(x.short_name || '')), low = Number(x.low_price) || Number(x.price), virt = String(x.short_name || '').includes('_'); return { cid: Number(x.country_id), cc, name: UZ[cc] ? UZ[cc] + (virt ? ' (virtual)' : '') : String(x.name || cc).slice(0, 40), low, high: Math.max(low, Number(x.price) || 0), stock: Math.max(0, Math.floor(Number(x.stock) || 0)) }; }).filter((x, i) => x.cid > 0 && x.low > 0 && Number(r[i].stock ?? 1) > 0);
    if (!l.length && !APPS.some(a => a.id === sid)) cats.set(sid, { l, at: clock() }); // kam uchraydigan ilovada raqam yo'q: har safar qayta so'ramaymiz
    if (cats.size > 80) for (const [k, v] of cats) if (!APPS.some(a => a.id === k) && clock() - v.at > 600) cats.delete(k);
    if (l.length) { cats.set(sid, { l, at: clock() }); if (sid === TELEGRAM) { const m = Math.min(...l.map(c => c.low)); if (svc.donatCostSom(1, 'USD') > 0) put('sp_from', `${price(m, false)}|${price(m, true)}`); } } // AI narxini aytishi uchun
  })().finally(() => { catBusy.delete(sid); }); catBusy.set(sid, p); return p; };
  const fresh = async (sid: number) => { const age = () => clock() - (cats.get(sid)?.at ?? 0); if (age() > 600) { const p = refresh(sid).catch(() => {}); if (age() > 3600) await p; } if (age() > 3600) cats.delete(sid); };
  let warming = false;
  /** Qolgan ilovalar narxi: bittadan, orqa fonda (ro'yxatdagi «… dan» narxlar uchun) */
  const warm = async () => { if (warming) return; warming = true; try { for (const a of APPS) await fresh(a.id); } finally { warming = false; } };
  async function balance(force = false): Promise<number> {
    if (force || bal === null || clock() - balAt > 300) { bal = Number((await call('/request/balance')).balance); balAt = clock(); }
    return bal;
  }
  const isPro = (uid: number) => svc.perkOf(uid) === 'sub';
  /** Sotuv narxi: tannarx + foiz (oddiy va Pro uchun alohida), 100 so'mgacha yuqoriga. Tannarxdan past bo'lmaydi. */
  function price(usd: number, pro: boolean) {
    const c = svc.donatCostSom(usd, 'USD'), pct = pro ? svc.setting('sp_pct_pro', 25) : svc.setting('sp_pct', 40);
    return Math.max(100, Math.ceil((c + Math.max(0, c * pct / 100)) / 100) * 100);
  }
  const costOf = (sid: number, c: Country) => { const l = lack.get(sid + ':' + c.cid); return !l || l.until < clock() ? c.low : l.n === 1 && c.high > c.low ? c.high : 0; };
  const poor = (cost: number) => bal !== null && bal < cost;
  /** Navbatdagi buyurtmani admin panelda qo'lda yopgan bo'lsa, holatini moslaydi */
  const settle = () => svc.run("UPDATE sms_num SET state=(SELECT status FROM orders o WHERE o.id=order_id) WHERE state IN ('manual','queue') AND EXISTS(SELECT 1 FROM orders o WHERE o.id=order_id AND o.status IN ('done','refunded'))");
  const from = (uid: number, sid: number) => { const m = Math.min(...cat(sid).map(c => costOf(sid, c)).filter(x => x > 0)); return Number.isFinite(m) && svc.donatCostSom(1, 'USD') > 0 ? svc.regional(uid, price(m, isPro(uid))) : 0; };
  const list = (uid: number, sid: number) => {
    const pro = isPro(uid), rate = svc.donatCostSom(1, 'USD'); if (!(rate > 0)) return [];
    const stat = new Map(svc.all<any>("SELECT cid, SUM(state='done') d, COUNT(*) n FROM sms_num WHERE sp<>'' AND svc=? AND state IN ('done','refunded') GROUP BY cid", sid).map(r => [r.cid, r]));
    return cat(sid).map(c => ({ c, cost: costOf(sid, c) })).filter(x => x.cost > 0)
      .map(({ c, cost }) => { const s = stat.get(c.cid), rp = (x: boolean) => svc.regional(uid, price(cost, x)), p = rp(pro); return { cid: c.cid, flag: flag(c.cc), cc: c.cc, name: c.name, stock: c.stock, price: p, queue: poor(cost), pro: pro ? 0 : rp(true), full: pro ? rp(false) : 0, top: !c.name.includes('(virtual)') && TOP.includes(c.cc), rank: TOP.indexOf(c.cc), rate: s && s.n >= 5 ? Math.round(s.d / s.n * 100) : null, good: !!s && s.n >= 5 && s.d / s.n >= 0.6 }; })
      .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
  };
  const on = () => enabled() && svc.setting('sp_on', 1) === 1;
  const used = (uid: number) => svc.get<any>("SELECT COALESCE(SUM(state='done'),0) d, COUNT(*) n FROM sms_num WHERE user_id=? AND created_at>?", uid, clock() - 86_400)!;
  const view = (r: NumRow) => ({ id: r.order_id, app: appOf(r.svc), flag: flag(r.cc), name: r.name, phone: r.phone, code: r.code, state: r.state, cancelling: !!r.want_cancel, exp: r.exp, left: Math.max(0, r.exp - clock()), at: r.created_at, price: svc.get<any>('SELECT price FROM orders WHERE id=?', r.order_id)?.price ?? 0 });
  async function info(uid: number, sid = TELEGRAM) {
    const pop = APPS.some(a => a.id === sid); if (!pop) await svcs();
    if (!known(sid)) throw new AppError('Bunday ilova yo\'q', 404);
    settle();
    const mine = svc.all<NumRow>('SELECT * FROM sms_num WHERE user_id=? ORDER BY order_id DESC LIMIT 8', uid).map(view);
    if (!on()) return { on: mine.some(m => ['wait', 'buying', 'queue', 'manual'].includes(m.state)), app: sid, apps: [], items: [], mine, limit: 0, left: 0 };
    await Promise.all([fresh(sid), balance().catch(() => {})]); void warm();
    const items = list(uid, sid), limit = svc.setting('sp_day', 2);
    return { on: !pop || items.length > 0 || mine.length > 0, app: sid, apps: [...(pop ? [] : [known(sid)!]), ...APPS].map(a => ({ ...a, from: from(uid, a.id) })), items, mine, limit, left: Math.max(0, limit - used(uid).d) };
  }

  // ---------- buyurtma holatlari ----------
  const busy = new Set<number>();
  const lock = async <T>(id: number, f: () => Promise<T>): Promise<T | undefined> => { if (busy.has(id)) return undefined; busy.add(id); try { return await f(); } finally { busy.delete(id); } };
  const pending = (id: number) => svc.get<any>('SELECT status FROM orders WHERE id=?', id)?.status === 'pending';
  function refund(r: NumRow, why = '') {
    svc.run("UPDATE sms_num SET state='refunded' WHERE order_id=? AND state IN ('buying','wait','queue')", r.order_id);
    if (pending(r.order_id)) svc.decideOrder(r.order_id, false);
    if (why) alert(`⚠️ Raqam #${r.order_id} (${appOf(r.svc).name}, ${r.name}): ${why}\nMijozga pul qaytarildi.`);
  }
  function done(r: NumRow, code: string, full: string) {
    if (svc.get<any>('SELECT status FROM orders WHERE id=?', r.order_id)?.status === 'refunded') return refund(r); // admin pulni qaytargan: kod bepul ketmasin
    svc.run("UPDATE sms_num SET state='done', code=?, full=? WHERE order_id=?", code, full.slice(0, 300), r.order_id);
    svc.notify(r.user_id, `🔑 ${appOf(r.svc).name} kodingiz: ${code}\nRaqam: ${r.phone}\n\nKirgan zahoti:\n${r.svc === TELEGRAM ? "1. Sozlamalar → Maxfiylik → Ikki bosqichli parol qo'ying" : "1. Parol va ikki bosqichli himoyani yoqing"}\n2. Tiklash uchun email yozing${r.svc === TELEGRAM ? `\n3. @SpamBot'ga /start yozing: akkda cheklov bor-yo'qligini aytadi\n4. Birinchi kunlari notanishlarga ko'p yozmang va birdan ko'p guruhga qo'shilmang: Telegram yangi akkni cheklashi mumkin` : ''}\nRaqam bir martalik: keyin unga kod olib bo'lmaydi. Kodni hech kimga bermang.`);
    if (pending(r.order_id)) svc.decideOrder(r.order_id, true);
  }
  const pick = (code: unknown, full: unknown) => { const c = String(code ?? '').replace(/[\s-]/g, '').replace(/^G(?=\d{6}$)/, ''), f = String(full ?? ''); return /^\w{4,10}$/.test(c) ? c : /\b(\d{3}[- ]?\d{2,3}|\d{4,8})\b/.exec(f)?.[1].replace(/[\s-]/g, '') ?? ''; };
  const once = (k: string, text: string, sec = 21_600) => { if (clock() - svc.setting(k, 0) > sec) { put(k, String(clock())); alert(text); } };
  function money(type: string) {
    if (type === 'BALANCE_ERROR') { bal = 0; balAt = clock(); once('sp_a_bal', "⚠️ SMSPool balansida pul tugadi. Yangi buyurtmalar navbatda turadi: smspool.net da balansni to'ldirsangiz, raqamlar o'zi olinadi."); }
    if (type === 'INVALID_KEY' || type === 'API_KEY_SCOPE') once('sp_a_key', "⚠️ SMSPool API kaliti ishlamayapti. Admin panel → Xizmatlar → Raqamlar bo'limida yangi kalit kiriting.");
  }

  /** SMSPool balansi yetmadi: buyurtma navbatda kutadi. Kalit yangilanadi, chunki eskisiga provayder «pul yo'q» deb javob berib bo'lgan */
  function enqueue(r: NumRow) {
    svc.run("UPDATE sms_num SET state='queue', queued=1, idem=? WHERE order_id=?", `ij-${r.order_id}-${randomBytes(8).toString('hex')}`, r.order_id); svc.run("UPDATE orders SET target='navbatda' WHERE id=?", r.order_id);
    if (r.queued) return;
    const q = svc.get<any>("SELECT COUNT(*) n, SUM(cost) c FROM sms_num WHERE state='queue'")!;
    alert(`⏳ Raqam #${r.order_id}: ${appOf(r.svc).name}, ${r.name}\nMijoz to'ladi va navbatda kutyapti (jami ${q.n} ta).\nSMSPool balansini kamida ${Math.ceil(q.c * 110) / 100}$ ga to'ldiring: raqam mijozga o'zi boradi. 12 soatda to'lmasa, puli balansiga qaytadi.`);
  }
  let qAt = 0;
  /** Navbat: eskisidan boshlab, balans yetgan buyurtmaga raqam olinadi */
  async function drain() {
    settle();
    const q = svc.all<any>("SELECT m.order_id id, o.created_at at FROM sms_num m JOIN orders o ON o.id=m.order_id WHERE m.state='queue' ORDER BY m.order_id"); if (!q.length) return;
    for (const x of q) if (!enabled() || clock() - x.at > QUEUE) refund(row(x.id)!, enabled() ? "12 soat navbatda turdi, SMSPool balansi to'ldirilmadi" : "SMSPool kaliti o'chirilgan");
    if (!enabled() || clock() - qAt < 30) return; qAt = clock();
    try { await balance(true); } catch (e) { if (e instanceof SpError) money(e.type); return; }
    for (const x of q) await lock(x.id, async () => {
      const r = row(x.id)!; if (r.state !== 'queue' || !pending(x.id) || poor(r.cost)) return;
      svc.run("UPDATE sms_num SET state='buying', created_at=? WHERE order_id=?", clock(), x.id); await acquire(row(x.id)!);
    });
  }
  /** Raqam olish (birinchi urinish yoki javobi yo'qolganini shu kalit bilan takrorlash) */
  async function acquire(r: NumRow): Promise<void> {
    try {
      const j = await call('/purchase/sms', { country: String(r.cid), service: String(r.svc), pricing_option: '0', max_price: String(r.max), quantity: '1' }, { idem: r.idem });
      const sp = String(j.order_id || j.orderid || ''), digits = String(j.number || `${j.cc || ''}${j.phonenumber || ''}`).replace(/\D/g, '');
      if (!sp || digits.length < 7) throw new SpError('FORMAT', 'raqam javobi tushunarsiz', true);
      const t = clock(), sec = Number(j.expires_in), exp = t + (sec > 60 && sec < 7200 ? sec : 1200), cost = Number(j.cost) || r.cost;
      svc.run("UPDATE sms_num SET sp=?, phone=?, exp=?, cost=?, state='wait' WHERE order_id=?", sp, '+' + digits, exp, cost, r.order_id);
      svc.run('UPDATE orders SET target=? WHERE id=?', '+' + digits, r.order_id);
      if (bal !== null) bal = Math.max(0, bal - cost);
      if (r.queued) { svc.run('UPDATE sms_num SET queued=0 WHERE order_id=?', r.order_id); svc.notify(r.user_id, `📱 Navbatingiz keldi! ${appOf(r.svc).name} uchun raqam: +${digits}\n\nUni hozir ilovaga yozib, kod so'rang: raqam taxminan ${Math.round((exp - t) / 60)} daqiqa ishlaydi. Kod shu yerga keladi. Kelmasa pulingiz qaytadi.`); }
    } catch (e) {
      const x = e instanceof SpError ? e : new SpError('XATO', String((e as Error)?.message || e), true);
      if (x.unknown && clock() - r.created_at < BUY_WAIT) return; // tick shu Idempotency-Key bilan qayta so'raydi
      money(x.type);
      if (x.type === 'BALANCE_ERROR' && !row(r.order_id)!.want_cancel) { enqueue(r); return; }
      if (x.type === 'OUT_OF_STOCK' || x.type === 'PRICE_NOT_FOUND') { const k = r.svc + ':' + r.cid, l = lack.get(k); lack.set(k, { n: l && l.until > clock() ? l.n + 1 : 1, until: clock() + 1800 }); }
      refund(r, ['OUT_OF_STOCK', 'PRICE_NOT_FOUND', 'BALANCE_ERROR', 'INVALID_KEY', 'API_KEY_SCOPE', 'RATE_LIMITED', '429'].includes(x.type) ? '' : `SMSPool: ${x.message}`);
    }
  }
  /** Provayderdan aniq holat: 3 = kod keldi, 6 = pul qaytgan */
  async function check(r: NumRow): Promise<boolean> {
    const j = await call('/sms/check', { orderid: r.sp }), code = pick(j.sms, j.full_sms);
    if (code && Number(j.status) !== 6) { done(r, code, String(j.full_sms || '')); return true; }
    if (Number(j.status) === 6) { refund(r); return true; }
    return false;
  }
  async function cancel(r: NumRow): Promise<void> {
    const j = await call('/sms/cancel', { orderid: r.sp });
    if (j.action === 'archived') { if (!(await check(r))) refund(r, "kod kelgan deb yopilgan, lekin matni olinmadi. SMSPool'da tekshiring"); }
    else { if (bal !== null) balAt = 0; refund(r); }
  }

  async function buy(uid: number, cid: number, expect: number, sid = TELEGRAM) {
    if (!on()) throw new AppError("Raqam sotish hozir o'chirilgan", 503);
    if (!known(sid)) throw new AppError('Bunday ilova yo\'q', 404);
    await Promise.all([fresh(sid), balance().catch(() => {})]);
    settle();
    // Shu yerdan buyurtma yozilguncha await yo'q: ikki marta bosilsa ham bitta buyurtma bo'ladi
    const c = cat(sid).find(x => x.cid === cid), it = c && list(uid, sid).find(x => x.cid === cid);
    if (!c || !it) throw new AppError("Bu davlatda hozir raqam yo'q. Boshqasini tanlang", 409);
    if (it.price > expect) throw new AppError(`Narx o'zgardi: ${it.price} so'm. Qayta tanlang`, 409);
    if (svc.get("SELECT 1 x FROM sms_num WHERE user_id=? AND state IN ('buying','wait','queue','manual')", uid)) throw new AppError('Sizda ochiq raqam bor. Avval uni tugating', 409);
    const u = used(uid), lim = svc.setting('sp_day', 2);
    if (u.d >= lim) throw new AppError(`Bir kunda ${lim} ta raqam olish mumkin. Ertaga urinib ko'ring`, 429);
    if (u.n >= lim * 5 + 5) throw new AppError("Bugun juda ko'p urinish bo'ldi. Ertaga urinib ko'ring", 429);
    const cost = costOf(sid, c), o = svc.createDirectOrder(uid, `Raqam: ${appOf(sid).name}, ${c.name}`, it.price, 'raqam olinmoqda');
    svc.proMiss(`o${o.id}`, uid, it.full ? it.full - it.price : it.pro ? it.price - it.pro : 0);
    svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ocost_${o.id}`, String(svc.donatCostSom(cost, 'USD')));
    // Biroz qimmat pulga ham ruxsat, lekin hech qachon sotuv narxidan oshmaydi
    const max = Math.max(cost, Math.floor(Math.min(cost * 1.1, it.price / svc.donatCostSom(1, 'USD')) * 100 + 1e-6) / 100);
    svc.run('INSERT INTO sms_num(order_id,user_id,cid,cc,name,cost,max,idem,created_at,exp,svc) VALUES(?,?,?,?,?,?,?,?,?,?,?)', o.id, uid, cid, c.cc, c.name, cost, max, `ij-${o.id}-${randomBytes(8).toString('hex')}`, clock(), clock() + 1200, sid);
    if (poor(cost)) enqueue(row(o.id)!); else await lock(o.id, () => acquire(row(o.id)!));
    const r = row(o.id)!;
    if (r.state === 'refunded') throw new AppError("Hozir bu davlatda bo'sh raqam topilmadi. Pul balansingizga qaytdi, boshqa davlatni tanlang", 409);
    return view(r);
  }
  const own = (uid: number, id: number) => { settle(); const r = row(id); if (!r || r.user_id !== uid) throw new AppError('Raqam topilmadi', 404); return r; };
  async function stop(uid: number, id: number) {
    let r = own(uid, id);
    if (r.state === 'done') throw new AppError("Kod kelgan, endi bekor qilib bo'lmaydi", 409);
    if (r.state === 'manual') throw new AppError('Bu raqamni admin beradi. Bekor qilish uchun admin bilan chatga yozing', 409);
    if (r.state === 'queue') { refund(r); return view(row(id)!); }
    if (r.state !== 'refunded') {
      svc.run('UPDATE sms_num SET want_cancel=1 WHERE order_id=?', id);
      if (r.state === 'wait') await lock(id, async () => { const x = row(id)!; if (x.state === 'wait') await cancel(x).catch(() => {}); }); // bo'lmasa tick davom ettiradi
      r = row(id)!;
    }
    return view(r);
  }

  let ticking = false;
  async function tick() {
    if (ticking) return; ticking = true;
    try {
      await drain();
      const rows = open(); if (!rows.length) return;
      let act: Map<string, any> | null = null;
      if (enabled() && rows.some(r => r.state === 'wait')) try { const a = await call('/request/active'); act = new Map((Array.isArray(a) ? a : []).map((x: any) => [String(x.order_code), x])); } catch (e) { if (e instanceof SpError) money(e.type); }
      for (const { order_id } of rows) await lock(order_id, async () => {
        const r = row(order_id)!, t = clock(); if (r.state !== 'buying' && r.state !== 'wait') return;
        if (r.state === 'buying') { if (enabled()) await acquire(r); else refund(r, "kalit o'chirilgan"); return; }
        try {
          const a = act?.get(r.sp), code = a && pick(a.code, a.full_code);
          if (svc.get<any>('SELECT status FROM orders WHERE id=?', order_id)?.status === 'refunded') return await cancel(r);
          if (code) return done(r, code, String(a.full_code || ''));
          if (r.want_cancel || t > r.exp + 30) return await cancel(r); // admin qaytargan, mijoz bekor qilgan yoki vaqti tugagan
          if (act && !a && t - r.created_at > 20) await check(r); // faol ro'yxatdan chiqib ketgan
        } catch (e) {
          if (t <= r.exp + 30) return;
          try { if (await check(r)) return; } catch { /* pastda */ }
          if (t > r.exp + GRACE) refund(r, `vaqti tugadi, SMSPool holati noaniq (${String((e as Error).message).slice(0, 80)})`);
        }
      });
    } finally { ticking = false; }
  }
  /** Har 10 daqiqada: narxlar yangilanadi, balans kam qolsa adminga aytiladi */
  async function watch() {
    if (!on()) return;
    settle();
    await warm();
    try { const b = await balance(true), lim = svc.setting('sp_low', 1); if (b < lim) once('sp_a_low', `💵 SMSPool balansi kam qoldi: ${b}$. Raqamlar to'xtab qolmasligi uchun to'ldirib qo'ying.`, 86_400); } catch (e) { if (e instanceof SpError) money(e.type); }
  }
  // ---------- «raqam juda arzonlashdi» xabari ----------
  let dealing = false;
  if (!svc.setting('sp_deal_inf', 0)) { svc.run("DELETE FROM settings WHERE key='sp_deal_max'"); put('sp_deal_inf', '1'); } // ega so'radi: eski kunlik 25 chegarasi bir marta olib tashlanadi
  const span = (s: number) => { const m = Math.max(1, Math.round(s / 60)); return m < 60 ? `${m} daqiqa` : m < 2880 ? `${Math.floor(m / 60)} soat${m % 60 ? ` ${m % 60} daqiqa` : ''}` : `${Math.round(m / 1440)} kun`; };
  /** Telegram raqami belgilangan narxga tushsa: egaga darhol, mijozlarga narx har tushganda (yana 10% arzonlashsa ham) va arzon turgan har kuni kamida bir marta.
   *  Soni cheklanmagan; ega xohlasa sp_deal_max bilan kunlik chegara qo'yadi (0 = cheksiz). Tushganda soatga qaramay darhol; o'zgarmay arzon turgani haqidagi kunlik eslatma esa faqat 9:00–22:00 da.
   *  Egaga bir davlat haqida bir marta aytiladi, narx chegaradan 20% oshib qaytib tushsa yana aytiladi. */
  async function deals(gap = 60): Promise<number> {
    const max = svc.setting('sp_deal', 1000); if (dealing || !on() || max <= 0) return 0; dealing = true;
    try {
      try { await refresh(TELEGRAM); } catch { return 0; } // eski narx bilan xabar bermaymiz
      if (!(svc.donatCostSom(1, 'USD') > 0)) return 0;
      const seen = (cid: number) => svc.setting(`sp_deal_a${cid}`, 0) > 0, told = (cid: number) => svc.setting(`sp_deal_u${cid}`, 0), day = (t: number) => Math.floor((t + 5 * 3600) / 86_400), over: string[] = [], good: { c: Country; cost: number; p: number }[] = [];
      for (const c of cat(TELEGRAM)) {
        const cost = costOf(TELEGRAM, c); if (!cost) continue;
        const p = price(cost, false);
        if (p > max * 1.2) { const t0 = svc.setting(`sp_deal_a${c.cid}`, 0); if (t0 > 0) over.push(`${flag(c.cc)} ${c.name}: ${p} so'm bo'ldi, arzon narx ${span(clock() - t0)} turdi`); if (t0 > 0 || told(c.cid)) svc.run('DELETE FROM settings WHERE key IN (?,?)', `sp_deal_a${c.cid}`, `sp_deal_u${c.cid}`); } else if (p <= max && c.stock >= 50) good.push({ c, cost, p });
      }
      if (over.length) alert(`⏱ Raqamning arzon narxi tugadi\n${over.join('\n')}`);
      good.sort((a, b) => a.p - b.p);
      const fresh1 = good.filter(x => !seen(x.c.cid)), all = svc.setting('sp_deal_all', 1) === 1;
      if (fresh1.length) {
        for (const x of fresh1) put(`sp_deal_a${x.c.cid}`, String(clock()));
        alert(`🔥 Telegram raqami arzonlashdi!\n${fresh1.slice(0, 8).map(x => `${flag(x.c.cc)} ${x.c.name}: oddiy ${x.p} so'm, Pro ${price(x.cost, true)} so'm (tannarx ${x.cost}$, ${x.c.stock} ta bor)`).join('\n')}`);
      }
      for (const x of good) if (told(x.c.cid) && x.p > told(x.c.cid)) put(`sp_deal_u${x.c.cid}`, String(x.p)); // biroz ko'tarildi: keyingi tushishi yana yangilik
      const cap = svc.setting('sp_deal_max', 0), at = svc.setting('sp_deal_at', 0), today = day(at) === day(clock()) ? svc.setting('sp_deal_n', 0) : 0;
      const h = new Date((clock() + 5 * 3600) * 1000).getUTCHours(), fell = good.filter(x => !told(x.c.cid) || x.p <= told(x.c.cid) * 0.9);
      const news = fell.length || today || h < 9 || h >= 22 ? fell : good;
      if (!all || !news.length || (cap > 0 && today >= cap)) return 0;
      const b = await balance(true).catch(() => 0), need = Math.ceil(news[0].cost * 500) / 100;
      if (b < need) { once('sp_a_deal', `💵 Arzon raqam haqida mijozlarga hali yozmadim: SMSPool balansi ${b}$, kamida ${need}$ kerak. To'ldirsangiz, narx hali arzon bo'lsa, o'zim yuboraman.`, 43_200); return 0; }
      for (const x of good) put(`sp_deal_u${x.c.cid}`, String(x.p));
      put('sp_deal_at', String(clock())); put('sp_deal_n', String(today + 1)); // avval belgi: qayta ishga tushsa ham ikki marta ketmaydi
      let n = 0;
      for (const uid of svc.audience('all')) {
        const it = list(uid, TELEGRAM).filter(i => news.some(x => x.c.cid === i.cid)).slice(0, 3); if (!it.length) continue;
        const lang = svc.user(uid)?.lang;
        try { svc.notify(uid, `🔥 Telegram raqamlari arzonlashdi!\n\n${it.map(i => `${i.flag} ${inLang(lang, i.name, 0)}: ${i.price} so'm\n${i.stock} ta bor`).join('\n')}${it[0].pro && it[0].pro < it[0].price ? `\n👑 Pro bilan: ${it[0].pro} so'm` : ''}\n\nKod kelmasa, pul qaytadi. Narx istalgan payt oshishi mumkin.\nIlovada: Xizmatlar → Raqamlar`); n++; } catch { /* botni bloklagan */ }
        if (gap) await new Promise(r => setTimeout(r, gap));
      }
      alert(`📣 Arzon raqam haqida ${n} ta mijozga xabar yuborildi (bugun ${today + 1}-marta).`);
      return n;
    } finally { dealing = false; }
  }
  async function setKey(k: string) {
    if (open().length) throw new AppError("Hozir kod kutilayotgan raqam bor. 20 daqiqadan keyin almashtiring", 409);
    if (k) {
      if (!/^[\w-]{16,128}$/.test(k)) throw new AppError("Kalit noto'g'ri ko'rinadi");
      try { bal = Number((await call('/request/balance', {}, { key: k })).balance); balAt = clock(); } catch (e: any) { throw new AppError(e?.type === 'NETWORK' ? "SMSPool javob bermadi, birozdan keyin urinib ko'ring" : `SMSPool kalitni qabul qilmadi: ${e.message}`, 400); }
    } else bal = null;
    put('smspool_key', k); svc.run("DELETE FROM settings WHERE key IN ('sp_a_bal','sp_a_key','sp_a_low')");
    return { ok: true };
  }
  async function admin() {
    settle();
    const r: any = { enabled: enabled(), tail: key().slice(-4), balance: null, error: '' };
    if (enabled()) { await fresh(TELEGRAM); void warm(); try { r.balance = await balance(true); } catch (e: any) { r.error = String(e.message).slice(0, 120); } }
    const line = (name: string, usd: number) => ({ name, cost: svc.donatCostSom(usd, 'USD') });
    r.apps = APPS.map(a => ({ a, m: Math.min(...cat(a.id).map(c => c.low)) })).filter(x => Number.isFinite(x.m)).map(x => line(x.a.name, x.m));
    const q = svc.get<any>("SELECT COUNT(*) n, COALESCE(SUM(cost),0) c FROM sms_num WHERE state='queue'")!; r.queue = { n: q.n, usd: Math.ceil(q.c * 100) / 100 };
    r.sample = cat(TELEGRAM).filter(c => TOP.includes(c.cc) && !c.name.includes('(')).map(c => line(`${flag(c.cc)} ${c.name}`, c.low)).sort((a, b) => a.cost - b.cost);
    const s = svc.get<any>("SELECT COUNT(*) n, COALESCE(SUM(m.state='done'),0) d, COALESCE(SUM(m.state='refunded'),0) b, COALESCE(SUM(CASE WHEN m.state='done' THEN o.price END),0) t, COALESCE(SUM(CASE WHEN m.state='done' THEN m.cost END),0) c FROM sms_num m JOIN orders o ON o.id=m.order_id")!;
    r.stats = { n: s.n, done: s.d, back: s.b, total: s.t, profit: s.t - svc.donatCostSom(s.c, 'USD') };
    r.cfg = { spOn: svc.setting('sp_on', 1), spPct: svc.setting('sp_pct', 40), spPctPro: svc.setting('sp_pct_pro', 25), spDay: svc.setting('sp_day', 2), spDeal: svc.setting('sp_deal', 1000), spDealAll: svc.setting('sp_deal_all', 1), spDealMax: svc.setting('sp_deal_max', 0), rateUSD: svc.setting('rate_USD', 0), rateNow: svc.donatCostSom(1, 'USD') };
    return r;
  }
  return { info, apps, buy, stop, status: (uid: number, id: number) => view(own(uid, id)), tick, watch, deals, setKey, admin, price, enabled };
}
export type Smspool = ReturnType<typeof makeSmspool>;
