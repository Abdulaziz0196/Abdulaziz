import { config } from './config.ts';
import { AsyncLocalStorage } from 'node:async_hooks';
import { type DB, tx, now } from './db.ts';
import type { TgUser } from './auth.ts';

export class AppError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}

export type Kind = 'gift' | 'username' | 'number' | 'other';
export interface Listing {
  id: number; owner_id: number; kind: Kind; title: string; subtitle: string; image_url: string | null;
  price_per_day: number; min_days: number; max_days: number; status: 'active' | 'rented' | 'hidden'; meta: string; created_at: number;
}
export interface Rental {
  id: number; listing_id: number; renter_id: number; owner_id: number; days: number; rent: number; fee: number; total: number;
  status: 'pending' | 'active' | 'ended' | 'returned' | 'cancelled'; created_at: number; starts_at: number | null; ends_at: number | null; closed_at: number | null; minutes?: number; deposit: number;
}
export interface User {
  id: number; first_name: string; username: string | null; photo_url: string | null; balance: number;
  referrer_id: number | null; referral_paid: number; banned: number; created_at: number; lang?: string;
}
export type Notify = (userId: number, text: string) => void;

const DAY = 86400;
const KINDS: Kind[] = ['gift', 'username', 'number', 'other'];

export interface Deal { cat: string; rental: boolean; id: number; key: string; item: number; title: string; kind: string; user_id: number; created_at: number; days: number; total: number; vat: number; income: number; cost: number; unknown: boolean; free: boolean; profit: number }
export function makeService(db: DB, notify: Notify = () => {}) {
  /** To'plam ichidagi xarid: chegirma birinchi yaratilgan ijara/buyurtmaga bir marta qo'llanadi, imtiyoz (birinchi buyurtma) hamma narsaga bir xil */
  const bundleCtx = new AsyncLocalStorage<{ uid: number; off: number; perk: 'sub' | 'first' | null }>();
  const inBundle = <T>(c: { uid: number; off: number; perk: 'sub' | 'first' | null }, f: () => T): T => bundleCtx.run({ ...c }, f);
  const takeOff = (userId: number) => { const c = bundleCtx.getStore(); if (c?.uid !== userId) return 0; const o = Math.max(0, Math.floor(c.off)); c.off = 0; return o; };
  const get = <T>(sql: string, ...p: any[]) => db.prepare(sql).get(...p) as T | undefined;
  const all = <T>(sql: string, ...p: any[]) => db.prepare(sql).all(...p) as T[];
  const run = (sql: string, ...p: any[]) => db.prepare(sql).run(...p);

  const setting = (key: string, fallback: number): number => {
    const r = get<{ value: string }>('SELECT value FROM settings WHERE key=?', key);
    return r ? Number(r.value) : fallback;
  };
  const textSetting = (key: string, fallback = ''): string => get<{ value: string }>('SELECT value FROM settings WHERE key=?', key)?.value ?? fallback;
  const fees = () => ({ serviceFee: setting('service_fee', config.serviceFee), commissionPct: setting('owner_commission_pct', config.ownerCommissionPct), p2pPct: setting('p2p_pct', 20), p2pPctPro: setting('p2p_pct_pro', 10), referralPct: setting('referral_pct', 5), referralMax: setting('referral_max', 5000), vatPct: setting('vat_pct', config.vatPct), shortMinutes: setting('short_minutes', 10), shortPrice: setting('short_price', 1000) });

  /** Splits a rent: VAT comes off the top, the rest is shared between the platform (commissionPct) and the owner. */
  /** Foydalanuvchi qo'ygan e'londan bot ulushi: Pro egaga pastroq. Botning o'z narsalarida eski commissionPct. */
  const ownerPctOf = (ownerId = 0) => { const f = fees(); return !ownerId || config.adminIds.includes(ownerId) ? f.commissionPct : isSub(ownerId) ? Math.min(f.p2pPct, f.p2pPctPro) : f.p2pPct; };
  function split(rent: number, ownerId = 0) {
    const f = fees();
    const vat = Math.floor(rent * f.vatPct / 100);
    const net = rent - vat;
    const platform = Math.floor(net * ownerPctOf(ownerId) / 100);
    return { vat, net, platform, owner: net - platform };
  }

  function ledger(userId: number, amount: number, kind: string, ref: number | null, note = '') {
    run('UPDATE users SET balance=balance+? WHERE id=?', amount, userId);
    run('INSERT INTO ledger(user_id,amount,kind,ref,note,created_at) VALUES(?,?,?,?,?,?)', userId, amount, kind, ref, note, now());
  }

  const som = (n: number) => `${n < 0 ? '−' : ''}${String(Math.abs(Math.round(n))).replace(/\B(?=(\d{3})+$)/g, ' ')} so'm`;
  /** Balans o'zgargani haqidagi xabarning oxiri */
  /** 1 ₽ yuborilganda kartaga necha so'm tushadi (rub_som, standart 110). Markaziy bank kursi emas: banklar undan ancha past beradi, farqni ega yo'qotmasin.
   *  Bank kursi undan ham tushib ketsa, o'sha ishlatiladi; 0 yozilsa bank kursidan 25% past olinadi */
  const rubRate = () => { const v = Number(textSetting('rub_som_auto')), cb = v > 20 && v < 2000 ? v : 0, own = setting('rub_som', 110); return own > 20 && own < 2000 ? (cb ? Math.min(own, cb) : own) : cb ? cb * 0.75 : 110; };
  const left = (userId: number) => `Balansingiz: ${som(user(userId)?.balance ?? 0)}.`;

  function upsertUser(u: TgUser, referrerId?: number, src = ''): User {
    const name = [u.first_name, u.last_name].filter(Boolean).join(' ') || u.username || String(u.id);
    const existing = get<User>('SELECT * FROM users WHERE id=?', u.id);
    if (existing) {
      run('UPDATE users SET first_name=?, username=?, photo_url=COALESCE(?,photo_url) WHERE id=?', name, u.username ?? null, u.photo_url ?? null, u.id);
    } else {
      const ref = referrerId && referrerId !== u.id && get('SELECT 1 FROM users WHERE id=?', referrerId) ? referrerId : null;
      run('INSERT INTO users(id,first_name,username,photo_url,referrer_id,created_at,src) VALUES(?,?,?,?,?,?,?)', u.id, name, u.username ?? null, u.photo_url ?? null, ref, now(), String(src).replace(/[^A-Za-z0-9_]/g, '').slice(0, 32));
    }
    if (existing && (existing as any).last_seen < now() - 60) run('UPDATE users SET last_seen=? WHERE id=?', now(), u.id);
    else if (!existing) run('UPDATE users SET last_seen=? WHERE id=?', now(), u.id);
    return get<User>('SELECT * FROM users WHERE id=?', u.id)!;
  }

  /** member=1: kanalga kirgan (haqiqiy mijoz), keyin chiqib ketsa ham mijoz bo'lib qoladi (member_left=1). 0: faqat Start bosgan. member_at=0: hali tekshirilmagan.
   *  Xarid qilgan yoki balans to'ldirgan odam albatta kanal orqali kirgan: hozir a'zo bo'lmasa ham «chiqib ketgan mijoz» */
  const setMember = (id: number, ok: boolean, t = now()) => {
    const was = ok || !!get<{ m: number }>('SELECT member m FROM users WHERE id=?', id)?.m || !!get("SELECT 1 x FROM rentals WHERE renter_id=? UNION ALL SELECT 1 FROM orders WHERE user_id=? UNION ALL SELECT 1 FROM topups WHERE user_id=? LIMIT 1", id, id, id) || setting(`ny_sub_${id}`, 0) === 1;
    run('UPDATE users SET member=?, member_at=?, member_left=? WHERE id=?', was ? 1 : 0, t, was && !ok ? 1 : 0, id);
  };
  const user = (id: number) => get<User>('SELECT * FROM users WHERE id=?', id);

  // ---------- listings ----------
  const COLOR_SYN: Record<string, string> = { qora: 'black', oq: 'white', qizil: 'red', "ko'k": 'blue', kok: 'blue', yashil: 'green', sariq: 'yellow', pushti: 'pink', binafsha: 'purple', jigarrang: 'brown', kulrang: 'gray', oltin: 'gold', kumush: 'silver', "zarg'aldoq": 'orange', "to'q": 'dark', ochiq: 'light' };
  /** Filtr oynasidagi sonlar. Boshqa filtr tanlangan bo'lsa (masalan model), qolganlari shu tanlov ichida sanaladi */
  function facets(kind?: string, pick: { model?: string; backdrop?: string; symbol?: string } = {}) {
    const w = ["status!='hidden'"], p: any[] = [];
    if (kind && KINDS.includes(kind as Kind)) { w.push('kind=?'); p.push(kind); }
    const rest = (k: string) => (['model', 'backdrop', 'symbol'] as const).filter(x => x !== k && pick[x]);
    const col = (k: string) => all<{ v: string; c: number; img: string | null }>(`SELECT json_extract(meta,'$.${k}') v, COUNT(*) c, MAX(image_url) img FROM listings WHERE ${[...w, ...rest(k).map(x => `json_extract(meta,'$.${x}')=?`)].join(' AND ')} AND json_extract(meta,'$.${k}') IS NOT NULL GROUP BY v ORDER BY c DESC, v`, ...p, ...rest(k).map(x => pick[x]!)).filter(r => r.v).map(r => ({ name: r.v, n: r.c, img: r.img }));
    const total = get<{ n: number }>(`SELECT COUNT(*) n FROM listings WHERE ${w.join(' AND ')}`, ...p)?.n || 0;
    return { models: col('model'), backdrops: col('backdrop'), symbols: col('symbol'), total };
  }
  function listListings(q: { kind?: string; src?: string; search?: string; model?: string; backdrop?: string; symbol?: string; sort?: string; minPrice?: number; maxPrice?: number; limit?: number; offset?: number }) {
    const where = ["status != 'hidden'"], p: any[] = [];
    if (q.kind && KINDS.includes(q.kind as Kind)) { where.push('kind=?'); p.push(q.kind); }
    // Qidiruv: har bir so'z nom, model, fon yoki belgidan topiladi ("pepe qora" -> Pepe + black). O'zbekcha ranglar tarjima qilinadi.
    const tokens = String(q.search ?? '').toLowerCase().replace(/[`\u2018\u2019\u02bb\u02bc]/g, "'").split(/[\s,]+/).filter(Boolean).slice(0, 6);
    for (const tk of tokens) {
      const vs = [tk]; const syn = COLOR_SYN[tk]; if (syn) vs.push(syn);
      where.push('(' + vs.map(() => "(title||' '||subtitle||' '||COALESCE(json_extract(meta,'$.model'),'')||' '||COALESCE(json_extract(meta,'$.backdrop'),'')||' '||COALESCE(json_extract(meta,'$.symbol'),'')) LIKE ?").join(' OR ') + ')');
      vs.forEach(v => p.push(`%${v}%`));
    }
    for (const k of ['model', 'backdrop', 'symbol'] as const) if (q[k]) { where.push(`json_extract(meta,'$.${k}')=?`); p.push(q[k]); }
    // Kimniki: own = botning o'zi, users = foydalanuvchilar, partner = Marketapp
    const MA = `meta LIKE '%"marketapp"%'`, ADM = `owner_id IN (${config.adminIds.map(Number).join(',') || 0})`;
    if (q.src === 'partner') where.push(MA);
    if (q.src === 'own') where.push(`NOT ${MA} AND ${ADM}`);
    if (q.src === 'users') where.push(`NOT ${MA} AND NOT ${ADM}`);
    if (q.minPrice) { where.push('price_per_day>=?'); p.push(q.minPrice); }
    if (q.maxPrice) { where.push('price_per_day<=?'); p.push(q.maxPrice); }
    const order = { cheap: "price_per_day ASC, COALESCE(json_extract(meta,'$.exact'),price_per_day) ASC, id DESC", expensive: 'price_per_day DESC', new: 'id DESC', short: 'LENGTH(title) ASC, price_per_day ASC', short_cheap: 'LENGTH(title) ASC, price_per_day ASC', short_exp: 'LENGTH(title) ASC, price_per_day DESC' }[q.sort || 'new'] || 'id DESC';
    p.push(Math.min(q.limit || 40, 100), q.offset || 0);
    // bo'shlari oldin; ular ichida do'konning o'z narsalari har qanday saralash va bo'limda birinchi turadi
    // available listings first, rented ones after; rented ones carry the active rental's end time (free_at)
    return all<Listing & { free_at: number | null }>(
      `SELECT l.*, (SELECT ends_at FROM rentals r WHERE r.listing_id=l.id AND r.status='active' ORDER BY r.id DESC LIMIT 1) AS free_at
       FROM listings l WHERE ${where.join(' AND ')} ORDER BY (l.status='active') DESC, (NOT l.${MA} AND l.${ADM}) DESC${!q.sort || q.sort === 'new' ? ", (l.meta LIKE '%\"hot\":1%') DESC, (l.meta LIKE '%\"marketapp\"%') ASC" : ''}, ${order} LIMIT ? OFFSET ?`, ...p);
  }

  /** Chegirma: eski narx (base) dan foiz ayiriladi. O'z e'lonlarimizda 1 so'mgacha aniq, Marketapp'da 100 ga yaxlit (tannarxdan tushmasin). */
  function setDiscount(id: number, pct: number): { price: number; base?: number } {
    if (!Number.isFinite(pct) || pct < 0 || pct > 90) throw new AppError('Chegirma 0–90% bo\'lsin');
    const l = get<Listing>('SELECT * FROM listings WHERE id=?', id);
    if (!l) throw new AppError('Topilmadi', 404);
    if (l.status === 'rented') throw new AppError('Ijarada turgan narsaga hozir chegirma qo\'yib bo\'lmaydi');
    const m = JSON.parse(l.meta || '{}'), base = Number(m.base) || l.price_per_day;
    if (pct === 0) { delete m.discount; delete m.base; } else { m.discount = pct; m.base = base; }
    const price = pct === 0 ? base : m.marketapp ? Math.min(base, Math.max(100, Math.ceil(Math.max(base * (1 - pct / 100), maCost(l.meta, 1, false)) / 100) * 100)) // tannarxdan pastga tushmaydi
      : Math.max(1, Math.round(base * (1 - pct / 100)));
    run('UPDATE listings SET price_per_day=?, meta=? WHERE id=?', price, JSON.stringify(m), id);
    return pct === 0 ? { price } : { price, base };
  }
  // Eski yaxlitlash xatosi: arzon narsada chegirma narxni oshirib yuborgan bo'lsa (190 → 200), to'g'rilab qo'yamiz
  for (const l of all<Listing>("SELECT * FROM listings WHERE status!='rented' AND meta LIKE '%\"discount\"%' AND meta NOT LIKE '%\"marketapp\"%'")) {
    try { const m = JSON.parse(l.meta); if (m.discount > 0 && m.base > 0 && l.price_per_day >= m.base) setDiscount(l.id, m.discount); } catch { /* buzuq meta */ }
  }

  function saveListing(ownerId: number, d: Partial<Listing> & { price_per_day?: number }, id?: number): Listing {
    const kind = d.kind as Kind;
    if (!id && !KINDS.includes(kind)) throw new AppError('Turi noto\'g\'ri');
    const title = String(d.title ?? '').trim();
    if (!id && (title.length < 2 || title.length > 80)) throw new AppError('Nomi 2-80 belgi bo\'lishi kerak');
    const price = Math.round(Number(d.price_per_day));
    if (!id && !(price >= 1)) throw new AppError('Narx noto\'g\'ri');
    if (!id && get('SELECT 1 FROM listings WHERE owner_id=? AND kind=? AND LOWER(title)=LOWER(?) AND status!=\'hidden\'', ownerId, kind, title)) throw new AppError('Bu e\'lon allaqachon mavjud');
    const old = id ? get<Listing>('SELECT * FROM listings WHERE id=?', id) : undefined; // aytilmagan muddat o'zgarmaydi
    const minDays = Math.max(1, Math.round(Number(d.min_days ?? old?.min_days ?? 1)) || 1);
    const maxDays = Math.max(minDays, Math.round(Number(d.max_days ?? old?.max_days ?? 30)) || 30);
    if (maxDays > 365) throw new AppError('Maksimal muddat 365 kun');
    if (id) {
      const l = old;
      if (!l || l.owner_id !== ownerId) throw new AppError('Topilmadi', 404);
      if (title && (title.length < 2 || title.length > 80)) throw new AppError('Nomi 2-80 belgi bo\'lishi kerak');
      if (l.status === 'rented') throw new AppError('Ijarada turgan e\'lonni o\'zgartirib bo\'lmaydi');
      run('UPDATE listings SET title=COALESCE(?,title), subtitle=COALESCE(?,subtitle), image_url=COALESCE(?,image_url), price_per_day=COALESCE(?,price_per_day), min_days=?, max_days=?, status=COALESCE(?,status) WHERE id=?',
        title || null, d.subtitle ?? null, d.image_url ?? null, price >= 1 ? price : null, minDays, maxDays, d.status === 'hidden' || d.status === 'active' ? d.status : null, id);
      return get<Listing>('SELECT * FROM listings WHERE id=?', id)!;
    }
    const r = run('INSERT INTO listings(owner_id,kind,title,subtitle,image_url,price_per_day,min_days,max_days,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)',
      ownerId, kind, title, String(d.subtitle ?? '').slice(0, 120), d.image_url ?? null, price, minDays, maxDays, typeof d.meta === 'string' ? d.meta : '{}', now());
    try { // bozor yangilandi belgisi: foydalanuvchi qo'shgan e'lon ham "yangi narsa" xabarini chiqaradi
      const put = (k: string, v: string) => run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
      put('ma_new_at', String(now())); put('ma_new_n', '1'); put('ma_new_txt', `1 ta ${({ gift: 'gift', username: 'username', number: 'raqam' } as Record<string, string>)[kind] || 'e\'lon'}`);
    } catch { /* ignore */ }
    return get<Listing>('SELECT * FROM listings WHERE id=?', Number(r.lastInsertRowid))!;
  }

  /** Mijoz qo'ygan NFT: egasi haqiqatan shu odam ekanini admin tasdiqlamaguncha bozorga chiqmaydi va qaytarib berilmaydi */
  function reviewListing(id: number, ok: boolean): Listing {
    const l = get<Listing>('SELECT * FROM listings WHERE id=?', id), m = JSON.parse(l?.meta || '{}');
    if (!l || !m.review) throw new AppError("E'lon topilmadi yoki allaqachon ko'rilgan", 404);
    delete m.review; if (!ok) { m.withdrawn = true; m.rejected = true; }
    run('UPDATE listings SET status=?, meta=? WHERE id=?', ok ? 'active' : 'hidden', JSON.stringify(m), id);
    notify(l.owner_id, ok ? `✅ «${l.title}» tasdiqlandi va bozorga chiqdi.` : `❌ «${l.title}» tasdiqlanmadi. NFT haqiqatan sizniki bo'lsa, chatda yozing.`);
    return get<Listing>('SELECT * FROM listings WHERE id=?', id)!;
  }

  // ---------- pricing ----------
  /** Test listings (meta.test_minutes): a short rental; priced and charged exactly like a daily one. */
  const testMinutes = (meta: string | null | undefined): number => { try { const n = Math.floor(Number(JSON.parse(meta || '{}').test_minutes)); return n >= 1 && n <= 1440 ? n : 0; } catch { return 0; } };
  /** Refundable deposit an owner can require on a listing (e.g. a gift that must be handed over manually): returned to the renter when the item comes back, kept by the owner if it is not. */
  const listingDeposit = (meta: string | null | undefined): number => { try { const n = Math.round(Number(JSON.parse(meta || '{}').deposit)); return n > 0 && n <= 50_000_000 ? n : 0; } catch { return 0; } };
  /** Shu foydalanuvchi shu e'lonni eng ko'pi bilan necha kunga ola oladi (obuna/birinchi buyurtma/narx pog'onasi) */
  function maxDaysFor(userId: number, l: Listing): number {
    const perk = perkOf(userId) || (l.kind === 'gift' && nyVoucher(userId));
    return perk && botStock(l) ? Math.min(l.max_days, 31) : botStock(l) ? Math.min(l.max_days, tierCap(l.price_per_day)) : l.max_days;
  }
  /** Rus tilidagi mijozga narx biroz balandroq (ru_pct %, standart 10; VPN, Pro obuna va xizmat haqiga tegmaydi). Narx xariddan oldin ham shunday ko'rinadi */
  const dear = (l: { kind: string }) => l.kind === 'gift' || l.kind === 'username'; // ruslarga gift va username ijarasi alohida foizda
  const regionalPct = (userId: number, gift = false) => userId > 0 && get<{ lang: string }>('SELECT lang FROM users WHERE id=?', userId)?.lang === 'ru' ? Math.min(300, Math.max(0, gift ? setting('ru_pct_gift', 300) : setting('ru_pct', 10))) : 0;
  const regional = (userId: number, price: number, step = 100, gift = false) => { const p = regionalPct(userId, gift); return p > 0 && price > 0 ? Math.ceil(price * (100 + p) / 100 / step - 1e-9) * step : price; };
  /** Bozor kartochkasidagi narx. Boshqa odamning e'loniga tegilmaydi: narxni egasi qo'ygan */
  const regionalListing = (userId: number, l: any) => botStock(l) && regionalPct(userId, dear(l)) > 0 ? { price_per_day: regional(userId, l.price_per_day, 1, dear(l)), meta: l.meta?.base ? { ...l.meta, base: regional(userId, l.meta.base, 1, dear(l)) } : l.meta } : {};
  /** Ijaraning haqiqiy gazi (TON). Marketapp'ga marketapp_gas_mton (0.1) ketadi, ortiqchasi shu zahoti hamyonga qaytadi (34 ijaraning hammasida 0.044; ehtiyot uchun 0.040 deb olinadi) */
  const gasTon = () => Math.max(0, setting('marketapp_gas_mton', 100) - Math.max(0, setting('marketapp_gas_back', 40))) / 1000;
  /** Marketapp narsasining haqiqiy tannarxi (so'm): TON narxi + gaz, hozirgi kursda, 2% zaxira bilan. Kurs hali noma'lum bo'lsa 0 */
  const maCost = (meta: string | null | undefined, days: number, gas = true): number => {
    const rate = Number(textSetting('ton_cost_som')) || 0, nano = Number((String(meta).match(/"nano_per_day":"?(\d+)/) || [])[1]) || 0;
    return rate > 0 && nano > 0 ? Math.ceil((nano * days / 1e9 + (gas ? gasTon() : 0)) * rate * 1.02) : 0;
  };
  function quote(userId: number, listingId: number, days: number, short = false) {
    const l = get<Listing>('SELECT * FROM listings WHERE id=?', listingId);
    if (!l || l.status === 'hidden') throw new AppError('E\'lon topilmadi', 404);
    const f = fees();
    const useShort = false; // 10 daqiqalik qisqa ijara olib tashlangan (short parametri e'tiborga olinmaydi)
    const maxDays = maxDaysFor(userId, l); // narx pog'onasi: 7/14/31; obunali/birinchi buyurtma — 31 kun; 10 daqiqalik qisqa ijara faqat 'other'
    const tm = useShort ? f.shortMinutes : testMinutes(l.meta);
    if (tm) days = 1;
    days = Math.floor(Number(days));
    if (!Number.isFinite(days) || days < Math.min(l.min_days, maxDays) || days > maxDays) throw new AppError(`Muddat ${l.min_days}–${maxDays} kun bo'lishi kerak`);
    // Marketapp'ning o'z xizmat haqi (har ijaraga bir marta): u ham tannarx hisoblanadi, ustama foiz uning ustiga ham qo'yiladi
    const maFee = !useShort && !tm && /"marketapp"/.test(String(l.meta)) ? Math.max(0, setting('marketapp_fee', 0)) + Math.max(0, setting('marketapp_gas_som', 0)) : 0; // + gaz (TON → so'm, avtomatik)
    const maKind = (String(l.meta).match(/"kind":"(\w+)"/) || [])[1], maKindPct = maKind ? setting(`marketapp_markup_${maKind}`, -1) : -1;
    const maNormal = Math.max(0, maKindPct >= 0 ? maKindPct : setting('marketapp_markup', 25));
    const isMa = /"marketapp"/.test(String(l.meta));
    const exact = (() => { try { return Number(JSON.parse(l.meta).exact) || 0; } catch { return 0; } })();
    // Pro: past foiz (gaz/tannarx o'zgarmaydi), aniq kunlik narx va xizmat haqiga 50% chegirma
    const price = (pro: boolean) => {
      const pct = pro ? Math.min(maNormal, subRentPct()) : maNormal;
      const base = l.price_per_day * days;
      const daysSom = isMa && pro ? Math.ceil((exact > 0 ? Math.min(base, exact * days) : base) * (100 + pct) / (100 + maNormal)) : base;
      const extra = maFee > 0 ? Math.ceil(maFee * (1 + pct / 100)) : 0;
      const up = (n: number) => botStock(l) ? regional(userId, n, 1, dear(l)) : n; // kunlik narx × kun aniq chiqsin
      return { extra, rent: useShort ? f.shortPrice : Math.max(maCost(l.meta, days), extra === 0 && daysSom === base ? up(l.price_per_day) * days : up(daysSom + extra)), fee: pro ? Math.round(f.serviceFee / 2) : f.serviceFee };
    };
    const sub = isSub(userId), { extra, rent, fee } = price(sub);
    const deposit = listingDeposit(l.meta);
    const total = rent + fee + deposit;
    const asPro = price(true), proTotal = asPro.rent + asPro.fee + deposit;
    const pro_total = !sub && setting('hide_pro', 0) !== 1 && proTotal < total ? proTotal : 0; // «Pro bilan» ko'rsatish uchun
    const plain = sub ? price(false) : null, plainTotal = plain ? plain.rent + plain.fee + deposit : 0, full_total = plainTotal > total ? plainTotal : 0; // Pro'siz necha so'm bo'lardi
    const balance = user(userId)?.balance ?? 0;
    return { listing_id: l.id, minutes: tm, short: useShort, days, price_per_day: botStock(l) ? regional(userId, l.price_per_day, 1, dear(l)) : l.price_per_day, extra, rent, fee, fee_full: f.serviceFee, deposit, total, pro_total, full_total, balance, shortfall: Math.max(0, total - balance), available: l.status === 'active' };
  }

  /** Bozor kartochkasi uchun: Pro bilan shu narsani 30 kunga (yoki ruxsat etilgan eng ko'p muddatga) olganda necha so'm tejaladi */
  function proSave(userId: number, l: Listing): { save: number; days: number; total: number; won: number } {
    const mx = maxDaysFor(userId, l), days = Math.max(Math.min(l.min_days, mx), Math.min(30, mx));
    try { const q = quote(userId, l.id, days); return { save: q.pro_total ? q.total - q.pro_total : 0, days, total: q.pro_total, won: q.full_total ? q.full_total - q.total : 0 }; } catch { return { save: 0, days, total: 0, won: 0 }; }
  }

  // ---------- rentals ----------
  function rent(renterId: number, listingId: number, days: number, short = false, allowDebt = false): Rental {
    return tx(db, () => {
      const u = user(renterId);
      if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      const q = quote(renterId, listingId, days, short), sub = isSub(renterId);
      const off = Math.min(takeOff(renterId), q.rent + q.fee), feeOff = Math.min(off, q.fee); // avval xizmat haqidan, keyin ijaradan
      if (off > 0) { q.fee -= feeOff; q.rent -= off - feeOff; q.total -= off; q.shortfall = Math.max(0, q.total - q.balance); }
      const l = get<Listing>('SELECT * FROM listings WHERE id=?', listingId)!;
      if (l.status !== 'active') throw new AppError('Bu e\'lon hozir ijarada');
      if (l.owner_id === renterId && !config.adminIds.includes(renterId)) throw new AppError('O\'z e\'loningizni ijaraga ololmaysiz');
      if (q.shortfall > 0 && !allowDebt) throw new AppError(`Balans yetmaydi: ${q.shortfall} so'm kerak`, 402);
      const last = get<{ kind: string; amount: number; created_at: number }>('SELECT kind,amount,created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 1', renterId);
      const free = last?.kind === 'bonus' && last.amount === q.total && now() - last.created_at < 5; // sovg'a: pul yechilmaydi
      const dep = free ? 0 : q.deposit; // sovg'ada mijoz garov to'lamagan: tugaganda unga garov puli «qaytmasin»
      const r = run('INSERT INTO rentals(listing_id,renter_id,owner_id,days,rent,fee,total,status,created_at,minutes,deposit) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
        l.id, renterId, l.owner_id, q.days, q.rent, q.fee, q.total, 'pending', now(), q.short ? q.minutes : 0, dep);
      const id = Number(r.lastInsertRowid);
      if (!free) proMiss(`r${id}`, renterId, q.pro_total ? q.total - q.pro_total : q.full_total ? q.full_total - q.total : 0);
      ledger(renterId, -q.total, 'rent_hold', id, `Ijara #${id}: ${l.title}`);
      const paid = free ? `🎁 «${l.title}» sizga bepul (ijara #${id}).` : `💳 «${l.title}» ijarasi (#${id}): balansdan ${som(q.total)} yechildi. ${left(renterId)}`;
      run("UPDATE listings SET status='rented' WHERE id=?", l.id);
      const auto = (() => { try { return !!JSON.parse(l.meta).auto; } catch { return false; } })();
      if (dep > 0) notify(renterId, `ℹ️ Ushbu ijarada ${q.deposit} so'm garov ham olindi: narsani vaqtida qaytarsangiz, u sizga qaytariladi.`);
      notify(renterId, auto ? `${paid}\n\nEndi ilovada «Ijaralar» bo'limini oching va «Ulash» qadamini bajaring.` : paid);
      if (auto) { /* o'zi topshiriladi */ }
      else if (heldByBot(l.meta)) for (const a of config.adminIds) notify(a, `🔔 Yangi ijara #${id}: «${l.title}» (bot hamyonida turibdi). Uni ijarachiga qo'lda topshiring va panelda «Topshirildi» ni bosing.`);
      else if (/"marketapp"/.test(String(l.meta))) notify(l.owner_id, `🔔 Yangi ijara #${id}: «${l.title}» ${q.days} kunga, ${sub ? 'Pro' : 'oddiy'} mijoz, ${som(q.total)}. Bot o'zi topshiradi, siz hech narsa qilmang. Muammo chiqsa, alohida yozadi.`);
      else notify(l.owner_id, `🔔 Yangi ijara #${id}: «${l.title}» ${q.short ? q.minutes + ' daqiqaga' : q.days + ' kunga'}. Egasi sifatida uni ijarachiga topshiring va ilovada "Topshirdim" tugmasini bosing (${config.deliveryTimeoutHours} soat ichida).`);
      return get<Rental>('SELECT * FROM rentals WHERE id=?', id)!;
    });
  }

  const heldByBot = (meta: string | null | undefined): boolean => { try { const m = JSON.parse(meta || '{}'); return !!m.nft_address && !m.auto; } catch { return false; } };

  function loadRental(id: number): Rental {
    const r = get<Rental>('SELECT * FROM rentals WHERE id=?', id);
    if (!r) throw new AppError('Ijara topilmadi', 404);
    return r;
  }

  /** Owner (or admin) confirms the item was handed over: the rental clock starts. */
  function confirmDelivered(rentalId: number, actorId: number | 'admin'): Rental {
    return tx(db, () => {
      const r = loadRental(rentalId);
      if (actorId !== 'admin' && r.owner_id !== actorId) throw new AppError('Ruxsat yo\'q', 403);
      if (r.status !== 'pending') throw new AppError('Ijara holati mos emas');
      const t = now();
      const tm = (r as any).minutes || testMinutes(get<Listing>('SELECT meta FROM listings WHERE id=?', r.listing_id)?.meta);
      run("UPDATE rentals SET status='active', starts_at=?, ends_at=? WHERE id=?", t, t + (tm ? tm * 60 : r.days * DAY), r.id);
      notify(r.renter_id, `✅ Ijara #${r.id} boshlandi. Muddat: ${tm ? tm + ' daqiqa' : r.days + ' kun'}.`);
      proHit(`r${r.id}`);
      // Referal: do'stning BIRINCHI haqiqiy (pulli) ijarasi boshlanganda, ijara summasining foizi. Har yangi do'st alohida bonus beradi.
      const ru = user(r.renter_id);
      if (ru?.referrer_id && !ru.referral_paid && setting(`coin_rental_${r.id}`, 0) !== 1) {
        run('UPDATE users SET referral_paid=1 WHERE id=?', r.renter_id);
        const f = fees(), k = isSub(ru.referrer_id) ? 2 : 1, maC = setting(`ma_cost_${r.id}`, 0), bonus = Math.min(Math.floor(r.rent * f.referralPct * k / 100), f.referralMax * k, maC > 0 ? Math.max(0, Math.floor((r.rent + r.fee - maC) / 2)) : Infinity); // obunali taklif qiluvchiga ×2
        if (bonus > 0) { ledger(ru.referrer_id, bonus, 'referral', r.id, `Referal bonusi: ${ru.first_name}`); notify(ru.referrer_id, `🎉 Taklif qilgan do'stingiz birinchi ijarasini boshladi. Balansingizga ${bonus} so'm (${f.referralPct}%) qo'shildi.`); }
      }
      return loadRental(r.id);
    });
  }

  /** Owner (or admin) confirms the item came back: payout to owner. */
  function confirmReturned(rentalId: number, actorId: number | 'admin'): Rental {
    return tx(db, () => {
      const r = loadRental(rentalId);
      if (actorId !== 'admin' && r.owner_id !== actorId) throw new AppError('Ruxsat yo\'q', 403);
      if (r.status !== 'active' && r.status !== 'ended') throw new AppError('Ijara holati mos emas');
      const payout = split(r.rent, r.owner_id).owner;
      ledger(r.owner_id, payout, 'rent_payout', r.id, `Ijara #${r.id} daromadi`);
      if (r.deposit > 0) ledger(r.renter_id, r.deposit, 'deposit_refund', r.id, `Ijara #${r.id}: garov qaytarildi`);
      run("UPDATE rentals SET status='returned', closed_at=? WHERE id=?", now(), r.id);
      run("UPDATE listings SET status='active' WHERE id=? AND status='rented'", r.listing_id);
      notify(r.owner_id, `💰 Ijara #${r.id} yopildi. Balansingizga ${payout} so'm qo'shildi.`);
      notify(r.renter_id, `Ijara #${r.id} yakunlandi. Rahmat!${r.deposit > 0 ? ` Garov (${r.deposit} so'm) balansingizga qaytarildi.` : ''}`);
      return loadRental(r.id);
    });
  }

  /** Admin-only: the item was NOT returned. Owner keeps the normal payout plus the whole deposit; the renter gets nothing back. Used to resolve a dispute. */
  function forfeitDeposit(rentalId: number, actorId: 'admin'): Rental {
    return tx(db, () => {
      const r = loadRental(rentalId);
      if (r.status !== 'active' && r.status !== 'ended') throw new AppError('Ijara holati mos emas');
      if (r.deposit <= 0) throw new AppError('Bu ijarada garov yo\'q');
      const payout = split(r.rent, r.owner_id).owner + r.deposit;
      ledger(r.owner_id, payout, 'rent_payout', r.id, `Ijara #${r.id}: narsa qaytarilmadi, garov egasiga berildi`);
      run("UPDATE rentals SET status='returned', closed_at=? WHERE id=?", now(), r.id);
      run("UPDATE listings SET status='active' WHERE id=? AND status='rented'", r.listing_id);
      notify(r.owner_id, `⚠️ Ijara #${r.id}: narsa qaytarilmadi. Garov (${r.deposit} so'm) kompensatsiya sifatida balansingizga qo'shildi.`);
      notify(r.renter_id, `⚠️ Ijara #${r.id} bo'yicha garov (${r.deposit} so'm) qaytarilmadi: narsa o'z vaqtida qaytarilmagan.`);
      return loadRental(r.id);
    });
  }

  /** Tekin ijara belgisi. undo: bekor bo'lsa nima qaytadi («coins:15», «put:kalit» yoki «del:kalit») */
  const markFree = (rentalId: number, undo: string) => { setKey(`coin_rental_${rentalId}`, '1'); setKey(`free_undo_${rentalId}`, undo); };
  function undoFree(rentalId: number, userId: number) {
    const [how, v] = textSetting(`free_undo_${rentalId}`).split(':');
    if (how === 'coins') run('UPDATE users SET coins=coins+? WHERE id=?', Math.max(0, Number(v) || 0), userId); else if (how === 'put') setKey(v, '1'); else if (how === 'del') run('DELETE FROM settings WHERE key=?', v);
    run('DELETE FROM settings WHERE key=?', `free_undo_${rentalId}`);
  }
  /** Cancels a pending rental and refunds the renter in full. */
  function cancelRental(rentalId: number, actorId: number | 'admin', reason = ''): Rental {
    return tx(db, () => {
      const r = loadRental(rentalId);
      if (actorId !== 'admin' && r.owner_id !== actorId && r.renter_id !== actorId) throw new AppError('Ruxsat yo\'q', 403);
      if (r.status !== 'pending') throw new AppError('Faqat topshirilmagan ijarani bekor qilish mumkin');
      ledger(r.renter_id, r.total, 'rent_refund', r.id, `Ijara #${r.id} bekor qilindi ${reason}`.trim());
      const lf = setting(`later_fee_${r.id}`, 0); if (lf > 0) ledger(r.renter_id, lf, 'rent_refund', r.id, `Kechiktirish xizmati qaytarildi (#${r.id})`);
      // Tekin ijara (coin, seriya, obuna yoki konkurs sovg'asi) bekor bo'lsa pul emas, sovg'aning o'zi qaytadi
      const free = setting(`coin_rental_${r.id}`, 0) === 1; if (free) { ledger(r.renter_id, -r.total, 'bonus_undo', r.id, "Sovg'a qaytarildi"); undoFree(r.id, r.renter_id); }
      run("UPDATE rentals SET status='cancelled', closed_at=? WHERE id=?", now(), r.id);
      run("UPDATE listings SET status='active' WHERE id=? AND status='rented'", r.listing_id);
      notify(r.renter_id, (free ? `↩️ Ijara #${r.id} bekor qilindi. Sovg'angiz o'zingizga qaytdi, qayta ishlatishingiz mumkin. ${reason}` : `↩️ Ijara #${r.id} bekor qilindi. ${r.total} so'm balansingizga qaytarildi. ${reason}`).trim());
      return loadRental(r.id);
    });
  }

  /** Periodic maintenance: expire undelivered rentals, flag ended ones. Returns counts. */
  // ---------- avto uzaytirish ----------
  /** Renter yoqadi/o'chiradi. Yoqilganda uzaytirish muddati = hozirgi ijara muddati (kun). */
  function setAutoRenew(userId: number, rentalId: number, on: boolean) {
    const r = loadRental(rentalId);
    if (r.renter_id !== userId) throw new AppError('Ruxsat yo\'q', 403);
    if (r.status !== 'pending' && r.status !== 'active') throw new AppError('Bu ijarani uzaytirib bo\'lmaydi');
    if (on && ((r as any).minutes || 0) > 0) throw new AppError('Qisqa ijara uzaytirilmaydi');
    run('UPDATE rentals SET auto_renew=?, ext_days=CASE WHEN ?=1 AND ext_days=0 THEN days ELSE ext_days END WHERE id=?', on ? 1 : 0, on ? 1 : 0, rentalId);
    return loadRental(rentalId);
  }
  /** Uzaytirish narxi (hozirgi narx bo'yicha, garovsiz) */
  function renewQuote(rentalId: number) {
    const r = loadRental(rentalId), l = get<Listing>('SELECT * FROM listings WHERE id=?', r.listing_id);
    const want = Math.max(1, (r as any).ext_days || r.days); // asl tanlangan muddat (obuna qaytsa — shunga qaytadi)
    let days = want;
    if (l) { const mx = maxDaysFor(r.renter_id, l); days = Math.max(Math.min(l.min_days, mx), Math.min(want, mx)); } // obuna tugagan bo'lsa — oddiy chegara (7/14/31 kun)
    const q = quote(r.renter_id, r.listing_id, days);
    return { rental: r, days, want, rent: q.rent, fee: q.fee, total: q.rent + q.fee, balance: q.balance, shortfall: Math.max(0, q.rent + q.fee - q.balance) };
  }
  /** Uzaytirishni qo'llaydi: balansdan yechadi, ijara muddati va summalarini oshiradi */
  function applyRenewal(rentalId: number) {
    return tx(db, () => {
      const q = renewQuote(rentalId), r = q.rental;
      if (r.status !== 'active' || !(r as any).auto_renew) throw new AppError('Ijara holati mos emas');
      if (q.shortfall > 0) throw new AppError(`Balans yetmaydi: ${q.shortfall} so'm kerak`, 402);
      ledger(r.renter_id, -q.total, 'rent_hold', r.id, `Ijara #${r.id}: avto uzaytirish (${q.days} kun)`);
      run('UPDATE rentals SET days=days+?, rent=rent+?, fee=fee+?, total=total+?, ends_at=ends_at+? WHERE id=?', q.days, q.rent, q.fee, q.total, q.days * DAY, r.id);
      return { ...loadRental(r.id), days: q.days, rent: q.rent, fee: q.fee, total: q.total, say: `🔁 Ijara #${r.id} ${q.days} kunga avtomatik uzaytirildi. Balansdan ${q.total} so'm yechildi.${q.days < q.want ? `\nℹ️ Obunangiz tugagani uchun ${q.want} kun o'rniga ${q.days} kunga uzaytirildi. Obunani yoqsangiz, keyingi safar yana ${q.want} kunga uzayadi.` : ''}` }; // shu uzaytirishning o'zi
    });
  }
  /** Uzaytirish tashqarida bajarilmadi (TON aniq ketmagan): pul va muddat orqaga qaytadi */
  function undoRenewal(rentalId: number, q: { days: number; rent: number; fee: number; total: number }) {
    return tx(db, () => {
      const r = loadRental(rentalId);
      ledger(r.renter_id, q.total, 'rent_refund', r.id, `Ijara #${r.id}: uzaytirish bekor`);
      run('UPDATE rentals SET days=days-?, rent=rent-?, fee=fee-?, total=total-?, ends_at=ends_at-?, auto_renew=0 WHERE id=?', q.days, q.rent, q.fee, q.total, q.days * DAY, r.id);
      return loadRental(r.id);
    });
  }
  /** Tez orada tugaydigan, avto uzaytirish yoqilgan ijaralar */
  const renewalsDue = (t = now(), ahead = 600) => all<Rental>("SELECT * FROM rentals WHERE status='active' AND auto_renew=1 AND ends_at<=?", t + ahead);

  /** Imtiyoz: obunasi bor yoki hali hech narsa ijaraga olmagan (birinchi buyurtma) foydalanuvchi — hamma narsani 31 kungacha ola oladi */
  const isSub = (userId: number): boolean => (get<{ sub_until: number }>('SELECT sub_until FROM users WHERE id=?', userId)?.sub_until ?? 0) > now();
  /** Pro obunachilar uchun ustama foiz (foyda qismi) — haqiqiy tannarx/gaz hech qachon kamaytirilmaydi, faqat shu foiz. */
  /** Ijara uchun Pro ustamasi alohida: Stars Pro'ga juda arzon, farqini ijara qoplaydi */
  const subRentPct = () => Math.max(0, setting('sub_markup_rent', 20));
  const subMarkupPct = () => Math.max(0, setting('sub_markup_pct', 5));
  const proMarkup = (userId: number, normalPct: number) => isSub(userId) ? Math.min(Math.max(0, normalPct), subMarkupPct()) : Math.max(0, normalPct);
  /** Narx farqi: Pro'siz bo'lsa qancha tejardi, Pro bo'lsa (won) qancha tejadi. Xarid bajarilgachgina hisobga olinadi va mijozga 3 kunda bir martadan ko'p yozilmaydi */
  const proMiss = (ref: string, userId: number, save: number) => { if (save > 0 && setting('hide_pro', 0) !== 1) run('INSERT OR IGNORE INTO pro_miss(ref,user_id,save,t,won) VALUES(?,?,?,?,?)', ref, userId, Math.round(save), now(), isSub(userId) ? 1 : 0); };
  /** Oxirgi 30 kun: Pro bilan qancha tejadi, Pro'siz qancha ortiqcha to'ladi */
  const proStat = (userId: number) => { const s = (w: number) => get<{ s: number }>('SELECT COALESCE(SUM(save),0) s FROM pro_miss WHERE user_id=? AND ok=1 AND won=? AND t>?', userId, w, now() - 30 * DAY)!.s; return { won: s(1), missed: s(0) }; };
  function proHit(ref: string) {
    const m = get<any>('SELECT * FROM pro_miss WHERE ref=? AND ok=0', ref); if (!m) return;
    run('UPDATE pro_miss SET ok=1 WHERE ref=?', ref);
    if (m.won) {
      const k = `pro_won_${m.user_id}`, w = proStat(m.user_id).won; if (setting('hide_pro', 0) === 1 || w < 500 || now() - setting(k, 0) < 3 * DAY) return;
      setKey(k, String(now())); notify(m.user_id, `👑 Pro bilan shu xaridda ${som(m.save)} tejadingiz. Oxirgi 30 kunda jami: ${som(w)}.`); return;
    }
    const price = subPriceNow(), key = `pro_hint_${m.user_id}`;
    if (isSub(m.user_id) || setting('hide_pro', 0) === 1 || !(price > 0) || now() - setting(key, 0) < 3 * DAY) return;
    const s = get<any>('SELECT COUNT(*) n, SUM(save) s FROM pro_miss WHERE user_id=? AND ok=1 AND won=0 AND t>?', m.user_id, now() - 30 * DAY)!;
    if (s.s < 500) return;
    setKey(key, String(now()));
    notify(m.user_id, `💡 Pro bo'lganingizda shu xaridda ${som(m.save)} tejardingiz.${s.n > 1 ? ` Oxirgi 30 kunda jami: ${som(s.s)}.` : ''}\nPro hozir ${som(price)}, ${SUB_DAYS} kunga${s.s >= price ? ": o'zini allaqachon oqlardi" : ''}. Olish: ilova → Profil → Pro.`);
  }
  const perkOf = (userId: number): 'sub' | 'first' | null => {
    const c = bundleCtx.getStore(); if (c?.uid === userId) return c.perk;
    const u = get<{ sub_until: number }>('SELECT sub_until FROM users WHERE id=?', userId);
    if (u && u.sub_until > now()) return 'sub';
    return get<{ n: number }>("SELECT COUNT(*) n FROM rentals WHERE renter_id=? AND status!='cancelled'", userId)!.n === 0 ? 'first' : null;
  };
  /** Foydalanuvchi uchun e'londagi eng ko'p kun (imtiyozsiz): bozordagi/bot narsalari uchun narx pog'onasi, o'z username — 7 */
  const capFor = (l: Listing): number | null => botStock(l) ? tierCap(l.price_per_day) : null;
  const subInfo = (userId: number) => { const u = get<{ sub_until: number; sub_auto: number }>('SELECT sub_until, sub_auto FROM users WHERE id=?', userId); return { until: u?.sub_until ?? 0, active: (u?.sub_until ?? 0) > now(), auto: !!u?.sub_auto, price: subPriceNow() }; };
  // ---------- «Keyin to'laysiz»: ishonch darajasiga qarab qarz (balans manfiy bo'ladi). Faqat o'z (Marketapp emas) narsalar ----------
  const laterOn = () => setting('later_on', 1) === 1;
  const laterPct = () => Math.max(0, setting('later_pct', 10));
  /** Faqat BOTNING narsalaridan olingan, puli to'langan ijaralar: do'stining 1 so'mlik e'loni bilan limit ochib bo'lmaydi */
  const trustCount = (userId: number) => all<Listing>("SELECT l.* FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.renter_id=? AND r.status='returned' AND NOT EXISTS(SELECT 1 FROM settings s WHERE s.key='coin_rental_'||r.id)", userId).filter(botStock).length;
  /** Qarz limiti: kamida `later_min_rentals` ta muvaffaqiyatli tugagan ijaradan keyin, har keyingisiga `later_step` so'mdan, ko'pi bilan `later_max` */
  function creditLimit(userId: number) {
    const o = setting(`credit_${userId}`, -1); if (o >= 0) return o;
    const n = trustCount(userId), min = Math.max(1, setting('later_min_rentals', 2));
    return n < min ? 0 : Math.min(Math.max(0, setting('later_max', 30000)), Math.max(0, setting('later_step', 5000)) * (n - min + 1));
  }
  const debtOf = (userId: number) => Math.max(0, -(user(userId)?.balance ?? 0));
  const ownStock = (l: Listing) => config.adminIds.includes(l.owner_id) && !/"marketapp"/.test(String(l.meta));
  /** Muddati o'tgan qarz: oxirgi kechiktirishdan `later_grace_days` (14) kundan ko'p o'tgan va hali yopilmagan */
  const debtOverdue = (userId: number, t = now()) => debtOf(userId) > 0 && (get<{ c: number | null }>("SELECT MAX(created_at) c FROM ledger WHERE user_id=? AND kind='deferral_fee'", userId)?.c ?? t) < t - Math.max(1, setting('later_grace_days', 14)) * DAY;
  function laterQuote(userId: number, listingId: number, days: number) {
    const q = quote(userId, listingId, days), l = get<Listing>('SELECT * FROM listings WHERE id=?', listingId);
    const limit = creditLimit(userId), debt = debtOf(userId), pct = laterPct();
    if (!laterOn() || !l || !ownStock(l) || q.shortfall <= 0 || q.minutes > 0) return { ok: false as const, limit, debt, pct, why: '' };
    const fee = Math.ceil(q.shortfall * pct / 100), after = q.shortfall + fee; // shortfall allaqachon eski qarzni o'z ichiga oladi
    if (debtOverdue(userId)) return { ok: false as const, limit, debt, pct, why: "Muddati o'tgan qarzingiz bor. Avval balansni to'ldiring" };
    if (limit <= 0) return { ok: false as const, limit, debt, pct, why: `Qarz limiti ochilishi uchun kamida ${Math.max(1, setting('later_min_rentals', 2))} ta ijarani muvaffaqiyatli tugatish kerak` };
    if (after > limit) return { ok: false as const, limit, debt, pct, why: `Qarz limitingiz ${limit} so'm (qarz bilan ${after} so'm bo'lardi)` };
    return { ok: true as const, limit, debt, pct, fee, shortfall: q.shortfall, after, why: '' };
  }
  function rentLater(userId: number, listingId: number, days: number) {
    const lq = laterQuote(userId, listingId, days);
    if (!lq.ok) throw new AppError(lq.why || "Bu ijarani keyin to'lab bo'lmaydi", 402);
    tx(db, () => ledger(userId, -lq.fee!, 'deferral_fee', listingId, "Kechiktirish xizmati"));
    try {
      const rr = rent(userId, listingId, days, false, true);
      run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `later_fee_${rr.id}`, String(lq.fee));
      notify(userId, `🕒 «Keyin to'laysiz»: ijara #${rr.id} rasmiylashtirildi. Balansingiz ${-(user(userId)?.balance ?? 0) > 0 ? '−' + debtOf(userId) : 'to\'liq'} so'm. Balansni to'ldirsangiz qarz avtomatik yopiladi (kechiktirish xizmati ${lq.fee} so'm qo'shildi).`);
      return rr;
    } catch (e) { tx(db, () => ledger(userId, lq.fee!, 'refund', listingId, 'Kechiktirish xizmati bekor')); throw e; }
  }
  const creditInfo = (userId: number) => ({ limit: creditLimit(userId), debt: debtOf(userId), pct: laterPct(), on: laterOn(), trust: trustCount(userId), overdue: debtOverdue(userId) });

  // ---- Obuna sovg'asi: oyiga 1 ta username va 1 ta gift (admin belgilagan o'z e'lonlari), 5 kunga bepul ----
  const SUB_DAYS = 25, SG_DAYS = 5, SG_KEYS = { username: 'subgift_username', gift: 'subgift_gift' } as const;
  type SgKind = keyof typeof SG_KEYS;
  const sgListing = (k: SgKind) => { const id = setting(SG_KEYS[k], 0); return id > 0 ? get<Listing>("SELECT * FROM listings WHERE id=? AND status!='hidden'", id) : undefined; };
  /** Shu 25 kunlik davrda olinganmi. Obuna oldindan bir necha marta olingan bo'lsa ham har davrga bittadan */
  const sgUsed = (userId: number, k: SgKind) => { const until = get<{ sub_until: number }>('SELECT sub_until FROM users WHERE id=?', userId)?.sub_until ?? 0, P = SUB_DAYS * DAY; return setting(`sg_${k}_${userId}`, 0) >= until - Math.max(1, Math.ceil((until - now()) / P)) * P; };
  function subGifts(userId: number) {
    if (!isSub(userId)) return [];
    return (Object.keys(SG_KEYS) as SgKind[]).flatMap(k => {
      const l = sgListing(k); if (!l) return [];
      const state = sgUsed(userId, k) ? 'used' : l.status === 'active' ? 'ready' : 'busy';
      return [{ kind: k, listing_id: l.id, title: l.title, days: SG_DAYS, state, waiting: setting(`sgw_${k}_${userId}`, 0) === 1 }];
    });
  }
  function claimSubGift(userId: number, k: SgKind) {
    if (!SG_KEYS[k]) throw new AppError('Noto\'g\'ri tur');
    if (!isSub(userId)) throw new AppError('Bu faqat obunachilar uchun', 403);
    if (sgUsed(userId, k)) throw new AppError('Bu oy sovg\'angiz allaqachon olingan', 400);
    const l = sgListing(k); if (!l) throw new AppError('Hozir mavjud emas', 404);
    if (l.status !== 'active') throw new AppError('Hozir band. Bo\'shaganda xabar beramiz', 409);
    const q = quote(userId, l.id, SG_DAYS);
    tx(db, () => ledger(userId, q.total, 'bonus', l.id, 'Obuna sovg\'asi'));
    try {
      const rr = rent(userId, l.id, SG_DAYS);
      markFree(rr.id, `del:sg_${k}_${userId}`);
      run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `sg_${k}_${userId}`, String(now()));
      run('DELETE FROM settings WHERE key=?', `sgw_${k}_${userId}`);
      return rr;
    } catch (e) { tx(db, () => ledger(userId, -q.total, 'bonus_undo', l.id, 'Obuna sovg\'asi bekor')); throw e; }
  }
  function waitSubGift(userId: number, k: SgKind) {
    if (!SG_KEYS[k]) throw new AppError('Noto\'g\'ri tur');
    if (!isSub(userId)) throw new AppError('Bu faqat obunachilar uchun', 403);
    if (sgUsed(userId, k)) throw new AppError('Bu oy sovg\'angiz allaqachon olingan', 400);
    run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `sgw_${k}_${userId}`, '1');
    return subGifts(userId);
  }
  /** Narsa bo'shagach, kutayotgan obunachilarga xabar (har biriga bir marta). */
  function subGiftWaiters() {
    for (const k of Object.keys(SG_KEYS) as SgKind[]) {
      const l = sgListing(k); if (!l || l.status !== 'active') continue;
      for (const w of all<{ key: string }>('SELECT key FROM settings WHERE key LIKE ?', `sgw_${k}_%`)) {
        const uid = Number(w.key.split('_')[2]); run('DELETE FROM settings WHERE key=?', w.key);
        if (isSub(uid) && !sgUsed(uid, k)) notify(uid, `🎁 «${l.title}» bo'shadi! Ilovada Profil → Obuna bo'limidan ${SG_DAYS} kunga bepul oling (kim oldin olsa o'sha oladi).`);
      }
    }
  }

  /** Obuna sotib olish yoki uzaytirish: 25 kun, balansdan yechiladi */
  /** Hozirgi obuna narxi: agar vaqtinchalik aksiya (sub_promo_price/sub_promo_until) faol bo'lsa — shu, aks holda oddiy sub_price */
  const subPriceNow = () => {
    const promo = setting('sub_promo_price', 0), until = setting('sub_promo_until', 0);
    return promo > 0 && now() < until ? Math.max(0, promo) : Math.max(0, setting('sub_price', 15000));
  };
  function buySub(userId: number) {
    return tx(db, () => {
      const u = user(userId); if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      const price = subPriceNow();
      if (!(price > 0)) throw new AppError('Obuna hozir mavjud emas', 503);
      if (u.balance < price) throw new AppError(`Balans yetmaydi: ${price - u.balance} so'm kerak`, 402);
      const cur = get<{ sub_until: number }>('SELECT sub_until FROM users WHERE id=?', userId)!.sub_until, base = Math.max(now(), cur);
      ledger(userId, -price, 'subscription', null, `Obuna: ${SUB_DAYS} kun`);
      run('UPDATE users SET sub_until=?, sub_auto=1 WHERE id=?', base + SUB_DAYS * DAY, userId);
      notify(userId, `⭐ Obuna faollashdi, balansdan ${som(price)} yechildi: ${new Date((base + SUB_DAYS * DAY) * 1000).toISOString().slice(0, 10)} gacha. Hamma narsa 31 kungacha, xizmat haqi −50%, coin ×2 va oyiga 2 ta bepul narsa (Obuna oynasida).`);
      return subInfo(userId);
    });
  }
  const setSubAuto = (userId: number, on: boolean) => { run('UPDATE users SET sub_auto=? WHERE id=?', on ? 1 : 0, userId); return subInfo(userId); };
  const subRenewalsDue = (t = now(), ahead = 3600) => all<{ id: number; sub_until: number }>('SELECT id, sub_until FROM users WHERE sub_auto=1 AND sub_until>0 AND sub_until<=?', t + ahead);

  /** Kunlik narxga qarab eng ko'p muddat: ≤500 so'm — 7 kun, ≤1000 — 14 kun, undan qimmati — 31 kun (faqat botning o'z/Marketapp narsalari) */
  const tierCap = (price: number) => (price <= 500 ? 7 : price <= 1000 ? 14 : 31);
  const botStock = (l: Listing) => /"marketapp"/.test(String(l.meta)) || config.adminIds.includes(l.owner_id);
  function fixDays() {
    run('UPDATE listings SET min_days=max_days WHERE min_days>max_days');
    // Bir marta: ilgari o'z username'lar majburan 7 kun qilib yozilgan edi, endi ular ham narx pog'onasida
    if (!config.adminIds.length) return; const own = `owner_id IN (${config.adminIds.map(Number).join(',')}) AND meta NOT LIKE '%"marketapp"%'`;
    if (!setting('own_un_31', 0)) {
      run(`UPDATE listings SET max_days=31 WHERE kind='username' AND max_days=7 AND ${own}`); setKey('own_un_31', '1');
    }
    // Ega so'radi: @rais_toga hammaga (Pro'ga ham) ko'pi bilan 7 kun. Bir marta yoziladi, keyin e'londagi «Max kun» bilan o'zgaradi
    if (!setting('rais_7', 0) && run(`UPDATE listings SET max_days=7, min_days=MIN(min_days,7) WHERE LOWER(LTRIM(title,'@'))='rais_toga' AND ${own}`).changes > 0) setKey('rais_7', '1');
  }
  function sweep(t = now()) {
    let cancelled = 0, ended = 0;
    fixDays();
    try { payPrizes(t); } catch (e) { console.error('prizes', e); }
    try { payNy(t); } catch (e) { console.error('ny', e); }
    const stale = all<Rental>("SELECT * FROM rentals WHERE status='pending' AND created_at<?", t - config.deliveryTimeoutHours * 3600);
    for (const r of stale) {
      if (setting(`ma_try_${r.id}`, 0) >= 1) { // TON ketgan bo'lishi mumkin: pul o'zi qaytmaydi, admin hal qiladi (bir marta xabar)
        if (setting(`ma_try_${r.id}`, 0) === 1) { setKey(`ma_try_${r.id}`, '2'); for (const a of config.adminIds) notify(a, `🚨 Ijara #${r.id} hali topshirilmagan, TON esa ketgan bo'lishi mumkin. Hamyonni tekshiring: ketgan bo'lsa narsani berib «Berdim» bosing, ketmagan bo'lsa bekor qiling (pul mijozga qaytadi).`); }
        continue;
      }
      try { cancelRental(r.id, 'admin', '(topshirilmadi)'); cancelled++; } catch { /* already handled */ } }
    const due = all<Rental & { lmeta: string | null }>(
      `SELECT r.*, l.meta AS lmeta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.ends_at<=? AND (r.status='active' OR (r.status='ended' AND l.meta LIKE '%"marketapp"%'))`, t); // oldin «Qaytdi» kutib qolgan Marketapp ijaralari ham yopiladi
    const endedIds: number[] = [];
    for (const r of due) {
      const auto = (() => { try { return !!JSON.parse(r.lmeta || '{}').auto; } catch { return false; } })();
      if (/"marketapp"/.test(String(r.lmeta))) {
        // Marketapp narsasi muddat tugashi bilan o'zi qaytadi: ega hech narsa bosmaydi. Bozorga esa keyingi sinxron uni Marketapp'da bo'sh ko'rgandagina (yangi narx bilan) chiqadi
        try {
          confirmReturned(r.id, 'admin'); endedIds.push(r.id); ended++;
          run("UPDATE listings SET status='hidden', meta=json_set(meta,'$.marketapp.gone',1) WHERE id=? AND status='active'", r.listing_id);
        } catch (e) { console.error('marketapp ijara yopish', r.id, (e as Error).message); }
        continue;
      }
      if (auto) {
        // Fragment-ulangan (username) ijaralar: fizik qaytarish yo'q, shuning uchun egasi tasdig'ini kutmasdan
        // darhol hisob-kitob qilib, e'lonni qaytadan sotuvga chiqaramiz (kimdir olguncha eski ijarachi foydalanishda davom etadi).
        try { confirmReturned(r.id, 'admin'); endedIds.push(r.id); ended++; } catch { /* allaqachon yopilgan */ }
        continue;
      }
      run("UPDATE rentals SET status='ended' WHERE id=?", r.id);
      endedIds.push(r.id);
      notify(r.owner_id, `⏰ Ijara #${r.id} muddati tugadi. Narsani qaytarib oling va ilovada "Qaytib oldim" ni bosing.`);
      notify(r.renter_id, `⏰ Ijara #${r.id} muddati tugadi. Iltimos, narsani egasiga qaytaring.`);
      ended++;
    }
    return { cancelled, ended, endedIds };
  }

  /** Muddat tugashiga 1 kun qolganda 3 mahal eslatma: ertalab 09:00, kunduzi 14:00, kechqurun 20:00 (Toshkent). Ijara va obuna uchun. */
  function expiryReminders(t = now()) {
    const TZ = 5 * 3600, day0 = Math.floor((t + TZ) / DAY) * DAY - TZ;
    const slots = [-1, 0].flatMap(d => [[9, '🌅 Ertalab'], [14, '☀️ Kunduzi'], [20, '🌙 Kechqurun']].map(([h, nm]) => ({ ts: day0 + d * DAY + (h as number) * 3600, nm: nm as string }))).filter(x => x.ts <= t && t - x.ts < 3 * 3600);
    if (!slots.length) return 0;
    const mark = (key: string) => { if (setting(key, 0) === 1) return false; run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, '1'); return true; };
    const left = (end: number) => { const h = Math.max(1, Math.round((end - t) / 3600)); return h >= 24 ? '1 kun' : `~${h} soat`; };
    const hhmm = (end: number) => new Date((end + TZ) * 1000).toISOString().slice(11, 16);
    let n = 0;
    for (const sl of slots) {
      const rs = all<{ id: number; renter_id: number; ends_at: number; auto_renew: number; title: string }>(
        "SELECT r.id, r.renter_id, r.ends_at, r.auto_renew, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.status='active' AND r.ends_at>? AND r.ends_at<=? AND r.ends_at-?<=?", t, sl.ts + DAY, sl.ts, DAY);
      for (const r of rs) {
        if (r.ends_at - sl.ts > DAY || !mark(`rem_${r.id}_${sl.ts}`)) continue;
        notify(r.renter_id, `${sl.nm}: ⏰ «${r.title}» ijarasi tugashiga ${left(r.ends_at)} qoldi (${hhmm(r.ends_at)} da).\n${r.auto_renew ? '🔁 Avto uzaytirish yoqilgan — balansda pul bo\'lsin.' : 'Davom ettirish uchun: ilova → Ijaralar → «🔁 Avto uzaytirish» ni yoqing yoki qayta ijaraga oling.'}`);
        n++;
      }
      if (sl.nm.includes('Kunduzi')) for (const d of all<{ id: number; balance: number }>('SELECT id, balance FROM users WHERE balance<0')) {
        if (!mark(`rem_debt_${d.id}_${sl.ts}`)) continue;
        notify(d.id, `☀️ Qarzingiz: ${-d.balance} so'm («Keyin to'laysiz»). Balansni to'ldirsangiz avtomatik yopiladi. Uzoq to'lanmasa, yangi ijara yopiladi.`); n++;
      }
      const us = all<{ id: number; sub_until: number; sub_auto: number; balance: number }>('SELECT id, sub_until, sub_auto, balance FROM users WHERE sub_until>? AND sub_until<=?', t, sl.ts + DAY);
      for (const u of us) {
        if (u.sub_until - sl.ts > DAY) continue;
        const price = subPriceNow();
        if (u.sub_auto && u.balance >= price) continue; // avto yangilanadi, ogohlantirish shart emas
        if (!mark(`rem_sub_${u.id}_${sl.ts}`)) continue;
        notify(u.id, `${sl.nm}: ⭐ Obunangiz tugashiga ${left(u.sub_until)} qoldi (${hhmm(u.sub_until)} da).\n${u.sub_auto ? `Avto yangilash uchun balansda ${price} so'm kerak (hozir ${u.balance}). Balansni to'ldiring.` : 'Uzaytirish: Profil → Obuna.'}`);
        n++;
      }
    }
    return n;
  }

  const rentalsOf = (userId: number, role: 'renter' | 'owner') =>
    all<Rental & { title: string; kind: string; image_url: string | null; other_name: string }>(
      `SELECT r.*, l.title, l.kind, l.image_url, l.meta AS lmeta, u.first_name AS other_name FROM rentals r
       JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=${role === 'renter' ? 'r.owner_id' : 'r.renter_id'}
       WHERE r.${role}_id=?${role === 'owner' ? " AND l.meta NOT LIKE '%\"marketapp\"%'" : ''} ORDER BY r.id DESC LIMIT 100`, userId);

  // ---------- top ----------
  /** Reytinglarda egasi (admin) qatnashmaydi: o'z sinovlari mijoz o'rnini va sovrinini olmasin */
  const noAdm = () => `u.id NOT IN (${config.adminIds.map(Number).join(',') || '0'})`;
  function top(period: 'week' | 'month', userId?: number) {
    const since = now() - (period === 'week' ? 7 : 30) * DAY;
    const rows = all<{ id: number; first_name: string; username: string | null; photo_url: string | null; pro: number; spent: number; cnt: number }>(
      `SELECT u.id,u.first_name,u.username,u.photo_url,(u.sub_until>${now()}) AS pro,SUM(r.total) AS spent,COUNT(*) AS cnt FROM rentals r JOIN users u ON u.id=r.renter_id
       WHERE r.status!='cancelled' AND r.created_at>=? AND ${noAdm()} GROUP BY u.id ORDER BY spent DESC LIMIT 10`, since);
    const me = userId ? rows.findIndex(r => r.id === userId) : -1;
    const tenth = rows.length >= 10 ? rows[9].spent : 0;
    return { rows: rows.map((r, i) => ({ rank: i + 1, ...r })), me: me >= 0 ? me + 1 : null, needToEnter: me >= 0 ? 0 : tenth + 1 };
  }

  // ---------- weekly contest (Mon 00:00 Tashkent -> next Mon): points = so'm spent on rentals ----------
  const TZ = 5 * 3600;
  const weekStart = (t: number) => { const l = t + TZ; const d = Math.floor(l / DAY); const dow = (d + 3) % 7; /* 0 = Monday */ return (d - dow) * DAY - TZ; };
  type Period = 'week' | 'month';
  const clampW = (v: number) => Math.min(10, Math.max(1, Math.round(v) || 5));
  const prizeCfg = (period: Period = 'week') => period === 'month'
    ? { pool: setting('prize_pool_month', 100000), winners: clampW(setting('prize_winners_month', 3)), min: setting('prize_min_month', 150000) }
    : { pool: setting('prize_pool', 50000), winners: clampW(setting('prize_winners', 3)), min: setting('prize_min', 70000) };
  /** O'rin bo'yicha ulush: 1-o'rin eng ko'p (n, n-1, ... 1 ulushlar nisbatida) */
  const prizeShares = (n: number, pool: number) => { const tot = (n * (n + 1)) / 2; return Array.from({ length: n }, (_, i) => Math.floor(pool * (n - i) / tot)); };
  /** Davr chegaralari (Toshkent vaqti): hafta — dushanbadan, oy — 1-sanadan */
  const monthStart = (t: number, add = 0) => { const d = new Date((t + TZ) * 1000); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + add, 1) / 1000 - TZ; };
  const bounds = (period: Period, t: number) => period === 'month' ? { start: monthStart(t), end: monthStart(t, 1), prevStart: monthStart(t, -1) } : { start: weekStart(t), end: weekStart(t) + 7 * DAY, prevStart: weekStart(t) - 7 * DAY };
  /** Ball = ijara + xizmat haqi (garovsiz). Tekin (coin/sovg'a) ijara 0. Odamlar e'lonida faqat botga qolgan qism:
   *  aks holda do'stining e'lonini olib, pulining katta qismini qaytarib olib ball yig'ish mumkin edi. */
  const ptsSql = () => { const f = fees(), pct = Math.min(f.p2pPct, f.p2pPctPro), adm = config.adminIds.map(Number).join(',');
    return `CASE WHEN EXISTS(SELECT 1 FROM settings s WHERE s.key='coin_rental_'||r.id) THEN 0 ${adm ? `WHEN l.owner_id NOT IN (${adm}) AND l.meta NOT LIKE '%"marketapp"%' THEN r.fee + CAST(r.rent*${pct}/100 AS INTEGER)` : ''} ELSE r.rent+r.fee END`; };
  /** delivered=true: mukofot berishda faqat topshirilgan ijaralar (keyin bekor qilib pulni qaytarib bo'lmaydiganlari) */
  const weekScores = (from: number, to: number, delivered = false) => all<{ id: number; first_name: string; username: string | null; photo_url: string | null; pro: number; spent: number; cnt: number }>(
    `SELECT u.id,u.first_name,u.username,u.photo_url,(u.sub_until>${now()}) AS pro,SUM(${ptsSql()}) AS spent,COUNT(*) AS cnt FROM rentals r JOIN users u ON u.id=r.renter_id JOIN listings l ON l.id=r.listing_id
     WHERE r.status ${delivered ? "IN ('active','ended','returned')" : "!='cancelled'"} AND r.created_at>=? AND r.created_at<? AND ${noAdm()} GROUP BY u.id HAVING spent>0 ORDER BY spent DESC, MIN(r.created_at) ASC`, from, to);
  function contest(userId?: number, t = now(), period: Period = 'week') {
    const { start, end } = bounds(period, t), c = prizeCfg(period);
    // Reytingda Stars/Premium va boshqa xaridlar ham ko'rinadi, SOVRIN esa faqat ijara balliga qarab (payPeriod bilan bir xil): Stars ustamasi sovrinni qoplamaydi
    const rent = weekScores(start, end), adm = config.adminIds.map(Number).join(',') || '0';
    const shares = prizeShares(c.winners, c.pool);
    const won = new Map(rent.slice(0, c.winners).map((r, i) => [r.id, r.spent >= c.min ? shares[i] : 0]));
    const by = new Map(rent.map(r => [r.id, { ...r, rent: r.spent }]));
    for (const o of all<(typeof rent)[number]>(`SELECT u.id,u.first_name,u.username,u.photo_url,(u.sub_until>${now()}) AS pro,SUM(o.price) AS spent,COUNT(*) AS cnt FROM orders o JOIN users u ON u.id=o.user_id
      WHERE o.status IN ('done','pending') AND o.created_at>=? AND o.created_at<? AND u.banned=0 AND u.id NOT IN (${adm}) GROUP BY u.id HAVING spent>0`, start, end)) {
      const r = by.get(o.id); if (r) { r.spent += o.spent; r.cnt += o.cnt; } else by.set(o.id, { ...o, rent: 0 });
    }
    const all_ = [...by.values()].sort((a, b) => b.spent - a.spent);
    const rows = all_.slice(0, 10).map((r, i) => ({ rank: i + 1, ...r, prize: won.get(r.id) ?? 0 }));
    const idx = userId ? all_.findIndex(r => r.id === userId) : -1;
    const mine = idx >= 0 ? { rank: idx + 1, points: all_[idx].spent, rent: all_[idx].rent, prize: won.get(all_[idx].id) ?? 0 } : null;
    return { period, secondsLeft: end - t, pool: c.pool, winners: c.winners, min: c.min, shares, participants: all_.length, rows, me: mine, need: Math.max(0, c.min - (mine?.rent ?? 0)) };
  }
  /** O'tgan hafta/oy mukofotlarini bir marta beradi (birinchi ishga tushishda faqat yozib qo'yadi — orqaga qarab berilmaydi). */
  function payPrizes(t = now(), period: Period = 'week'): { id: number; amount: number }[] {
    if (period === 'week') { const r = payPeriod(t, 'week'); try { payPeriod(t, 'month'); } catch (e) { console.error('prizes month', e); } return r; }
    return payPeriod(t, period);
  }
  function payPeriod(t: number, period: Period) {
    const { start: cur, prevStart: prev } = bounds(period, t), c = prizeCfg(period), key = period === 'week' ? 'prize_paid_week' : 'prize_paid_month', nm = period === 'week' ? 'Haftalik' : 'Oylik';
    const done = get<{ value: string }>('SELECT value FROM settings WHERE key=?', key);
    const save = () => run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(prev));
    if (!done) { save(); return []; }
    if (Number(done.value) >= prev) return [];
    const paid: { id: number; amount: number }[] = [];
    tx(db, () => {
      save();
      if (c.pool <= 0) return;
      const shares = prizeShares(c.winners, c.pool);
      weekScores(prev, cur, true).slice(0, c.winners).forEach((r, i) => {
        if (r.spent < c.min || shares[i] <= 0) return;
        ledger(r.id, shares[i], 'prize', prev, `${nm} reyting: ${i + 1}-o'rin mukofoti`);
        paid.push({ id: r.id, amount: shares[i] });
        notify(r.id, `🏆 ${nm} reytingda ijara bo'yicha ${i + 1}-o'rin! Balansingizga ${shares[i]} so'm mukofot qo'shildi.`);
      });
    });
    if (paid.length) for (const a of config.adminIds) notify(a, `🏆 ${nm} mukofotlar berildi: ${paid.length} ta g'olib, jami ${paid.reduce((x, y) => x + y.amount, 0)} so'm.`);
    return paid;
  }

  // ---------- Yangi yil konkursi: 23-31 dekabr (Toshkent). 1-3 o'rin balansga pul, keyingilari 30 kunlik bepul gift ----------
  const NY_START = Date.UTC(2026, 11, 22, 19) / 1000, NY_END = Date.UTC(2026, 11, 31, 19) / 1000;
  const setKey = (k: string, v: string) => run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
  const nyCfg = () => ({ on: setting('ny_on', 0) === 1, cash: [setting('ny_p1', 130000), setting('ny_p2', 70000), setting('ny_p3', 50000)], gifts: Math.min(20, setting('ny_gifts', 10)), mins: [setting('ny_min1', 130000), setting('ny_min2', 100000), setting('ny_min3', 90000)], join: setting('ny_join', 500), joinMax: setting('ny_join_max', 20), minGift: setting('ny_min_gift', 20000), giftMax: setting('ny_gift_max', 400), starsPct: Math.min(100, setting('ny_stars_pct', 100)), friend: setting('ny_friend', 5000), friendMin: setting('ny_friend_min', 5000) });
  let nyClaiming = 0;
  const nyVoucher = (userId: number) => nyClaiming === userId || setting(`ny_gift_${userId}`, 0) === 1;
  const nyVisible = (t = now()) => nyCfg().on && t < NY_END + 7 * DAY;
  /** Ball = ijara (weekScores qoidasi) + Stars/Premium/sovg'a xaridining foizi + chaqirgan do'stlar.
   *  Do'st faqat konkurs paytida kelgan va O'ZI friendMin ball to'plagan bo'lsa sanaladi: bo'sh soxta akkaunt foyda bermaydi. Adminlar qatnashmaydi. */
  function nyScores(final: boolean) {
    const c = nyCfg(), adm = config.adminIds.map(Number).join(',') || '0', rent = new Map(weekScores(NY_START, NY_END, final).map(r => [r.id, r.spent]));
    const shop = new Map(all<{ id: number; s: number }>(`SELECT user_id AS id, CAST(SUM(price)*${c.starsPct}/100 AS INTEGER) AS s FROM orders WHERE status ${final ? "='done'" : "IN ('done','pending')"} AND created_at>=? AND created_at<? GROUP BY user_id`, NY_START, NY_END).map(r => [r.id, r.s]));
    const own = (id: number) => (rent.get(id) ?? 0) + (shop.get(id) ?? 0), friends = new Map<number, number>(), joined = new Map<number, number>();
    for (const f of all<{ id: number; ref: number }>('SELECT id, referrer_id AS ref FROM users WHERE referrer_id IS NOT NULL AND banned=0 AND created_at>=? AND created_at<?', NY_START, NY_END)) if (own(f.id) >= Math.max(1, c.friendMin)) friends.set(f.ref, (friends.get(f.ref) ?? 0) + 1);
      else if (setting(`ny_sub_${f.id}`, 0) === 1) joined.set(f.ref, Math.min(c.joinMax, (joined.get(f.ref) ?? 0) + 1));
    const ids = [...new Set([...rent.keys(), ...shop.keys(), ...friends.keys(), ...joined.keys()])];
    if (!ids.length) return [];
    return all<{ id: number; first_name: string; username: string | null; photo_url: string | null; pro: number }>(`SELECT id,first_name,username,photo_url,(sub_until>${now()}) AS pro FROM users WHERE banned=0 AND id IN (${ids.map(Number).join(',')}) AND id NOT IN (${adm})`)
      .map(u => ({ ...u, rent: rent.get(u.id) ?? 0, shop: shop.get(u.id) ?? 0, friends: friends.get(u.id) ?? 0, joined: joined.get(u.id) ?? 0, own: own(u.id), spent: own(u.id) + (friends.get(u.id) ?? 0) * c.friend + (joined.get(u.id) ?? 0) * c.join })).filter(u => u.spent > 0).sort((a, b) => b.spent - a.spent || a.id - b.id);
  }
  /** Taklif bilan kelgan yangi odam kanalga obuna bo'lib ilovani ochdi (api /gate) */
  function nyJoined(userId: number) {
    const u = user(userId);
    if (u?.referrer_id && u.created_at >= NY_START && now() < NY_END && setting(`ny_sub_${userId}`, 0) !== 1) setKey(`ny_sub_${userId}`, '1');
  }
  /** Pul: reyting tartibida, har kim O'Z savdosi yetgan eng katta bo'sh sovrinni oladi (do'st bali pulga yetkazmaydi). Qolgan birinchi N kishiga gift. */
  function nyAwarded(final: boolean) {
    const c = nyCfg(), left = [0, 1, 2]; let gifts = c.gifts;
    return nyScores(final).map((r, i) => {
      const k = left.findIndex(p => r.own >= c.mins[p] && c.cash[p] > 0), prize = k >= 0 ? c.cash[left.splice(k, 1)[0]] : 0;
      const gift = !prize && r.spent >= c.minGift && gifts > 0; if (gift) gifts--;
      return { rank: i + 1, ...r, prize, gift };
    });
  }
  function nyContest(userId?: number, t = now()) {
    const c = nyCfg(), rows0 = nyAwarded(t >= NY_END), n = 3 + c.gifts;
    const idx = userId ? rows0.findIndex(r => r.id === userId) : -1;
    return { on: nyVisible(t), ended: t >= NY_END, secondsLeft: Math.max(0, NY_END - t), cash: c.cash, gifts: c.gifts, mins: c.mins, join: c.join, joinMax: c.joinMax, minGift: c.minGift, starsPct: c.starsPct, friend: c.friend, friendMin: c.friendMin, participants: rows0.length,
      rows: rows0.slice(0, n), me: idx >= 0 ? { ...rows0[idx], points: rows0[idx].spent } : null };
  }
  /** Konkurs tugagach bir marta mukofot beradi. Tugaganidan 3 kun keyin yoqilsa hech narsa bermaydi. */
  function payNy(t = now()) {
    if (!nyCfg().on || t < NY_END || t > NY_END + 3 * DAY || setting('ny_paid', 0) === 1) return 0;
    return tx(db, () => {
      setKey('ny_paid', '1');
      const w = nyAwarded(true).filter(r => r.prize > 0 || r.gift);
      for (const r of w) {
        if (r.prize > 0) { ledger(r.id, r.prize, 'prize', 2027, `Yangi yil konkursi: ${r.rank}-o'rin`); notify(r.id, `🎄 Tabriklaymiz! Yangi yil konkursida ${r.rank}-o'rin. Balansingizga ${r.prize} so'm qo'shildi.`); }
        else { setKey(`ny_gift_${r.id}`, '1'); notify(r.id, `🎄 Tabriklaymiz! Yangi yil konkursida ${r.rank}-o'rin. Sovg'a: 1 ta NFT gift 30 kunga bepul. Bozordan giftni oching va «Sovg'amni olish» tugmasini bosing.`); }
      }
      for (const a of config.adminIds) notify(a, `🎄 Yangi yil konkursi tugadi. G'oliblar:\n${w.map(r => `${r.rank}. ${r.first_name}${r.username ? ' @' + r.username : ''}: ${r.prize > 0 ? r.prize + " so'm" : '30 kunlik gift'}`).join('\n') || "yo'q (hech kim minimal ballga yetmadi)"}`);
      return w.length;
    });
  }
  /** Sovg'aga faqat eng arzon 20 ta gift narxidagilar beriladi (giftMax dan oshmaydi) */
  const nyFit = (l: Listing) => l.kind === 'gift' && l.status === 'active' && botStock(l) && l.price_per_day <= nyCfg().giftMax && l.max_days >= 30 && l.min_days <= 30 && listingDeposit(l.meta) === 0;
  const nyGiftCap = () => all<Listing>("SELECT * FROM listings WHERE kind='gift' AND status='active' AND price_per_day<=? ORDER BY price_per_day, id", nyCfg().giftMax).filter(nyFit)[19]?.price_per_day ?? nyCfg().giftMax;
  const nyGiftOk = (l: Listing, cap = nyGiftCap()) => nyFit(l) && l.price_per_day <= cap;
  /** G'olib tanlagan giftini 30 kunga tekin oladi */
  function claimNyGift(userId: number, listingId: number) {
    if (!nyVoucher(userId)) throw new AppError("Sizda konkurs sovg'asi yo'q", 400);
    const l = get<Listing>('SELECT * FROM listings WHERE id=?', listingId);
    if (!l || !nyGiftOk(l)) throw new AppError("Bu giftni sovg'aga olib bo'lmaydi, boshqasini tanlang", 400);
    const q = quote(userId, listingId, 30);
    tx(db, () => { run('DELETE FROM settings WHERE key=?', `ny_gift_${userId}`); ledger(userId, q.total, 'bonus', listingId, "Yangi yil konkursi sovg'asi"); });
    // voucher o'chgan, shuning uchun 30 kunlik chegara rent() ga alohida beriladi
    try {
      nyClaiming = userId;
      const rr = rent(userId, listingId, 30);
      markFree(rr.id, `put:ny_gift_${userId}`);
      return rr;
    } catch (e) { tx(db, () => { ledger(userId, -q.total, 'bonus_undo', listingId, "Konkurs sovg'asi qaytarildi"); setKey(`ny_gift_${userId}`, '1'); }); throw e; }
    finally { nyClaiming = 0; }
  }

  // ---------- balance ----------
  const hooks: { topup?: (t: any) => void; order?: (o: any) => void; listing?: (l: any) => void; claim?: (t: any, media: string) => void; adDecide?: (id: number, ok: boolean) => { id: number; status: string }; drawVisit?: (id: number, uid: number, ref: number) => { prize: string } | null } = {};

  // ---------- xizmatlar: Stars / Premium (admin qo'lda beradi) ----------
  const products = (all0 = false) => all<any>(`SELECT * FROM products ${all0 ? '' : 'WHERE active=1'} ORDER BY sort, price`);
  function saveProduct(d: { id?: number; kind?: string; title?: string; price?: number; active?: number; sort?: number }) {
    const title = String(d.title ?? '').trim().slice(0, 60), price = Math.round(Number(d.price));
    if (!title) throw new AppError('Nomi kerak');
    if (!(price >= 1) || price > 50_000_000) throw new AppError('Narx noto\'g\'ri');
    const kind = ['stars', 'premium', 'other'].includes(String(d.kind)) ? String(d.kind) : 'stars';
    if (d.id) { run('UPDATE products SET kind=?,title=?,price=?,active=?,sort=? WHERE id=?', kind, title, price, d.active === 0 ? 0 : 1, Math.round(Number(d.sort ?? 0)), d.id); return get<any>('SELECT * FROM products WHERE id=?', d.id); }
    const r = run('INSERT INTO products(kind,title,price,active,sort) VALUES(?,?,?,?,?)', kind, title, price, d.active === 0 ? 0 : 1, Math.round(Number(d.sort ?? 0)));
    return get<any>('SELECT * FROM products WHERE id=?', Number(r.lastInsertRowid));
  }
  function createOrder(userId: number, productId: number, target: string) {
    return tx(db, () => {
      const p = get<any>('SELECT * FROM products WHERE id=? AND active=1', productId);
      if (!p) throw new AppError('Xizmat topilmadi', 404);
      const u = user(userId); if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      target = String(target ?? '').trim().slice(0, 64);
      if (!/^@?[A-Za-z0-9_]{4,32}$/.test(target)) throw new AppError('Telegram username kiriting (masalan @ism)');
      if (u.balance < p.price) throw new AppError(`Balans yetmaydi: ${p.price - u.balance} so'm kerak`, 402);
      const r = run('INSERT INTO orders(user_id,product_id,title,price,target,created_at) VALUES(?,?,?,?,?,?)', userId, p.id, p.title, p.price, target.replace(/^@?/, '@'), now());
      const id = Number(r.lastInsertRowid);
      ledger(userId, -p.price, 'purchase', id, p.title);
      notify(userId, `🛒 Buyurtma #${id} qabul qilindi: ${p.title}. Balansdan ${som(p.price)} yechildi. ${left(userId)}`);
      const o = get<any>('SELECT * FROM orders WHERE id=?', id);
      try { hooks.order?.(o); } catch { /* ignore */ }
      return o;
    });
  }
  /** Avtomatik buyurtma (oddiy Telegram sovg'asi): pul darhol yechiladi, keyin api.ts yuboradi yoki qaytaradi */
  function createDirectOrder(userId: number, title: string, price: number, target: string) {
    return tx(db, () => {
      const u = user(userId); if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      price = Math.max(0, price - takeOff(userId));
      if (u.balance < price) throw new AppError(`Balans yetmaydi: ${price - u.balance} so'm kerak`, 402);
      const r = run('INSERT INTO orders(user_id,product_id,title,price,target,created_at) VALUES(?,?,?,?,?,?)', userId, 0, title, price, target, now());
      const id = Number(r.lastInsertRowid);
      ledger(userId, -price, 'purchase', id, title);
      notify(userId, `🛒 Buyurtma #${id} qabul qilindi: ${title}. Balansdan ${som(price)} yechildi. ${left(userId)}`);
      return get<any>('SELECT * FROM orders WHERE id=?', id)!;
    });
  }

  // ---------- Donat (o'yin valyutasi): qo'lda paketni admin beradi («Berdim»), offer_id bor paketni GamesDrop ----------
  const DONAT_GAMES: { slug: string; name: string; cur: string; server?: boolean; zones?: string[] }[] = [
    { slug: 'pubgm', name: 'PUBG Mobile (Global)', cur: 'UC' }, { slug: 'pubgkr', name: 'PUBG Mobile KR (Koreya)', cur: 'UC' }, { slug: 'freefire', name: 'Free Fire', cur: 'Almaz' },
    { slug: 'mlbb', name: 'Mobile Legends', cur: 'Almaz', server: true }, { slug: 'standoff2', name: 'Standoff 2', cur: 'Gold' },
    { slug: 'roblox', name: 'Roblox', cur: 'Robux' }, { slug: 'brawl', name: 'Brawl Stars', cur: 'Gems' },
    { slug: 'coc', name: 'Clash of Clans', cur: 'Gems' }, { slug: 'codm', name: 'Call of Duty Mobile', cur: 'CP' },
    { slug: 'genshin', name: 'Genshin Impact', cur: 'Kristal', zones: ['Europe', 'Asia', 'America', 'TW, HK, MO'] }, { slug: 'royale', name: 'Clash Royale', cur: 'Gems' },
  ];
  const RATE_DEF: Record<string, number> = { USD: 12700, EUR: 14800, RUB: 155, KZT: 25, UZS: 1 };
  /** Admin yozgani va bank kursidan kattasi (kurs ko'tarilsa zarar bo'lmasin); 0 yoki bo'sh = faqat bank kursi */
  const donatRate = (cur: string) => { const c = String(cur).toUpperCase(), own = setting(`rate_${c}`, 0), bank = Number(textSetting(`auto_${c}`)) || 0; return Math.max(own, bank) || (RATE_DEF[c] ?? 0); };
  /** Tannarx (so'm): provayder narxi × kurs */
  const donatCostSom = (cost: number, cur: string) => Math.ceil(cost * donatRate(cur));
  /** Qo'lda yozilgan narx, lekin tannarxdan past emas (dollar ko'tarilsa ham minus bo'lmaydi). Tannarx yozilmagan bo'lsa yozilgani */
  const handPrice = (p: any, pro: boolean) => Math.max(pro && p.price_pro > 0 ? Math.min(p.price, p.price_pro) : p.price, p.cost > 0 && p.cur ? Math.ceil(donatCostSom(p.cost, p.cur) / 100) * 100 : 0);
  /** Sotuv narxi: avto paketda tannarx + ustama %, 100 so'mgacha yuqoriga; qo'lda paketda — o'zi qo'ygan narx */
  const donatPrice = (p: any, userId = 0) => regional(userId, p.offer_id ? Math.max(100, Math.ceil(donatCostSom(p.cost, p.cur) * (1 + proMarkup(userId, setting('donat_markup', 8)) / 100) / 100) * 100) : handPrice(p, isSub(userId)));
  /** Hammaga oddiy narx va Pro narxi (ilovada solishtirib ko'rsatiladi) */
  const donatBoth = (p: any, uid = 0) => {
    if (!p.offer_id) return { full: regional(uid, handPrice(p, false)), pro: regional(uid, handPrice(p, true)) };
    const at = (pct: number) => regional(uid, Math.max(100, Math.ceil(donatCostSom(p.cost, p.cur) * (1 + Math.max(0, pct) / 100) / 100) * 100)), n = setting('donat_markup', 8);
    return { full: at(n), pro: at(Math.min(n, subMarkupPct())) };
  };
  /** Birinchi donatga chegirma: har mijoz va har o'yin ID'siga bir marta. Chegirma eng ko'pi bilan donat_first_max so'm (katta paketda minus bo'lmasin) */
  const donatNew = (userId: number) => userId > 0 && setting('donat_first_pct', 10) > 0 && !get("SELECT 1 x FROM orders WHERE user_id=? AND meta LIKE '{\"game\"%' AND status<>'refunded'", userId);
  const donatIdUsed = (game: string, uid: string) => !!get("SELECT 1 x FROM orders WHERE status<>'refunded' AND CASE WHEN meta<>'' THEN json_extract(meta,'$.game')=? AND json_extract(meta,'$.uid')=? ELSE 0 END", game, uid);
  const donatFirstPrice = (p: any, uid = 0) => p.offer_id ? 0 : regional(uid, Math.ceil(Math.max(p.cost > 0 && p.cur ? donatCostSom(p.cost, p.cur) : 0, p.price - Math.min(p.price * Math.min(50, setting('donat_first_pct', 10)) / 100, Math.max(0, setting('donat_first_max', 3000)))) / 100) * 100);
  /** «Yana olish»: oxirgi donatlar (o'sha paket hali sotuvda bo'lsa) */
  function donatAgain(userId: number) {
    const seen = new Set<string>();
    return all<any>("SELECT meta FROM orders WHERE user_id=? AND meta<>'' AND status<>'refunded' ORDER BY id DESC LIMIT 30", userId).map(o => JSON.parse(o.meta)).filter(m => { const k = `${m.game}|${m.pack}|${m.uid}|${m.zone}`; if (seen.has(k) || !get('SELECT 1 x FROM donat_packs WHERE id=? AND active=1', m.pack)) return false; seen.add(k); return true; }).slice(0, 3);
  }
  function donatCatalog(all_ = false, userId = 0) {
    const fresh = !all_ && donatNew(userId);
    const packs = all<any>(`SELECT * FROM donat_packs ${all_ ? '' : 'WHERE active=1 AND (offer_id IS NULL OR (stock=1 AND cost>0 AND cur<>\'\'))'} ORDER BY game, sort, id`).map(p => all_
      ? { ...p, price: p.offer_id ? donatPrice(p) : p.price, cost_som: p.cost > 0 && p.cur ? donatCostSom(p.cost, p.cur) : 0, auto: !!p.offer_id }
      : { id: p.id, game: p.game, title: p.title, ...(() => { const own = donatPrice(p, userId), f = fresh ? donatFirstPrice(p, userId) : 0; return f > 0 && f < own ? { price: f, first: own - f } : { price: own }; })(), ...donatBoth(p, userId), auto: !!p.offer_id, needs_server: p.needs_server, needs_user: p.needs_user } // tannarx mijozga yuborilmaydi
    ).sort((x, y) => x.price - y.price);
    return DONAT_GAMES.map(g => ({ ...g, packs: packs.filter(p => p.game === g.slug) }));
  }
  function donatAddAuto(d: { game: string; offerId: number; title: string; cost: number; cur: string; needsServer: boolean; needsUser?: boolean }) {
    if (!DONAT_GAMES.some(g => g.slug === d.game)) throw new AppError("O'yin noto'g'ri");
    const title = String(d.title || '').trim().slice(0, 60); if (!title) throw new AppError('Nomi kerak');
    if (!(d.offerId > 0) || !(d.cost > 0)) throw new AppError("Paket ma'lumoti noto'g'ri");
    if (get('SELECT 1 x FROM donat_packs WHERE offer_id=?', d.offerId)) throw new AppError("Bu paket allaqachon qo'shilgan");
    run('INSERT INTO donat_packs(game,title,price,offer_id,cost,cur,needs_server,needs_user,stock) VALUES(?,?,?,?,?,?,?,?,1)', d.game, title, 1, d.offerId, d.cost, String(d.cur).toUpperCase(), d.needsServer ? 1 : 0, d.needsUser === false ? 0 : 1);
    return { ok: true };
  }
  function donatCost(offerId: number, cost: number, cur: string, stock: boolean) { run('UPDATE donat_packs SET cost=?, cur=?, stock=? WHERE offer_id=?', cost, String(cur).toUpperCase(), stock ? 1 : 0, offerId); }
  /** Tayyor paketlar bir marta qo'shiladi: [nomi, narx, Pro narx, tannarx $]. Paketi bor o'yinga tegilmaydi, keyin admin o'zgartiradi */
  const DONAT_SEED: Record<string, [string, number, number, number][]> = {
    pubgm: [['60 UC', 11000, 10500, .85], ['325 UC', 55000, 53500, 4.29], ['660 UC', 110000, 107000, 8.55], ['1800 UC', 275000, 267000, 21.37], ['3850 UC', 549000, 535000, 42.75]],
    freefire: [['100 Almaz', 12900, 12500, .99], ['310 Almaz', 39000, 37900, 2.99], ['520 Almaz', 65000, 63000, 4.99], ['1060 Almaz', 130000, 126000, 9.99]],
    mlbb: [['86 Almaz', 16200, 15600, 1.23], ['172 Almaz', 31800, 30700, 2.42], ['257 Almaz', 46200, 44600, 3.52]],
    standoff2: [['100 Gold', 22400, 21500, 1.7], ['500 Gold', 94900, 91500, 7.23], ['1000 Gold', 167000, 161500, 12.76]],
    codm: [['88 CP', 12900, 12500, .99], ['460 CP', 65000, 63000, 4.99], ['960 CP', 130000, 126000, 9.99]],
    genshin: [['60 Kristal', 12900, 12500, .99], ['Welkin Moon', 65000, 63000, 4.99], ['330 Kristal', 65000, 63000, 4.99], ['1090 Kristal', 196000, 189500, 14.99]],
  };
  /** Bir marta: ega so'ragan bo'linish — rus tilida NFT gift ijarasi +200%, qolgani +10% */
  function ruSplit() { // bir marta: ega aytgan foizlar (gift va username 300, qolgani 10). Keyin admin panelda o'zgartirsa tegilmaydi
    if (get("SELECT 1 FROM settings WHERE key='ru_300'")) return;
    if (!get("SELECT 1 FROM settings WHERE key='ru_pct_gift'")) setKey('ru_pct', '10');
    setKey('ru_300', '1'); setKey('ru_pct_gift', '300');
  }
  function donatSeed(): number {
    if (setting('donat_seeded', 0)) return 0;
    return tx(db, () => {
      let n = 0;
      for (const [g, l] of Object.entries(DONAT_SEED)) if (!get('SELECT 1 x FROM donat_packs WHERE game=?', g)) for (const [title, price, pro, cost] of l) { run("INSERT INTO donat_packs(game,title,price,price_pro,cost,cur) VALUES(?,?,?,?,?,'USD')", g, title, price, pro, cost); n++; }
      run("INSERT INTO settings(key,value) VALUES('donat_seeded','1') ON CONFLICT(key) DO UPDATE SET value='1'");
      return n;
    });
  }
  function donatSave(d: { id?: number; game?: string; title?: string; price?: number; price_pro?: number; cost?: number; active?: number; sort?: number }) {
    const title = String(d.title ?? '').trim().slice(0, 60), price = Math.round(Number(d.price)), game = String(d.game ?? '');
    if (!DONAT_GAMES.some(g => g.slug === game)) throw new AppError("O'yin noto'g'ri");
    if (!title) throw new AppError('Nomi kerak');
    if (!(price >= 1) || price > 50_000_000) throw new AppError("Narx noto'g'ri");
    const old = d.id ? get<any>('SELECT * FROM donat_packs WHERE id=?', d.id) : null; if (d.id && !old) throw new AppError('Paket topilmadi', 404);
    const pro = Math.round(Number(d.price_pro ?? old?.price_pro ?? 0)), cost = old?.offer_id ? old.cost : Number(d.cost ?? old?.cost ?? 0), cur = old?.offer_id ? old.cur : 'USD';
    if (!(pro >= 0) || (!old?.offer_id && pro > price)) throw new AppError("Pro narxi oddiy narxdan katta bo'lmasin");
    if (!(cost >= 0) || cost > 1e5) throw new AppError("Tannarx noto'g'ri");
    if (old) { run('UPDATE donat_packs SET game=?,title=?,price=?,price_pro=?,cost=?,cur=?,active=?,sort=? WHERE id=?', game, title, price, pro, cost, cur, d.active === 0 ? 0 : 1, Math.round(Number(d.sort ?? 0)), d.id!); return { ok: true }; }
    run('INSERT INTO donat_packs(game,title,price,price_pro,cost,cur,active,sort) VALUES(?,?,?,?,?,?,?,?)', game, title, price, pro, cost, cur, d.active === 0 ? 0 : 1, Math.round(Number(d.sort ?? 0))); return { ok: true };
  }
  function donatDelete(id: number) { run('DELETE FROM donat_packs WHERE id=?', id); return { ok: true }; }
  /** To'plam uchun: donatOrder() aynan shu narxda sotadi. cost 0 = tannarx noma'lum */
  function donatFor(userId: number, packId: number, uid: string) {
    const p = get<any>('SELECT * FROM donat_packs WHERE id=? AND active=1', packId); if (!p) throw new AppError('Paket topilmadi', 404);
    if (p.offer_id && (!p.stock || !(p.cost > 0))) throw new AppError('Bu paket hozir mavjud emas', 409);
    const full = donatPrice(p, userId), first = donatNew(userId) ? donatFirstPrice(p, userId) : 0;
    return { price: first > 0 && first < full && !donatIdUsed(p.game, uid) ? first : full, cost: p.cost > 0 && p.cur ? donatCostSom(p.cost, p.cur) : 0, title: `${DONAT_GAMES.find(x => x.slug === p.game)?.name ?? ''} — ${p.title}` };
  }
  function donatOrder(userId: number, packId: number, uid: string, server = '', notifyAdmin = true, seen = 0): any {
    const p = get<any>('SELECT * FROM donat_packs WHERE id=? AND active=1', packId);
    if (!p) throw new AppError('Paket topilmadi', 404);
    if (p.offer_id && (!p.stock || !(p.cost > 0))) throw new AppError("Bu paket hozir mavjud emas", 409);
    const g = DONAT_GAMES.find(x => x.slug === p.game)!, zones = p.offer_id ? undefined : g.zones, needSrv = !!g.server || !!p.needs_server || !!zones;
    let price = donatPrice(p, userId);
    const first = donatNew(userId) ? donatFirstPrice(p, userId) : 0, off = first > 0 && first < price, used = off && donatIdUsed(p.game, String(uid ?? '').trim());
    if (off && !used) price = first;
    else if (used && seen === first) return { reprice: price }; // bu ID chegirmani olgan: mijoz oddiy narxga rozi bo'lsagina olinadi
    if (seen > 0 && price > seen) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409);
    uid = String(uid ?? '').trim(); server = String(server ?? '').trim();
    const noId = p.offer_id && p.needs_user === 0; if (noId) { uid = 'kod'; }
    if (!/^[A-Za-z0-9_\-]{3,24}$/.test(uid)) throw new AppError("O'yindagi ID noto'g'ri (faqat harf/raqam)");
    if (!p.offer_id && !/^\d{5,20}$/.test(uid)) throw new AppError("O'yindagi ID faqat raqamdan iborat (5–20 ta)");
    if (zones ? !zones.includes(server) : needSrv && !/^[A-Za-z0-9_-]{1,32}$/.test(server)) throw new AppError('Server (Zone) ID kiriting');
    const o = createDirectOrder(userId, `${g.name} — ${p.title}`, price, noId ? 'Kod botga yuboriladi' : `ID: ${uid}${needSrv ? ` (Zone: ${server})` : ''}`);
    run('UPDATE orders SET meta=? WHERE id=?', JSON.stringify({ game: p.game, pack: p.id, uid, zone: needSrv ? server : '' }), o.id);
    { const b = donatBoth(p, userId); proMiss(`o${o.id}`, userId, isSub(userId) ? b.full - b.pro : price - b.pro); }
    if (notifyAdmin) { try { hooks.order?.(o); } catch { /* ignore */ } }
    return o;
  }
  /** Buyurtma pulining bir qismi qaytadi (reklama kamroq odamga yetsa) */
  function partRefund(id: number, amount: number) {
    tx(db, () => {
      const o = get<any>('SELECT * FROM orders WHERE id=?', id); if (o?.status !== 'pending' || !(amount > 0) || amount >= o.price) throw new AppError("Qisman qaytarib bo'lmaydi");
      run('UPDATE orders SET price=price-? WHERE id=?', amount, id); ledger(o.user_id, amount, 'refund', id, `${o.title} (qisman qaytarildi)`);
    });
  }
  function decideOrder(id: number, ok: boolean, ads = false) {
    return tx(db, () => {
      const o = get<any>('SELECT * FROM orders WHERE id=?', id);
      if (!o) throw new AppError('Buyurtma topilmadi', 404);
      if (o.status !== 'pending') throw new AppError('Bu buyurtma allaqachon hal qilingan');
      if (!ads && /^Reklama: /.test(o.title)) throw new AppError("Reklamani Xizmatlar bo'limidagi «Reklama» blokidan hal qiling", 409);
      if (!ok && get("SELECT 1 FROM sqlite_master WHERE name='frag_tx'") && get("SELECT 1 FROM frag_tx WHERE order_id=? AND state IN ('send','wait')", id)) throw new AppError("TON yo'lda, tekshirilyapti. Ketmagan bo'lsa pul o'zi qaytadi", 409);
      run('UPDATE orders SET status=?, decided_at=? WHERE id=?', ok ? 'done' : 'refunded', now(), id);
      if (!ok) ledger(o.user_id, o.price, 'refund', id, `${o.title} (qaytarildi)`);
      notify(o.user_id, ok ? `✅ Buyurtma #${id} bajarildi: ${o.title}` : `↩️ Buyurtma #${id} bekor qilindi, ${o.price} so'm balansingizga qaytarildi.`);
      if (ok) proHit(`o${id}`);
      return { ...o, status: ok ? 'done' : 'refunded' };
    });
  }

  /** «Bajarildi» deb yozilgan, lekin aslida bormagan buyurtma: pul mijozga qaytadi (tekshiruv fragwatch.ts da) */
  function undoOrder(id: number) {
    return tx(db, () => {
      const o = get<any>('SELECT * FROM orders WHERE id=?', id);
      if (o?.status !== 'done') throw new AppError('Bu buyurtma bajarilgan emas', 409);
      run("UPDATE orders SET status='refunded', decided_at=? WHERE id=?", now(), id);
      ledger(o.user_id, o.price, 'refund', id, `${o.title} (qaytarildi)`);
      notify(o.user_id, `↩️ Buyurtma #${id} bekor qilindi, ${o.price} so'm balansingizga qaytarildi.`);
      return { ...o, status: 'refunded' };
    });
  }

  // ---------- kunlik seriya va coin ----------
  const tzDay = (off = 0) => new Date(Date.now() + 5 * 3600_000 + off * 86_400_000).toISOString().slice(0, 10); // Toshkent kuni
  const COIN_BONUS: Record<number, number> = { 3: 2, 7: 5, 15: 5, 30: 20 };
  const giftLink = () => textSetting('streak_gift_link') || 'https://t.me/nft/ChillFlame-31641';
  const norm = (x: string) => x.toLowerCase().replace(/[^a-z0-9]/g, '');
  const giftCoins = () => Math.max(1, setting('streak_gift_coins', 15));
  const coinSom = () => Math.max(1, svc_setting('coin_som', 100));
  function svc_setting(k: string, d: number) { return setting(k, d); }
  function daily(userId: number) {
    const u = user(userId) as any;
    const checked = u?.last_checkin === tzDay();
    const alive = checked || u?.last_checkin === tzDay(-1);
    return { streak: alive ? u.streak : 0, coins: u?.coins ?? 0, checked, voucher: setting(`gift_voucher_${userId}`, 0) === 1, numberVoucher: setting(`number_voucher_${userId}`, 0) === 1, giftCoins: giftCoins(), giftLink: giftLink(), coinSom: coinSom(), nextBonus: [3, 7, 15, 30].find(d => d > (alive ? u.streak : 0)) ?? null };
  }
  function checkin(userId: number) {
    return tx(db, () => {
      const u = user(userId) as any; if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      if (u.last_checkin === tzDay()) throw new AppError('Bugungi coin allaqachon olingan');
      const streak = u.last_checkin === tzDay(-1) ? u.streak + 1 : 1;
      const cyc = ((streak - 1) % 30) + 1, mult = isSub(userId) ? 2 : 1, got = (1 + (COIN_BONUS[cyc] ?? 0)) * mult; // obunali: coin ×2
      run('UPDATE users SET coins=coins+?, streak=?, last_checkin=? WHERE id=?', got, streak, tzDay(), userId);
      const putS = (k: string) => run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, '1');
      if (streak % 31 === 15) putS(`gift_voucher_${userId}`);
      if (streak % 31 === 0) putS(`number_voucher_${userId}`);
      return { got, bonus: (COIN_BONUS[cyc] ?? 0) * mult, ...daily(userId) };
    });
  }
  /** Coin do'koni: faqat admin (egasi) o'zining e'lonlari, 1 kunlik ijara. Marketapp (TON ketadigan) e'lonlar kirmaydi. */
  function coinShop(userId: number) {
    const ids = config.adminIds.length ? config.adminIds : [-1];
    const rows = all<any>(`SELECT id,kind,title,subtitle,image_url FROM listings WHERE status='active' AND owner_id IN (${ids.map(() => '?').join(',')}) AND meta NOT LIKE '%"marketapp"%' ORDER BY id DESC LIMIT 40`, ...ids);
    return rows.flatMap(r => { try { return [{ ...r, coins: isStreakGift(r) ? giftCoins() : Math.ceil(quote(userId, r.id, 1).total / coinSom()) }]; } catch { return []; } }).sort((a, b) => Number(isStreakGift(b)) - Number(isStreakGift(a)));
  }
  const adminIdList = () => (config.adminIds.length ? config.adminIds : [-1]);
  const adminListings = (kind: string) => all<any>(`SELECT id,title,subtitle FROM listings WHERE status='active' AND kind=? AND owner_id IN (${adminIdList().map(() => '?').join(',')}) AND meta NOT LIKE '%"marketapp"%' ORDER BY id`, kind, ...adminIdList());
  const streakGiftSlug = () => norm(giftLink().split('/nft/')[1] || giftLink());
  const isStreakGift = (l: { title: string; subtitle?: string }) => norm(`${l.title} ${l.subtitle ?? ''}`).includes(streakGiftSlug());
  /** Seriya mukofoti (15-kun: gift, 31-kun: raqam): admin e'lonini 1 kunga bepul ijaraga olish */
  function claimVoucher(userId: number, which: 'gift' | 'number' = 'gift') {
    const key = `${which}_voucher_${userId}`;
    if (setting(key, 0) !== 1) throw new AppError("Sizda bepul mukofot yo'q", 400);
    const l = which === 'gift' ? adminListings('gift').find(isStreakGift) : adminListings('number').find(x => !textSetting('streak_number_title') || norm(`${x.title} ${x.subtitle ?? ''}`).includes(norm(textSetting('streak_number_title'))));
    if (!l) { for (const a of config.adminIds) notify(a, `⚠️ Foydalanuvchi ${userId} 31-kunlik/15-kunlik bepul ${which === 'gift' ? `gift (${giftLink()})` : 'raqam'} olmoqchi, lekin mos faol e'lon yo'q. E'lon qo'shing (gift uchun sarlavhada gift nomi bo'lsin).`); throw new AppError("Hozir band. Birozdan keyin urinib ko'ring (mukofotingiz saqlanadi)", 409); }
    const q = quote(userId, l.id, 1);
    tx(db, () => ledger(userId, q.total, 'bonus', l.id, 'Bepul mukofot (seriya)'));
    try {
      const rr = rent(userId, l.id, 1);
      markFree(rr.id, `put:${key}`);
      run('DELETE FROM settings WHERE key=?', key);
      return rr;
    } catch (e) { tx(db, () => ledger(userId, -q.total, 'bonus_undo', l.id, 'Bepul mukofot bekor')); throw e; }
  }
  const claimGiftVoucher = (userId: number) => claimVoucher(userId, 'gift');
  function rentWithCoins(userId: number, listingId: number) {
    const l = get<any>('SELECT id,owner_id,status,meta,title,subtitle FROM listings WHERE id=?', listingId);
    if (!l || l.status !== 'active' || !config.adminIds.includes(l.owner_id) || /"marketapp"/.test(String(l.meta))) throw new AppError('Bu narsani coin bilan olib bo\'lmaydi', 400);
    const q = quote(userId, listingId, 1), need = isStreakGift(l) ? giftCoins() : Math.ceil(q.total / coinSom());
    tx(db, () => {
      const u = user(userId) as any; if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      if (u.coins < need) throw new AppError(`Coin yetmaydi: ${need} coin kerak`, 402);
      run('UPDATE users SET coins=coins-? WHERE id=?', need, userId);
      ledger(userId, q.total, 'bonus', listingId, `${need} coin`);
    });
    try { const rr = rent(userId, listingId, 1); markFree(rr.id, `coins:${need}`); return rr; }
    catch (e) { tx(db, () => { run('UPDATE users SET coins=coins+? WHERE id=?', need, userId); ledger(userId, -q.total, 'bonus_undo', listingId, `${need} coin qaytdi`); }); throw e; }
  }

  /** Telegram ID'lar: adminlar + «Kassir» (to'lovlarni tasdiqlovchi alohida akkaunt). */
  const cashiers = () => [...new Set([...config.adminIds, ...textSetting('cashier_ids').split(/[\s,;]+/).map(Number).filter(n => Number.isInteger(n) && n > 0)])];
  const TOPUP_LOCK = 300; // sekund: bir xil summa shu vaqt davomida faqat bitta odamga beriladi
  function requestTopup(userId: number, amount: number, provider = 'manual') {
    amount = Math.round(Number(amount));
    if (!(amount >= 5000) || amount > 50_000_000) throw new AppError('Summa 5 000 dan 50 000 000 so\'mgacha bo\'lishi kerak');
    // Karta o'tkazmalari aniq summa bo'yicha topiladi: shu summaga 5 daqiqa faqat bitta so'rov. Summa o'zgarmaydi, to'liq tushadi.
    if (provider === 'manual') {
      const busy = get<{ id: number; user_id: number; created_at: number }>("SELECT id,user_id,created_at FROM topups WHERE status='pending' AND provider='manual' AND amount=? AND created_at>? ORDER BY id DESC LIMIT 1", amount, now() - TOPUP_LOCK);
      if (busy && busy.user_id !== userId) throw new AppError(`Bu summada to'lov hozir kutilmoqda. Boshqa summa yozing yoki ${Math.max(1, Math.ceil((busy.created_at + TOPUP_LOCK - now()) / 60))} daqiqadan keyin qayta urinib ko'ring.`);
      // muddati o'tgan eski so'rovlar yopiladi
      run("UPDATE topups SET status='rejected', note='muddat tugadi', decided_at=? WHERE status='pending' AND provider='manual' AND amount=? AND created_at<=?", now(), amount, now() - TOPUP_LOCK);
      // Foydalanuvchida bitta ochiq so'rov: boshqa summa yozsa, eskilari yopiladi
      run("UPDATE topups SET status='rejected', note='bekor (yangi so''rov)', decided_at=? WHERE status='pending' AND provider='manual' AND user_id=? AND amount<>?", now(), userId, amount);
      if (busy) return { ...get<any>('SELECT * FROM topups WHERE id=?', busy.id), base: amount, tail: 0, expires_at: busy.created_at + TOPUP_LOCK };
    }
    const r = run('INSERT INTO topups(user_id,amount,provider,created_at) VALUES(?,?,?,?)', userId, amount, provider, now());
    const row = get<any>('SELECT * FROM topups WHERE id=?', Number(r.lastInsertRowid));
    if (provider === 'manual') { try { hooks.topup?.(row); } catch { /* ignore */ } }
    return { ...row, base: amount, tail: 0, expires_at: row.created_at + TOPUP_LOCK };
  }

  // ---------- promo codes (bonus credited to balance; limits: total uses, uses per person, expiry, one specific user) ----------
  const normCode = (c: unknown) => String(c ?? '').trim().toUpperCase().replace(/\s+/g, '');
  function createPromo(d: { code?: string; amount: number; max_uses?: number; per_user?: number; user_id?: number | null; expires_at?: number | null; note?: string }) {
    const code = normCode(d.code) || randomCode();
    if (!/^[A-Z0-9_-]{3,32}$/.test(code)) throw new AppError('Kod 3-32 belgi: harf, raqam, - yoki _');
    const amount = Math.round(Number(d.amount));
    if (!(amount >= 1) || amount > 50_000_000) throw new AppError('Bonus summasi noto\'g\'ri');
    const maxUses = Math.max(0, Math.round(Number(d.max_uses ?? 0)));
    const perUser = Math.max(1, Math.round(Number(d.per_user ?? 1)));
    const uid = d.user_id ? Math.round(Number(d.user_id)) : null;
    if (uid && !user(uid)) throw new AppError('Bu ID bilan foydalanuvchi topilmadi (u botni ochgan bo\'lishi kerak)', 404);
    const exp = d.expires_at ? Math.round(Number(d.expires_at)) : null;
    if (exp && exp <= now()) throw new AppError('Muddat o\'tib ketgan');
    if (get('SELECT 1 FROM promo_codes WHERE code=?', code)) throw new AppError('Bu kod allaqachon bor');
    const r = run('INSERT INTO promo_codes(code,amount,max_uses,per_user,user_id,expires_at,note,created_at) VALUES(?,?,?,?,?,?,?,?)', code, amount, maxUses, perUser, uid, exp, String(d.note ?? '').slice(0, 80), now());
    return get<any>('SELECT * FROM promo_codes WHERE id=?', Number(r.lastInsertRowid));
  }
  const randomCode = () => 'IJ' + Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(Math.random() * 32)]).join('');
  function redeemPromo(userId: number, raw: string) {
    const code = normCode(raw);
    return tx(db, () => {
      const u = user(userId);
      if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      const p = get<any>('SELECT * FROM promo_codes WHERE code=?', code);
      if (!p || !p.active) throw new AppError('Promokod topilmadi yoki o\'chirilgan');
      if (p.user_id && p.user_id !== userId) throw new AppError('Bu promokod sizga tegishli emas');
      if (p.expires_at && p.expires_at <= now()) throw new AppError('Promokod muddati tugagan');
      if (p.max_uses > 0 && p.used >= p.max_uses) throw new AppError('Promokod limiti tugagan');
      const mine = get<{ n: number }>('SELECT COUNT(*) n FROM promo_uses WHERE code_id=? AND user_id=?', p.id, userId)!.n;
      if (mine >= p.per_user) throw new AppError(p.per_user === 1 ? 'Siz bu promokodni allaqachon ishlatgansiz' : `Bu promokodni ${p.per_user} martagacha ishlatish mumkin`);
      run('INSERT INTO promo_uses(code_id,user_id,created_at) VALUES(?,?,?)', p.id, userId, now());
      run('UPDATE promo_codes SET used=used+1 WHERE id=?', p.id);
      ledger(userId, p.amount, 'promo', p.id, `Promokod ${p.code}`);
      notify(userId, `🎟 Promokod ${p.code}: balansingizga ${som(p.amount)} qo'shildi. ${left(userId)}`);
      return { amount: p.amount, code: p.code };
    });
  }

  // ---------- withdrawals (owner earnings -> card, paid manually by admin) ----------
  const minWithdraw = () => setting('min_withdraw', 5000);
  const canWithdraw = (userId: number) => !!get('SELECT 1 FROM listings WHERE owner_id=? LIMIT 1', userId) || !!get("SELECT 1 FROM ledger WHERE user_id=? AND kind='loan' LIMIT 1", userId) || !!get("SELECT 1 FROM ledger WHERE user_id=? AND kind='rent_payout' LIMIT 1", userId);
  function withdrawable(userId: number) {
    const u = user(userId);
    const earned = get<{ n: number }>("SELECT COALESCE(SUM(amount),0) n FROM ledger WHERE user_id=? AND kind IN ('rent_payout','referral','loan')", userId)!.n;
    const out = get<{ n: number }>("SELECT COALESCE(-SUM(amount),0) n FROM ledger WHERE user_id=? AND kind IN ('withdraw','withdraw_refund','loan_repay')", userId)!.n;
    return Math.max(0, Math.min(u?.balance ?? 0, earned - out));
  }
  function requestWithdraw(userId: number, amount: number, card: string, holder = '') {
    amount = Math.round(Number(amount));
    card = String(card || '').replace(/\D/g, '');
    return tx(db, () => {
      const u = user(userId);
      if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      if (!canWithdraw(userId)) throw new AppError('Pul yechish faqat e\'lon qo\'ygan egalar uchun', 403);
      if (!(amount >= minWithdraw())) throw new AppError(`Minimal yechish summasi ${minWithdraw()} so'm`);
      if (card.length < 16 || card.length > 19) throw new AppError('Karta raqami 16 raqamdan iborat bo\'lishi kerak');
      const can = withdrawable(userId);
      if (amount > can) throw new AppError(`Yechish mumkin: ${can} so'm (faqat ijaradan va referaldan tushgan pul)`);
      const r = run('INSERT INTO withdrawals(user_id,amount,card,holder,created_at) VALUES(?,?,?,?,?)', userId, amount, card, String(holder || '').slice(0, 60), now());
      const id = Number(r.lastInsertRowid);
      ledger(userId, -amount, 'withdraw', id, 'Pul yechish so\'rovi');
      notify(userId, `💸 Yechish so'rovi #${id} qabul qilindi: ${som(amount)}, karta …${card.slice(-4)}. Admin o'tkazgach yozamiz. ${left(userId)}`);
      for (const a of config.adminIds) notify(a, `💸 Yechish so'rovi #${id}: ${u.first_name} — ${amount} so'm\nKarta: ${card}\nAdmin panel → Yechish`);
      return get<any>('SELECT * FROM withdrawals WHERE id=?', id);
    });
  }
  function decideWithdraw(id: number, paid: boolean) {
    return tx(db, () => {
      const w = get<any>('SELECT * FROM withdrawals WHERE id=?', id);
      if (!w) throw new AppError('So\'rov topilmadi', 404);
      if (w.status !== 'pending') throw new AppError('So\'rov allaqachon ko\'rilgan');
      run('UPDATE withdrawals SET status=?, decided_at=? WHERE id=?', paid ? 'paid' : 'rejected', now(), id);
      if (paid) notify(w.user_id, `✅ ${w.amount} so'm kartangizga (…${w.card.slice(-4)}) o'tkazildi.`);
      else { ledger(w.user_id, w.amount, 'withdraw_refund', id, 'Yechish rad etildi'); notify(w.user_id, `❌ Yechish so'rovi #${id} rad etildi, pul balansingizga qaytdi.`); }
      return get<any>('SELECT * FROM withdrawals WHERE id=?', id);
    });
  }

  function decideTopup(id: number, approve: boolean, got = 0) { // got: chekda kartaga aslida tushgan summa (admin yozgan)
    return tx(db, () => {
      const t = get<any>('SELECT * FROM topups WHERE id=?', id);
      if (!t) throw new AppError('So\'rov topilmadi', 404);
      if (t.status !== 'pending') throw new AppError('So\'rov allaqachon ko\'rilgan');
      if (approve && t.provider === 'ton' && !get('SELECT 1 FROM ton_tx WHERE topup_id=?', id)) throw new AppError("TON hali kelmagan. Kelsa, bot o'zi qo'shadi");
      if (approve && got && t.provider === 'chek') { if (!(Number.isSafeInteger(got) && got >= 100 && got <= 50_000_000)) throw new AppError("Summa noto'g'ri"); run('UPDATE topups SET amount=? WHERE id=?', got, id); t.amount = got; }
      run('UPDATE topups SET status=?, decided_at=? WHERE id=?', approve ? 'approved' : 'rejected', now(), id);
      if (approve) { ledger(t.user_id, t.amount, 'topup', id, 'Balans to\'ldirildi'); notify(t.user_id, `✅ Balansingiz ${som(t.amount)}ga to'ldirildi. ${left(t.user_id)}`); }
      else notify(t.user_id, `❌ Balans to'ldirish so'rovi #${id} rad etildi.`);
      return get<any>('SELECT * FROM topups WHERE id=?', id);
    });
  }

  /** Kanal konkursi yutug'i (yechib olinmaydi, faqat ishlatiladi) */
  const drawPrize = (userId: number, amount: number, ref: number) => ledger(userId, amount, 'prize', ref, "Kanal konkursi sovg'asi");
  function adjustBalance(userId: number, amount: number, note: string) {
    amount = Math.round(amount);
    if (!amount) throw new AppError('Summa 0 bo\'lmasligi kerak');
    return tx(db, () => {
      const u = user(userId);
      if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (u.balance + amount < 0) throw new AppError('Balans manfiy bo\'lib qoladi');
      ledger(userId, amount, 'admin_adjust', null, note || 'Admin tomonidan');
      notify(userId, amount > 0 ? `💰 Balansingizga ${som(amount)} qo'shildi. ${left(userId)}` : `ℹ️ Balansingizdan ${som(-amount)} ayirildi. ${left(userId)}`);
      return user(userId)!;
    });
  }

  const referralInfo = (userId: number) => ({
    link: `https://t.me/${config.botUsername}?start=ref_${userId}`,
    invited: get<{ c: number }>('SELECT COUNT(*) c FROM users WHERE referrer_id=?', userId)!.c,
    earned: get<{ s: number | null }>("SELECT SUM(amount) s FROM ledger WHERE user_id=? AND kind='referral'", userId)!.s ?? 0,
    pct: fees().referralPct,
  });

  function stats() {
    const n = (sql: string) => (get<{ c: number | null }>(sql)!.c ?? 0);
    return {
      users: n('SELECT COUNT(*) c FROM users'),
      listings: n("SELECT COUNT(*) c FROM listings WHERE status!='hidden'"),
      activeRentals: n("SELECT COUNT(*) c FROM rentals WHERE status IN ('pending','active','ended')"),
      pendingDelivery: n("SELECT COUNT(*) c FROM rentals WHERE status='pending'"),
      pendingTopups: n("SELECT COUNT(*) c FROM topups WHERE status='pending' AND provider<>'ton'"),
      pendingOrders: n("SELECT COUNT(*) c FROM orders WHERE status='pending'"),
      pendingWithdrawals: n("SELECT COUNT(*) c FROM withdrawals WHERE status='pending'"),
      endedRentals: n("SELECT COUNT(*) c FROM rentals WHERE status='ended'"),
      turnover: n("SELECT SUM(total) c FROM rentals WHERE status='returned'") + n(`SELECT SUM(price) c FROM orders WHERE status='done' AND created_at>=${setting('stat_from', 0)}`),
      balances: n('SELECT SUM(balance) c FROM users'),
      fees: n("SELECT SUM(fee) c FROM rentals WHERE status='returned'"),
    };
  }

  /** Business analytics for the admin: daily series, 7/30-day periods with the previous period, a simple forecast and tops. */
  function analytics(t = now()) {
    const TZ = 5 * 3600; // Uzbekistan (UTC+5): days start at local midnight
    const today0 = Math.floor((t + TZ) / DAY) * DAY - TZ;
    const from = today0 - 59 * DAY;
    const rows = deals(from).reverse();
    const users = all<{ created_at: number; member: number; member_at: number }>('SELECT created_at, member, member_at FROM users WHERE created_at>=?', from);
    const idx = (ts: number) => Math.floor((ts - from) / DAY);
    const series = Array.from({ length: 60 }, (_, i) => ({ d: from + i * DAY, rentals: 0, sales: 0, turnover: 0, income: 0, users: 0, starts: 0, only: 0 }));
    for (const r of rows) { const s = series[idx(r.created_at)]; if (s) { if (r.rental) s.rentals++; s.sales++; s.turnover += r.total; s.income += r.profit; } }
    for (const g of given(from)) { const s = series[idx(g.created_at)]; if (s) s.income -= g.amount; }
    for (const u of users) { const s = series[idx(u.created_at)]; if (s) { s.starts++; if (u.member) s.users++; else if (u.member_at) s.only++; } } // starts = Start bosgan hamma, users = kanalga kirgan mijoz, only = faqat Start
    const sum = (a: number, b: number) => series.slice(a, b).reduce((x, s) => ({ rentals: x.rentals + s.rentals, sales: x.sales + s.sales, turnover: x.turnover + s.turnover, income: x.income + s.income, users: x.users + s.users, starts: x.starts + s.starts, only: x.only + s.only }), { rentals: 0, sales: 0, turnover: 0, income: 0, users: 0, starts: 0, only: 0 });
    const periods = {
      today: { ...sum(59, 60), prev: sum(58, 59) },
      d7: { ...sum(53, 60), prev: sum(46, 53) },
      d30: { ...sum(30, 60), prev: sum(0, 30) },
    };
    // forecast: average of the last 14 days, scaled; trend compares the last 7 days with the 7 before
    const last14 = sum(46, 60), firstDay = all<{ m: number | null }>("SELECT MIN(m) m FROM (SELECT MIN(created_at) m FROM rentals UNION ALL SELECT MIN(created_at) FROM orders WHERE status='done')")[0]?.m ?? null;
    const daysOfData = firstDay ? Math.min(60, Math.max(1, Math.floor((today0 - (Math.floor((firstDay + TZ) / DAY) * DAY - TZ)) / DAY) + 1)) : 0;
    const span = Math.max(1, Math.min(14, daysOfData));
    const avgIncome = last14.income / span, avgRentals = last14.sales / span;
    const trendPct = periods.d7.prev.income > 0 ? Math.round((periods.d7.income - periods.d7.prev.income) / periods.d7.prev.income * 100) : null;
    const forecast = { daysOfData, avgIncome: Math.round(avgIncome), avgRentals: Math.round(avgRentals * 10) / 10, income7: Math.round(avgIncome * 7), income30: Math.round(avgIncome * 30), rentals7: Math.round(avgRentals * 7), rentals30: Math.round(avgRentals * 30), trendPct, reliable: daysOfData >= 7 };
    // tops (last 30 days)
    const recent = rows.filter(r => r.created_at >= today0 - 29 * DAY);
    const by = <K extends string | number>(key: (r: typeof rows[number]) => K) => {
      const m = new Map<K, { rentals: number; turnover: number; profit: number; days: number; r: typeof rows[number] }>();
      for (const r of recent) { const e = m.get(key(r)) ?? { rentals: 0, turnover: 0, profit: 0, days: 0, r }; e.rentals++; e.profit += r.profit; e.turnover += r.total; e.days += r.days; m.set(key(r), e); }
      return [...m.entries()];
    };
    const topListings = by(r => r.key).map(([, e]) => ({ id: e.r.item || e.r.key, title: e.r.title, kind: e.r.kind, rentals: e.rentals, turnover: e.turnover, days: e.days })).sort((a, b) => b.rentals - a.rentals || b.turnover - a.turnover).slice(0, 10);
    const kinds = by(r => r.kind).map(([kind, e]) => ({ kind, profit: Math.round(e.profit), rentals: e.rentals, turnover: e.turnover })).sort((a, b) => b.rentals - a.rentals);
    const names = new Map(all<{ id: number; first_name: string; username: string | null }>('SELECT id, first_name, username FROM users').map(u => [u.id, u]));
    const topRenters = by(r => r.user_id).filter(([id]) => !config.adminIds.includes(id)).map(([id, e]) => ({ id, name: names.get(id)?.first_name ?? String(id), username: names.get(id)?.username ?? null, rentals: e.rentals, spent: e.turnover })).sort((a, b) => b.spent - a.spent).slice(0, 5);
    const weekdays = [0, 0, 0, 0, 0, 0, 0]; // Mon..Sun, rentals in the last 60 days
    for (const r of rows) weekdays[(Math.floor((r.created_at + TZ) / DAY) + 3) % 7]++;
    const total = get<{ c: number }>("SELECT COUNT(*) c FROM listings WHERE status!='hidden'")!.c, rented = get<{ c: number }>("SELECT COUNT(*) c FROM listings WHERE status='rented'")!.c;
    return { series: series.slice(30), periods, forecast, topListings, kinds, topRenters, weekdays, utilization: { rented, total }, commissionPct: fees().commissionPct };
  }

  /** HAMMA savdo bitta ro'yxatda: ijara, Stars, Premium, sovg'a, raqam, donat, VPN, Pro obuna. Sotuvlar, Tahlil, Foyda va AI hisoboti shundan oladi.
   *  profit = bizga qolgani; unknown = tannarxi yozilmagan (foydaga qo'shilmaydi). VPN o'zimizniki: tannarxsiz. */
  function deals(from = 0, userId = 0): Deal[] {
    const out: Deal[] = [], adm = new Set(config.adminIds), w = userId ? ' AND %=' + Math.trunc(userId) : '', by = (c: string) => w.replace('%', c);
    for (const r of all<any>(`SELECT r.*, l.title, l.kind, l.meta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.status!='cancelled' AND r.created_at>=?${by('r.renter_id')}`, from)) {
      const ma = /"marketapp"/.test(String(r.meta)), free = setting(`coin_rental_${r.id}`, 0) === 1, cost = setting(`ma_cost_${r.id}`, 0), p2p = !ma && !adm.has(r.owner_id), sp = split(r.rent, r.owner_id);
      const income = free ? 0 : p2p ? r.fee + sp.platform : r.rent - sp.vat + r.fee, unknown = ma && !cost;
      out.push({ cat: ma ? 'Marketapp ijarasi' : p2p ? "Odamlar e'lonidan ulush" : "O'z narsalaringiz ijarasi", rental: true, id: r.id, key: 'l' + r.listing_id, item: r.listing_id, title: r.title, kind: r.kind, user_id: r.renter_id, created_at: r.created_at, days: r.days, total: free ? 0 : r.total, vat: free ? 0 : sp.vat, income, cost, unknown, free, profit: unknown ? 0 : income - cost });
    }
    for (const o of all<any>(`SELECT id,user_id,title,price,meta,created_at FROM orders WHERE status='done' AND created_at>=?${by('user_id')}`, Math.max(from, setting('stat_from', 0)))) {
      const vpn = /^VPN/i.test(o.title), cat = vpn ? 'VPN' : /^[\d.]+ TON$/.test(o.title) ? 'TON' : /Stars$/.test(o.title) ? 'Stars' : /^Premium/.test(o.title) ? 'Premium' : /^Raqam:/.test(o.title) ? 'Raqamlar' : /^Reklama: /.test(o.title) ? 'Reklama' : /^Telegram sovg/.test(o.title) ? "Oddiy sovg'alar" : /"game"/.test(String(o.meta)) ? 'Donat' : 'Boshqa';
      let cost = setting(`ocost_${o.id}`, 0);
      if (!cost && cat === 'Donat') { try { const p = get<any>('SELECT cost,cur FROM donat_packs WHERE id=?', JSON.parse(o.meta).pack); if (p?.cost > 0 && p.cur) cost = donatCostSom(p.cost, p.cur); } catch { /* yo'q */ } }
      const unknown = !cost && !vpn && cat !== 'Reklama';
      out.push({ cat, rental: false, id: o.id, key: 'o' + o.title, item: 0, title: o.title, kind: cat, user_id: o.user_id, created_at: o.created_at, days: 0, total: o.price, vat: 0, income: o.price, cost, unknown, free: false, profit: unknown ? 0 : o.price - cost });
    }
    for (const x of all<any>(`SELECT id,user_id,amount,created_at FROM ledger WHERE kind='subscription' AND amount<0 AND created_at>=?${by('user_id')}`, from)) out.push({ cat: 'Pro obuna', rental: false, id: x.id, key: 'pro', item: 0, title: 'Pro obuna', kind: 'Pro obuna', user_id: x.user_id, created_at: x.created_at, days: 0, total: -x.amount, vat: 0, income: -x.amount, cost: 0, unknown: false, free: false, profit: -x.amount });
    return out.sort((a, b) => b.created_at - a.created_at || b.id - a.id);
  }
  /** Tekin berilgan pul (referal, sovrin, promokod): foydadan ayriladi */
  const given = (from: number) => all<{ created_at: number; amount: number }>("SELECT created_at, amount FROM ledger WHERE kind IN ('referral','prize','promo') AND created_at>=?", from);

  /** Sotuvlar hisoboti: eng ko'p sotilganlar + har bir sotuv bo'yicha taqsimot (QQS / Marketapp / foyda). */
  function sales(days: number) {
    const from = days > 0 ? now() - days * 86400 : 0;
    const rows = deals(from), sum = (k: 'total' | 'vat' | 'cost' | 'profit') => Math.round(rows.reduce((a, r) => a + (r.unknown && k === 'cost' ? 0 : r[k]), 0));
    const group = (key: (r: Deal) => string) => { const m = new Map<string, any>(); for (const r of rows) { const k = key(r), e = m.get(k) || { id: k, cat: r.cat, title: r.title, kind: r.kind, n: 0, total: 0, profit: 0, unknown: 0 }; e.n++; e.total += r.total; e.profit += r.profit; if (r.unknown) e.unknown++; m.set(k, e); } return [...m.values()]; };
    const gave = given(from).reduce((a, x) => a + x.amount, 0), names = new Map(all<any>('SELECT id, first_name, username FROM users').map(u => [u.id, u]));
    return { count: rows.length, total: sum('total'), vat: sum('vat'), cost: sum('cost'), given: gave, profit: sum('profit') - gave, unknown: rows.filter(r => r.unknown).length, cats: group(r => r.cat).sort((a, b) => b.profit - a.profit),
      top: group(r => r.key).sort((a, b) => b.n - a.n || b.total - a.total).slice(0, 15), rows: rows.slice(0, 200).map(r => ({ ...r, first_name: names.get(r.user_id)?.first_name ?? '', username: names.get(r.user_id)?.username ?? null })) };
  }

  /** One user with history, for the admin user card. */
  function userCard(id: number) {
    const u = user(id); if (!u) throw new AppError('Topilmadi', 404);
    const rentalsAs = (role: 'renter_id' | 'owner_id') => all(`SELECT r.id, r.status, r.days, r.total, r.rent, r.fee, r.created_at, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.${role}=? ORDER BY r.id DESC LIMIT 20`, id)
      .map((r: any) => { const vat = split(r.rent).vat, cost = setting(`ma_cost_${r.id}`, 0), live = r.status !== 'cancelled'; return { ...r, vat, cost, profit: live ? r.total - vat - cost : 0 }; });
    return {
      user: u, asRenter: rentalsAs('renter_id'), asOwner: rentalsAs('owner_id'), ledger: all('SELECT * FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 30', id),
      spent: (get<{ c: number | null }>("SELECT SUM(total) c FROM rentals WHERE renter_id=? AND status!='cancelled'", id)?.c ?? 0) + (get<{ c: number | null }>("SELECT SUM(price) c FROM orders WHERE user_id=? AND status IN ('done','pending')", id)?.c ?? 0),
      orders: all('SELECT id,title,price,status,created_at FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 20', id),
      referrals: get<{ c: number }>('SELECT COUNT(*) c FROM users WHERE referrer_id=?', id)?.c ?? 0,
      sums: (() => { const rows = rentalsAs('renter_id').filter((r: any) => r.status !== 'cancelled'); const t = (k: string) => rows.reduce((a: number, r: any) => a + r[k], 0); return { total: t('total'), vat: t('vat'), cost: t('cost'), profit: t('profit') }; })(),
    };
  }

  /** Admin: user overview — how many signed up, how many are active, buyers, subscribers. */
  function userStats(t = now()) {
    const n = (sql: string, ...a: any[]) => (get<{ c: number | null }>(sql, ...a)!.c ?? 0);
    const TZ = 5 * 3600, today0 = Math.floor((t + TZ) / DAY) * DAY - TZ;
    return {
      total: n('SELECT COUNT(*) c FROM users'), unchecked: n('SELECT COUNT(*) c FROM users WHERE member_at=0'), left: n('SELECT COUNT(*) c FROM users WHERE member_left=1'),
      ...(() => { const by = (m: number) => { const c = (from: number) => n('SELECT COUNT(*) c FROM users WHERE member=? AND member_at>0 AND created_at>=?', m, from); return { all: c(0), today: c(today0), d7: c(t - 7 * DAY), d30: c(t - 30 * DAY) }; }; return { members: by(1), starts: by(0) }; })(),
      newToday: n('SELECT COUNT(*) c FROM users WHERE created_at>=?', today0), new7: n('SELECT COUNT(*) c FROM users WHERE created_at>=?', t - 7 * DAY), new30: n('SELECT COUNT(*) c FROM users WHERE created_at>=?', t - 30 * DAY),
      active24: n('SELECT COUNT(*) c FROM users WHERE last_seen>=?', t - DAY), active7: n('SELECT COUNT(*) c FROM users WHERE last_seen>=?', t - 7 * DAY), active30: n('SELECT COUNT(*) c FROM users WHERE last_seen>=?', t - 30 * DAY),
      online: n('SELECT COUNT(*) c FROM users WHERE last_seen>=?', t - 300),
      buyers: n("SELECT COUNT(DISTINCT renter_id) c FROM rentals WHERE status!='cancelled'"),
      repeat: n("SELECT COUNT(*) c FROM (SELECT renter_id FROM rentals WHERE status!='cancelled' GROUP BY renter_id HAVING COUNT(*)>=2)"),
      withBalance: n('SELECT COUNT(*) c FROM users WHERE balance>0'), balances: n('SELECT SUM(balance) c FROM users'),
      subs: n('SELECT COUNT(*) c FROM users WHERE sub_until>?', t), subsAuto: n('SELECT COUNT(*) c FROM users WHERE sub_until>? AND sub_auto=1', t),
      sources: all<any>("SELECT src, COUNT(*) users, SUM(member) members, SUM(last_seen>=?) active7, SUM(EXISTS(SELECT 1 FROM rentals r WHERE r.renter_id=users.id AND r.status!='cancelled') OR EXISTS(SELECT 1 FROM topups tp WHERE tp.user_id=users.id AND tp.status='approved')) buyers FROM users WHERE src<>'' GROUP BY src ORDER BY users DESC LIMIT 30", t - 7 * DAY),
      referred: n('SELECT COUNT(*) c FROM users WHERE referrer_id IS NOT NULL'), debtors: n('SELECT COUNT(*) c FROM users WHERE balance<0'), debt: n('SELECT COALESCE(-SUM(balance),0) c FROM users WHERE balance<0'), banned: n('SELECT COUNT(*) c FROM users WHERE banned=1'),
    };
  }


  /** Admin: reklama kanallari — havola, kirganlar, daromad (xizmat haqi + komissiya + obuna − Marketapp tannarxi), xarajat va foyda. */
  function adChannels(t = now()) {
    const srcs = all<any>("SELECT src FROM users WHERE src<>'' GROUP BY src").map(x => x.src as string);
    const rows = all<any>('SELECT * FROM ad_channels'), gone = new Set(rows.filter(r => r.hidden).map(r => r.src as string));
    const reg = new Map(rows.filter(r => !r.hidden).map(r => [r.src as string, r]));
    for (const k of srcs) if (!reg.has(k) && !gone.has(k)) reg.set(k, { src: k, title: k, cost: 0, created_at: 0, pct: 5, paid: 0 });
    const periods: [string, number][] = [['d7', t - 7 * DAY], ['d30', t - 30 * DAY], ['all', 0]];
    return [...reg.values()].map(c => {
      const us = all<any>('SELECT id, last_seen, created_at, member FROM users WHERE src=?', c.src);
      const p: Record<string, { users: number; members: number; active: number; buyers: number; income: number }> = {};
      for (const [k, from] of periods) p[k] = { users: us.filter(u => u.created_at >= from).length, members: us.filter(u => u.created_at >= from && u.member).length, active: us.filter(u => u.created_at >= from && u.last_seen >= t - 7 * DAY).length, buyers: 0, income: 0 };
      for (const u of us) {
        const rs = deals(0, u.id); // ijara, Stars, donat, raqam, VPN, Pro: hammasi
        const top = get<{ c: number }>("SELECT COUNT(*) c FROM topups WHERE user_id=? AND status='approved'", u.id)!.c;
        for (const [k, from] of periods) {
          if (u.created_at < from) continue;
          if (rs.length || top) p[k].buyers++;
          for (const r of rs) if (r.created_at >= from) p[k].income += Math.round(r.profit);
        }
      }
      return { src: c.src, title: c.title || c.src, cost: c.cost, created_at: c.created_at, link: `https://t.me/${config.botUsername}?start=src_${c.src}`, p, profit: p.all.income - c.cost, pct: c.pct ?? 5, paid: c.paid ?? 0, owed: Math.max(0, Math.round(Math.max(0, p.all.income - c.cost) * (c.pct ?? 5) / 100) - (c.paid ?? 0)), share: Math.round(Math.max(0, p.all.income - c.cost) * (c.pct ?? 5) / 100) };
    }).sort((a, b) => b.p.all.users - a.p.all.users || b.created_at - a.created_at);
  }
  function adSave(src: string, title: string, cost: number, fresh = false, pct = -1) {
    src = String(src || '').replace(/[^A-Za-z0-9_]/g, '').slice(0, 32);
    if (!src) throw new AppError("Havola nomi kerak (lotin harf, raqam, _ )");
    if (fresh && (get('SELECT 1 x FROM ad_channels WHERE src=?', src) || get("SELECT 1 x FROM users WHERE src=? LIMIT 1", src))) { let n = 2; while (get('SELECT 1 x FROM ad_channels WHERE src=?', `${src}_${n}`) || get('SELECT 1 x FROM users WHERE src=? LIMIT 1', `${src}_${n}`)) n++; src = `${src}_${n}`.slice(0, 32); }
    const pc = pct >= 0 ? Math.min(100, Math.round(pct)) : -1;
    run('INSERT INTO ad_channels(src,title,cost,created_at,pct) VALUES(?,?,?,?,?) ON CONFLICT(src) DO UPDATE SET hidden=0, title=excluded.title, cost=excluded.cost, pct=CASE WHEN ? >= 0 THEN ? ELSE pct END', src, String(title || src).slice(0, 60), Math.max(0, Math.round(Number(cost) || 0)), now(), pc >= 0 ? pc : setting('ad_pct', 5), pc, pc);
    return { ok: true, src };
  }
  function adPay(src: string, amount: number) {
    const a = Math.round(Number(amount) || 0); if (a <= 0) throw new AppError("Summa noto'g'ri");
    run('UPDATE ad_channels SET paid=paid+? WHERE src=?', a, String(src)); return { ok: true };
  }
  function adDelete(src: string) { src = String(src); run('INSERT INTO ad_channels(src,hidden,created_at) VALUES(?,1,?) ON CONFLICT(src) DO UPDATE SET hidden=1', src, now()); return { ok: true }; }

  /** Admin gift: coins, subscription days, balance or a free-gift voucher. */
  function giveGift(userId: number, type: string, amount: number) {
    amount = Math.round(amount);
    const u = user(userId); if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
    if (type === 'coins') {
      if (!amount) throw new AppError('Miqdor 0 bo\'lmasligi kerak');
      run('UPDATE users SET coins=MAX(0,coins+?) WHERE id=?', amount, userId);
      if (amount > 0) notify(userId, `🎁 Admin sizga ${amount} coin sovg'a qildi.`);
    } else if (type === 'sub') {
      if (amount < 1 || amount > 365) throw new AppError('Kun 1–365 bo\'lishi kerak');
      const base = Math.max(now(), (u as any).sub_until ?? 0);
      run('UPDATE users SET sub_until=? WHERE id=?', base + amount * DAY, userId);
      notify(userId, `⭐ Admin sizga ${amount} kunlik obuna sovg'a qildi.`);
    } else if (type === 'voucher') {
      run('INSERT INTO settings(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=1', `gift_voucher_${userId}`);
      notify(userId, '🎁 Admin sizga 1 kunlik bepul gift sovg\'a qildi. Ilovada «Kunlik coin» bo\'limidan oling.');
    } else if (type === 'number') {
      run('INSERT INTO settings(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=1', `number_voucher_${userId}`);
      notify(userId, '🎁 Admin sizga bepul raqam sovg\'a qildi. Ilovada «Kunlik coin» bo\'limidan oling.');
    } else throw new AppError('Noma\'lum sovg\'a turi');
    return user(userId)!;
  }

  /** Telegram ids a broadcast should reach. */
  function audience(kind: 'all' | 'renters' | 'owners'): number[] {
    const sql = kind === 'renters' ? 'SELECT DISTINCT u.id FROM users u JOIN rentals r ON r.renter_id=u.id WHERE u.banned=0'
      : kind === 'owners' ? 'SELECT DISTINCT u.id FROM users u JOIN listings l ON l.owner_id=u.id WHERE u.banned=0' : 'SELECT id FROM users WHERE banned=0';
    return all<{ id: number }>(sql).map(r => r.id);
  }

  /** Wipes rentals, ledger and top-ups and zeroes balances; users, listings, banners and settings stay. */
  /** keepActive: hali tugamagan (kutilmoqda/faol/qaytarilmagan) ijaralar o'chmaydi — odamlar pulini va narsasini yo'qotmaydi */
  function reset(keepBalances = false, keepActive = true) {
    tx(db, () => {
      const bal = keepBalances ? all<{ id: number; balance: number }>('SELECT id, balance FROM users WHERE balance<>0') : [];
      run(keepActive ? "DELETE FROM rentals WHERE status IN ('returned','cancelled')" : 'DELETE FROM rentals'); run('DELETE FROM ledger');
      // Hal qilinmagan yechish, to'ldirish va qarz: odamning puli yoki garovi turibdi, hisobot bilan birga yo'qolmasin
      run(keepActive ? "DELETE FROM topups WHERE status<>'pending'" : 'DELETE FROM topups'); run(keepActive ? "DELETE FROM withdrawals WHERE status<>'pending'" : 'DELETE FROM withdrawals');
      run(keepActive ? "DELETE FROM loans WHERE status NOT IN ('requested','active','repaid')" : 'DELETE FROM loans');
      run("DELETE FROM settings WHERE key LIKE 'lrem_%' OR key LIKE 'rem_%' OR key LIKE 'later_fee_%'");
      run('UPDATE users SET balance=0, referral_paid=0');
      // Balanslar saqlansa: hisobot 0 dan boshlanadi, lekin har kimning pul qoldig'i "boshlang'ich qoldiq" yozuvi bilan qoladi
      for (const u of bal) { run('UPDATE users SET balance=? WHERE id=?', u.balance, u.id); ledger(u.id, 0, 'opening', null, `Boshlang'ich qoldiq ${u.balance}`); }
      setKey('stat_from', String(now())); // buyurtmalar o'chmaydi (mijoz tarixi), lekin hisobot 0 dan boshlanadi
      run('DELETE FROM promo_uses'); run('UPDATE promo_codes SET used=0');
      run("DELETE FROM settings WHERE key LIKE 'ma_cost_%' OR key LIKE 'ma_paid_%' OR key LIKE 'ma_spent_%'");
      run("UPDATE listings SET status='active' WHERE status='rented' AND id NOT IN (SELECT listing_id FROM rentals WHERE status IN ('pending','active','ended'))");
    });
  }

  /** Bir martalik: o'chib ketgan faol ijaralarni qo'lda tiklash. Qator: "<@username yoki ID> <e'lon ID> <qolgan kun>". Pul olinmaydi (odam allaqachon to'lagan). */
  function restoreRentals(text: string) {
    const out: string[] = []; let ok = 0;
    for (const raw of String(text || '').split('\n')) {
      const line = raw.trim(); if (!line) continue;
      const m = line.match(/^(@?[A-Za-z0-9_]{3,})\s+#?(\d+)\s+(\d+(?:[.,]\d+)?)\s*(?:kun)?$/i);
      if (!m) { out.push(`❌ ${line} — format noto'g'ri`); continue; }
      const u = /^\d+$/.test(m[1]) ? user(Number(m[1])) : get<User>('SELECT * FROM users WHERE LOWER(username)=?', m[1].replace(/^@/, '').toLowerCase());
      const l = get<Listing>('SELECT * FROM listings WHERE id=?', Number(m[2]));
      const days = Number(m[3].replace(',', '.'));
      if (!u) { out.push(`❌ ${line} — foydalanuvchi topilmadi`); continue; }
      if (!l) { out.push(`❌ ${line} — e'lon topilmadi`); continue; }
      if (!(days > 0 && days <= 400)) { out.push(`❌ ${line} — kun noto'g'ri`); continue; }
      if (get("SELECT 1 FROM rentals WHERE listing_id=? AND status IN ('pending','active','ended')", l.id)) { out.push(`⚠️ ${line} — bu e'lon allaqachon ijarada`); continue; }
      const t = now();
      tx(db, () => {
        run("INSERT INTO rentals(listing_id,renter_id,owner_id,days,rent,fee,total,status,created_at,minutes,deposit,starts_at,ends_at) VALUES(?,?,?,?,0,0,0,'active',?,0,0,?,?)", l.id, u.id, l.owner_id, Math.max(1, Math.ceil(days)), t, t, t + Math.round(days * 86400));
        run("UPDATE listings SET status='rented' WHERE id=?", l.id);
      });
      ok++; out.push(`✅ ${u.first_name} → ${l.title}, ${days} kun`);
    }
    return { ok, report: out };
  }

  /** Price hint for new listings: median of the active listings of the same kind (fallback defaults). */
  function priceHint(kind: string, ownerId = 0) {
    const rows = all<{ p: number }>("SELECT price_per_day p FROM listings WHERE kind=? AND status!='hidden' ORDER BY price_per_day", kind);
    const def: Record<string, number> = { username: 5000, gift: 3000, number: 4000, other: 2000 };
    const median = rows.length ? rows[Math.floor(rows.length / 2)].p : (def[kind] ?? 3000);
    const round = (n: number) => Math.max(100, Math.round(n / 100) * 100);
    const f = fees(), pct = ownerPctOf(ownerId);
    return { kind, count: rows.length, min: rows[0]?.p ?? null, max: rows.at(-1)?.p ?? null, suggested: round(median), options: [round(median * 0.7), round(median), round(median * 1.5)], ownerPct: 100 - pct, platformPct: pct, vatPct: f.vatPct };
  }

  // ---------- Garov evaziga qarz: gift/username/NFT garovga, eng arzon (floor) narxdan LTV%; admin garovni qo'lda tekshirib tasdiqlaydi ----------
  const LOAN_TIERS = [7, 14, 21, 31];
  const loanPct = (days: number) => setting(`loan_pct_${days}`, ({ 7: 10, 14: 20, 21: 25, 31: 30 } as Record<number, number>)[days] ?? 30);
  const loanCfg = () => ({ on: setting('loan_on', 1) === 1, ltv: Math.min(90, Math.max(1, setting('loan_ltv', 40))), max: Math.max(0, setting('loan_max', 500000)), min: Math.max(1000, setting('loan_min', 20000)), latePct: setting('loan_late_pct', 10), lateDays: Math.max(1, setting('loan_late_days', 2)), forfeitDays: Math.max(1, setting('loan_forfeit_days', 5)), tiers: LOAN_TIERS.map(d => ({ days: d, pct: loanPct(d) })) });
  /** Qaytarish summasi: asosiy + xizmat + muddat o'tgach har `lateDays` kunga `latePct`% (asosiy summadan) */
  function loanDue(l: { amount: number; fee: number; status?: string; due_at?: number | null }, t = now()) {
    let late = 0;
    if (l.status === 'active' && l.due_at && t > l.due_at) { const c = loanCfg(); late = Math.round(l.amount * c.latePct / 100) * Math.floor((t - l.due_at) / (c.lateDays * 86400)); }
    return l.amount + l.fee + late;
  }
  function loanOffer(appraisal: number) {
    const c = loanCfg(); const amount = Math.min(c.max, Math.floor(Math.max(0, appraisal) * c.ltv / 100 / 1000) * 1000);
    return { amount, ltv: c.ltv, tiers: c.tiers.map(x => { const fee = Math.round(amount * x.pct / 100); return { ...x, fee, total: amount + fee }; }) };
  }
  /** Garov qoidalari — foydalanuvchi o'qib, galochka qo'yadi; matn so'rov bilan birga saqlanadi (nizo bo'lsa dalil) */
  function loanRules() {
    const c = loanCfg();
    return [
      "Garovni (gift/username/raqam) avval biz ko'rsatgan hisobga o'tkazasiz. Biz qabul qilib tekshirgach, qarz puli balansingizga tushadi. O'tkazmaguncha pul berilmaydi.",
      `Qarz summasi garov bahosining ${c.ltv}% igacha. Xizmat haqi muddatga qarab: ${c.tiers.map(x => `${x.days} kun — ${x.pct}%`).join(', ')}.`,
      "Pulni balansdan yoki naqt kartaga yechib olishingiz mumkin (karta o'tkazmasini admin qo'lda bajaradi).",
      "Qarzni muddat ichida balansdan to'liq qaytarasiz. To'liq to'langach garov sizga qaytariladi.",
      `Muddat o'tib ketsa har ${c.lateDays} kunga qarz summasining ${c.latePct}% qo'shiladi.`,
      `Muddatdan ${c.forfeitDays} kun o'tib ham to'lanmasa, garov to'liq bizning mulkimizga o'tadi va qaytarilmaydi. Garovning bozor narxi qarzdan yuqori bo'lsa ham, farq qaytarilmaydi va qo'shimcha da'vo qilinmaydi.`,
      "Garov faqat o'zingizga tegishli ekanini, u o'g'irlangan yoki boshqa odamniki emasligini, boshqa joyda garovga qo'yilmaganini tasdiqlaysiz.",
      "Bu qoidalarni to'liq o'qib chiqdim va rozi ekanimni tasdiqlayman.",
    ];
  }
  function loanRequest(userId: number, kind: string, item: string, appraisal: number, days = 7, agree = false) {
    if (!agree) throw new AppError("Garov qoidalarini o'qib, galochka qo'yishingiz kerak");
    if (!LOAN_TIERS.includes(days)) days = 7;
    const c = loanCfg();
    if (!c.on) throw new AppError("Garov evaziga qarz hozircha o'chiq");
    item = String(item || '').trim().slice(0, 200); if (item.length < 3) throw new AppError('Garovga qo\'yiladigan narsani yozing (nom yoki havola)');
    if (!['gift', 'username', 'number', 'other'].includes(kind)) kind = 'other';
    return tx(db, () => {
      const u = user(userId); if (!u || u.banned) throw new AppError('Hisobingiz bloklangan', 403);
      if (get('SELECT 1 FROM loans WHERE user_id=? AND status IN (\'requested\',\'active\')', userId)) throw new AppError('Sizda tugallanmagan qarz so\'rovi bor');
      const o = loanOffer(appraisal), tr = o.tiers.find(x => x.days === days)!;
      const id = Number(run('INSERT INTO loans(user_id,kind,item,appraisal,amount,fee,days,status,created_at,accepted_at,terms) VALUES(?,?,?,?,?,?,?,?,?,?,?)', userId, kind, item, Math.round(appraisal) || 0, o.amount, tr.fee, days, 'requested', now(), now(), loanRules().map((x, i) => `${i + 1}. ${x}`).join('\n')).lastInsertRowid);
      for (const a of config.adminIds) notify(a, `🏦 Garov evaziga qarz #${id}: ${u.first_name}\n${kind}: ${item}\nBaho: ${Math.round(appraisal) || 'qo\'lda'} so'm, taklif: ${o.amount} so'm, ${days} kun\nAdmin panel → Keyin to'laysiz`);
      return get<any>('SELECT * FROM loans WHERE id=?', id);
    });
  }
  /** Admin: garov egasidan qabul qilinganini tekshirgach tasdiqlaydi (summani o'zgartirishi mumkin) yoki rad etadi */
  function loanDecide(id: number, approve: boolean, amount?: number, note = '') {
    return tx(db, () => {
      const l = get<any>('SELECT * FROM loans WHERE id=?', id);
      if (!l || l.status !== 'requested') throw new AppError("So'rov topilmadi yoki allaqachon ko'rilgan", 404);
      if (!approve) { run("UPDATE loans SET status='rejected', note=?, decided_at=? WHERE id=?", String(note).slice(0, 200), now(), id); notify(l.user_id, `❌ Garov evaziga qarz so'rovingiz rad etildi.${note ? '\n' + note : ''}`); return get<any>('SELECT * FROM loans WHERE id=?', id); }
      const c = loanCfg(); const amt = Math.round(Number(amount ?? l.amount));
      if (!(amt >= 1000) || amt > c.max) throw new AppError(`Summa 1000 dan ${c.max} gacha bo'lishi kerak`);
      const fee = Math.round(amt * loanPct(l.days) / 100), due = now() + l.days * 86400;
      run("UPDATE loans SET status='active', amount=?, fee=?, note=?, decided_at=?, due_at=? WHERE id=?", amt, fee, String(note).slice(0, 200), now(), due, id);
      ledger(l.user_id, amt, 'loan', id, 'Garov evaziga qarz');
      notify(l.user_id, `✅ Qarz tasdiqlandi: ${amt} so'm balansingizda. Naqt kartaga yechib olishingiz mumkin.\nQaytarish: ${amt + fee} so'm, muddat ${l.days} kun. Kechiksangiz har ${c.lateDays} kunga +${c.latePct}% qo'shiladi, ${c.forfeitDays} kundan keyin garov bizda qoladi. Ilova → Profil → Garov qarzi.`);
      return get<any>('SELECT * FROM loans WHERE id=?', id);
    });
  }
  /** Foydalanuvchi balansidan to'liq qaytaradi; admin garovni qaytaradi (loanClose) */
  function loanRepay(userId: number, id: number) {
    return tx(db, () => {
      const l = get<any>('SELECT * FROM loans WHERE id=? AND user_id=?', id, userId);
      if (!l || l.status !== 'active') throw new AppError('Faol qarz topilmadi', 404);
      const due = loanDue(l), u = user(userId)!;
      if (u.balance < due) throw new AppError(`Qaytarish uchun balansda ${due} so'm bo'lishi kerak (hozir ${Math.max(0, u.balance)})`);
      ledger(userId, -due, 'loan_repay', id, 'Garov qarzini qaytarish');
      run("UPDATE loans SET status='repaid', closed_at=? WHERE id=?", now(), id);
      for (const a of config.adminIds) notify(a, `💰 Garov qarzi #${id} qaytarildi (${due} so'm). Garovni egasiga qaytaring: ${l.item}\nAdmin panel → Keyin to'laysiz → «Garov qaytarildi»`);
      notify(userId, `✅ Qarz to'liq qaytarildi. Garovingiz tez orada o'zingizga qaytariladi.`);
      return get<any>('SELECT * FROM loans WHERE id=?', id);
    });
  }
  function loanCancel(userId: number, id: number) {
    const r = run("UPDATE loans SET status='cancelled', closed_at=? WHERE id=? AND user_id=? AND status='requested'", now(), id, userId);
    if (!r.changes) throw new AppError('Bekor qilib bo\'lmaydi'); return { ok: true };
  }
  /** Admin: 'returned' = garov egasiga qaytarildi (faqat to'langanlar), 'forfeit' = muddat o'tdi, garov bizda qoladi */
  function loanClose(id: number, how: 'returned' | 'forfeit') {
    const l = get<any>('SELECT * FROM loans WHERE id=?', id);
    if (!l) throw new AppError('Topilmadi', 404);
    if (how === 'returned') { if (l.status !== 'repaid') throw new AppError("Avval qarz qaytarilishi kerak"); run("UPDATE loans SET status='returned' WHERE id=?", id); notify(l.user_id, '🔓 Garovingiz qaytarildi.'); }
    else { if (l.status !== 'active') throw new AppError('Faol qarz emas'); run("UPDATE loans SET status='forfeited', closed_at=? WHERE id=?", now(), id); notify(l.user_id, "⚠️ Qarz muddati o'tdi — garov hisobiga qoldirildi."); }
    return get<any>('SELECT * FROM loans WHERE id=?', id);
  }
  const myLoans = (userId: number) => all<any>('SELECT * FROM loans WHERE user_id=? ORDER BY id DESC LIMIT 20', userId).map(l => ({ ...l, total: loanDue(l) }));
  /** Muddatga 2 kun / 1 kun qolganda va o'tganda eslatma (har biri bir marta) */
  function loanReminders(t = now()) {
    for (const l of all<any>("SELECT * FROM loans WHERE status='active'")) {
      if (t > l.due_at + loanCfg().forfeitDays * 86400) { run("UPDATE loans SET status='forfeited', closed_at=? WHERE id=?", t, l.id); notify(l.user_id, `⚠️ Garov qarzi #${l.id} muddatida qaytarilmadi — garov (${l.item}) admin hisobiga o'tdi.`); for (const a of config.adminIds) notify(a, `🔒 Garov qarzi #${l.id} muddatida to'lanmadi. Garov sizniki: ${l.item} (user ${l.user_id}). Uni o'zingizga o'tkazib oling.`); continue; }
      const left = l.due_at - t, key = left <= 0 ? 'od' : left <= 86400 ? 'd1' : left <= 2 * 86400 ? 'd2' : '';
      if (!key || get('SELECT 1 FROM settings WHERE key=?', `lrem_${l.id}_${key}`)) continue;
      run('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)', `lrem_${l.id}_${key}`, '1');
      notify(l.user_id, key === 'od' ? `⚠️ Garov qarzi #${l.id} muddati tugadi! Hozir ${loanDue(l, t)} so'm (har ${loanCfg().lateDays} kunga +${loanCfg().latePct}% qo'shiladi). ${loanCfg().forfeitDays} kundan keyin garov bizda qoladi.` : `⏰ Garov qarzi #${l.id}: ${key === 'd1' ? '1' : '2'} kundan kamroq vaqt qoldi. Qaytarish: ${loanDue(l)} so'm.`);
      if (key === 'od') for (const a of config.adminIds) notify(a, `⚠️ Garov qarzi #${l.id} muddati o'tdi (user ${l.user_id}).`);
    }
  }

  return { drawPrize, partRefund, inBundle, botStock, donatFor, gasTon, deals, given, undoOrder, undoRenewal, setMember, ruSplit, maCost, regional, regionalListing, setDiscount, nyJoined, nyGiftCap, nyCfg, nyContest, nyVisible, nyVoucher, nyGiftOk, claimNyGift, payNy, donatCostSom, donatPrice, donatBoth, donatSeed, donatAgain, rubRate, proMiss, proStat, reviewListing, donatAddAuto, donatCost, donatCatalog, donatSave, donatDelete, donatOrder, adChannels, adSave, adPay, adDelete, restoreRentals, loanRules, debtOverdue, loanDue, loanCfg, loanOffer, loanRequest, loanDecide, loanRepay, loanCancel, loanClose, myLoans, loanReminders, laterQuote, rentLater, creditInfo, creditLimit, debtOf, expiryReminders, subGifts, claimSubGift, waitSubGift, subGiftWaiters, perkOf, capFor, subInfo, buySub, setSubAuto, subRenewalsDue, setAutoRenew, renewQuote, applyRenewal, renewalsDue, tierCap, daily, checkin, coinShop, rentWithCoins, claimGiftVoucher, claimVoucher, products, saveProduct, createOrder, createDirectOrder, decideOrder, facets, hooks, cashiers, sales, priceHint, split, forfeitDeposit, reset, notify, analytics, userCard, userStats, giveGift, audience, get, all, run, fees, setting, textSetting, upsertUser, user, listListings, saveListing, quote, proSave, rent, confirmDelivered, confirmReturned, cancelRental, sweep, rentalsOf, top, createPromo, redeemPromo, contest, payPrizes, prizeCfg, requestTopup, decideTopup, requestWithdraw, decideWithdraw, withdrawable, canWithdraw, minWithdraw, adjustBalance, referralInfo, stats, ledger: (userId: number) => all('SELECT * FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 50', userId) };
}

export type Service = ReturnType<typeof makeService>;
