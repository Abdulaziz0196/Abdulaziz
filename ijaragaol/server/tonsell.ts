/**
 * TON SOTISH: mijoz so'm balansidan TON oladi, bot hamyonidan ko'rsatgan manziliga o'zi ketadi.
 * Yuborilgan TON qaytmaydi. Shuning uchun: kurs yangi bo'lishi shart, manzil va memo tekshiriladi, limitlar bor,
 * faqat haqiqatda to'langan pulga sotiladi (bonus, sovrin, promokodga emas), «bajarildi» esa TON zanjirda ko'ringach yoziladi.
 */
import { Address } from '@ton/ton';
import { AppError, type Service } from './service.ts';
import { costRate, tonPrice, tonRate, tonRateAge } from './marketapp.ts';
import type { FragWatch } from './fragwatch.ts';

const API = process.env.TONAPI_URL || 'https://tonapi.io', NANO = 1e9, STEP = 1e7; // eng kichik qadam 0.01 TON
export const TON_MIN = 0.5; // bundan kam bo'lsa tarmoq haqi foydani yeydi
const FRESH = 180_000; // kurs 3 daqiqadan eski bo'lsa sotilmaydi
export interface TonPay { dry: () => boolean; address: () => Promise<string | null>; sendTon: (to: string, nano: number, memo: string) => Promise<void> }
type Watch = Pick<FragWatch, 'begin' | 'sent' | 'drop' | 'state'>;

export function makeTonSell(svc: Service, pay: TonPay, watch: Watch, alert: (t: string) => void, fetcher: typeof fetch = fetch, market: () => Promise<number> = async () => { const v = await tonRate(); return tonRateAge() < FRESH ? v : 0; }, clock = () => Math.floor(Date.now() / 1000)) {
  svc.run("CREATE TABLE IF NOT EXISTS ton_sell(order_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, nano INTEGER NOT NULL, addr TEXT NOT NULL, memo TEXT NOT NULL DEFAULT '', unit INTEGER NOT NULL, at INTEGER NOT NULL)");
  const cfg = () => ({ tsOn: svc.setting('ton_sell', 1), tsAdd: Math.max(0, svc.setting('ton_sell_add', 3000)), tsMax: svc.setting('ton_sell_max', 5), tsDay: svc.setting('ton_sell_day', 20), tsKeep: svc.setting('ton_sell_keep', 2) });
  const on = () => cfg().tsOn === 1 && !pay.dry();
  /** Bizga 1 TON necha so'm va mijozga necha so'm. Kurs yo'q bo'lsa 0 */
  async function unit(uid: number) { const cost = costRate(svc, await market()); return cost > 0 ? { cost, price: svc.regional(uid, tonPrice(svc, cost)) } : { cost: 0, price: 0 }; }
  const total = (nano: number, price: number) => Math.ceil(nano / NANO * price / 100 - 1e-9) * 100;
  const f = (nano: number) => String(Math.round(nano / STEP) / 100);

  let bal: { v: number; t: number } | null = null;
  async function balance(fresh = false): Promise<number> { // nanoTON; bilib bo'lmasa -1
    if (!fresh && bal && Date.now() - bal.t < 30_000) return bal.v;
    const a = await pay.address(); if (!a) return -1;
    try { const r = await fetcher(`${API}/v2/accounts/${a}`, { signal: AbortSignal.timeout(6000) }), v = r.ok ? Number(((await r.json()) as any).balance) : NaN; if (!Number.isFinite(v)) return -1; bal = { v, t: Date.now() }; return v; } catch { return -1; }
  }
  const sum = (w: string, ...a: any[]) => Number(svc.get<any>(`SELECT COALESCE(SUM(s.nano),0) n FROM ton_sell s JOIN orders o ON o.id=s.order_id WHERE ${w}`, ...a)!.n);
  /** Hozir ko'pi bilan qancha sotish mumkin (nano) */
  const room = (have: number) => { const c = cfg(); return Math.max(0, Math.floor(Math.min(c.tsMax * NANO, c.tsDay * NANO - sum("o.status<>'refunded' AND s.at>?", clock() - 86400), have - c.tsKeep * NANO - 3e7 - sum("o.status='pending'")) / STEP) * STEP); };
  /** TON'ga aylantirsa bo'ladigan pul: to'ldirgani, ijaradan topgani va admin qo'shgani, minus oldin olgan TON'lari. Bonus kirmaydi */
  function real(uid: number): number {
    const r = svc.get<any>(`SELECT COALESCE(SUM(CASE WHEN kind IN ('topup','rent_payout','admin_adjust','withdraw','withdraw_refund') THEN amount
      WHEN kind='opening' THEN CAST(replace(note,'Boshlang''ich qoldiq ','') AS INTEGER)
      WHEN kind IN ('purchase','refund') AND (note GLOB '[0-9]* TON' OR note GLOB '[0-9]* TON (qaytarildi)') THEN amount ELSE 0 END),0) n FROM ledger WHERE user_id=?`, uid)!.n;
    return Math.max(0, Math.min(svc.user(uid)?.balance ?? 0, Number(r)));
  }
  const view = (o: any) => { const w = watch.state(o.id); return { id: o.id, ton: f(o.nano), price: o.price, address: o.addr, memo: o.memo, at: o.at, status: o.status as string, hash: w?.hash || '' }; };
  const Q = 'SELECT o.id, o.price, o.status, s.nano, s.addr, s.memo, s.at FROM ton_sell s JOIN orders o ON o.id=s.order_id WHERE s.user_id=?';
  async function info(uid: number) {
    if (!on()) return { on: false };
    const [u, have] = await Promise.all([unit(uid), balance()]), max = u.price && have >= 0 ? room(have) / NANO : 0;
    return { on: true, price: u.price, min: TON_MIN, max: max >= TON_MIN ? max : 0, can: real(uid), mine: svc.all<any>(Q + ' ORDER BY o.id DESC LIMIT 5', uid).map(view) };
  }
  const one = (uid: number, id: number) => { const o = svc.get<any>(Q + ' AND o.id=?', uid, id); if (!o) throw new AppError('Buyurtma topilmadi', 404); return view(o); };

  function parse(a: unknown): Address {
    const s = String(a ?? '').trim();
    if (/\.(ton|t\.me)$/i.test(s)) throw new AppError("Nom emas, hamyon manzilini yozing (UQ yoki EQ bilan boshlanadi)");
    try {
      if (!/^[A-Za-z0-9_+/=-]{48}$/.test(s)) throw 0;
      const p = Address.parseFriendly(s); if (p.isTestOnly || p.address.workChain !== 0) throw 0; // nazorat yig'indisi ham shu yerda tekshiriladi
      return p.address;
    } catch { throw new AppError("Manzil noto'g'ri. Hamyondan nusxalab qo'ying (UQ yoki EQ bilan boshlanadi)"); }
  }
  /** Manzil haqida zanjirdagi ma'lumot. O'qib bo'lmasa sotuv to'xtamaydi */
  async function look(a: Address): Promise<any> { try { const r = await fetcher(`${API}/v2/accounts/${a.toRawString()}`, { signal: AbortSignal.timeout(6000) }); return r.ok ? await r.json() : null; } catch { return null; } }

  async function order(uid: number, b: { ton?: unknown; address?: unknown; memo?: unknown; price?: unknown }) {
    if (!on()) throw new AppError('Xizmat hozir mavjud emas', 503);
    const nano = Math.round(Number(b.ton) * 100) * STEP, c = cfg();
    if (!(nano >= TON_MIN * NANO)) throw new AppError(`Eng kami ${TON_MIN} TON`);
    if (nano > c.tsMax * NANO) throw new AppError(`Bir martada ko'pi bilan ${c.tsMax} TON`);
    const to = parse(b.address), memo = String(b.memo ?? '').trim();
    if (memo && !/^[\p{L}\p{N} _.:#@/+=-]{1,100}$/u.test(memo)) throw new AppError("Memo'da faqat harf, raqam va oddiy belgilar bo'lsin");
    const own = await pay.address(); if (own && Address.parse(own).equals(to)) throw new AppError("Bu bizning hamyon manzilimiz. O'z hamyoningiz manzilini yozing");
    const [u, have, acc] = await Promise.all([unit(uid), balance(true), look(to)]);
    if (acc?.memo_required && !memo) throw new AppError("Bu birja manzili: memo (izoh) majburiy. Birjadan memo'ni nusxalab yozing, bo'lmasa TON yo'qoladi");
    if ((acc?.interfaces ?? []).some((x: string) => /^(jetton_|nft_)/.test(x))) throw new AppError("Bu hamyon emas, token manzili. O'z hamyoningiz manzilini yozing");
    if (!u.price || have < 0) throw new AppError("TON kursini ololmadik. Birozdan keyin urinib ko'ring", 503);
    const price = total(nano, u.price);
    if (!(Number(b.price) > 0) || price > Number(b.price)) throw new AppError("Kurs o'zgardi. Yangi narxni ko'rib, qayta bosing", 409);
    // Shu yerdan yuborish yozuvigacha await yo'q: limit, balans va ikki marta bosish poygasiz tekshiriladi
    if (svc.get("SELECT 1 x FROM ton_sell s JOIN orders o ON o.id=s.order_id WHERE s.user_id=? AND o.status='pending'", uid)) throw new AppError("Oldingi TON hali yuborilyapti. Bir daqiqa kuting", 409);
    if (room(have) < nano) throw new AppError(room(have) >= TON_MIN * NANO ? `Hozir ko'pi bilan ${f(room(have))} TON olish mumkin` : "Hozir TON tugagan. Birozdan keyin kiring", 503);
    const bl = svc.user(uid)?.balance ?? 0; if (bl >= price && real(uid) < price) throw new AppError(`TON faqat to'ldirilgan pulga beriladi, bonus pulga emas. Hozir shuncha pulingiz bor: ${real(uid)} so'm`, 403);
    const addr = to.toString({ bounceable: false }), title = `${f(nano)} TON`, o = svc.createDirectOrder(uid, title, price, addr);
    svc.run('INSERT INTO ton_sell(order_id,user_id,nano,addr,memo,unit,at) VALUES(?,?,?,?,?,?,?)', o.id, uid, nano, addr, memo, u.price, clock());
    svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ocost_${o.id}`, String(Math.round((nano / NANO + 0.006) * u.cost))); // tarmoq haqi bilan
    watch.begin(o.id, addr, nano); bal = null;
    // Javob kutilmaydi: hamyon navbati bir necha soniya olishi mumkin, holatni oyna o'zi so'rab turadi
    void pay.sendTon(addr, nano, memo).then(() => watch.sent(o.id), (e: any) => {
      if (e?.sent) return watch.sent(o.id); // ketgan-ketmaganini zanjir aytadi
      watch.drop(o.id); svc.decideOrder(o.id, false);
      alert(`⚠️ #${o.id} ${title} yuborilmadi: ${String(e?.message || e).slice(0, 200)}\nMijozga pul qaytarildi.`);
    }).catch(e => console.error('ton sotuv', (e as Error).message));
    return one(uid, o.id);
  }
  async function admin() {
    const u = on() || !pay.dry() ? await unit(0) : { cost: 0, price: 0 }, have = pay.dry() ? -1 : await balance();
    return { cfg: cfg(), dry: pay.dry(), cost: Math.round(u.cost), price: u.price, have: have < 0 ? null : have / NANO, room: have < 0 ? 0 : room(have) / NANO, day: sum("o.status<>'refunded' AND s.at>?", clock() - 86400) / NANO };
  }
  return { info, order, one, admin, real };
}
export type TonSell = ReturnType<typeof makeTonSell>;
