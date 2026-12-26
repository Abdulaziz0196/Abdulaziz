/**
 * Fulfilment of Marketapp-sourced rentals: pays Marketapp from a dedicated hot wallet and gives the renter access.
 * SAFE BY DEFAULT: no MARKETAPP_MNEMONIC (or MARKETAPP_DRY_RUN=1) means dry-run, per-payment and per-day TON caps apply, and the wallet seed
 * (MARKETAPP_MNEMONIC) is read from the server environment only. Use a SEPARATE wallet holding a few TON, never your main one.
 */
import { mnemonicToPrivateKey } from '@ton/crypto';
import { Cell, internal, SendMode, TonClient, WalletContractV4, WalletContractV5R1 } from '@ton/ton';
import { AppError, type Service } from './service.ts';
import { tonRate, costRate, resetRateCache, type Marketapp } from './marketapp.ts';

const API = process.env.TON_API_ENDPOINT || 'https://toncenter.com/api/v2/jsonRPC';
const BASE = process.env.MARKETAPP_BASE || 'https://api.marketapp.org';
const meta = (s: string | null | undefined): any => { try { return JSON.parse(s || '{}'); } catch { return {}; } };

export function makeMarketPay(svc: Service, ma: Marketapp, notify: (u: number, t: string) => void, adminIds: number[], env = process.env, fetcher: typeof fetch = fetch, getToken: () => string = () => '', sendLink?: (u: number, t: string, url: string) => Promise<unknown>, tick = 4000) {
  // Seed bo'lsa va MARKETAPP_DRY_RUN=1 deb majburlanmagan bo'lsa — haqiqiy to'lov (seed qo'yish = rozilik).
  const dry = () => env.MARKETAPP_DRY_RUN === '1' || !(env.MARKETAPP_MNEMONIC || '').trim();
  const maxTon = () => Number(env.MARKETAPP_MAX_TON || 5);
  const dailyTon = () => Number(env.MARKETAPP_DAILY_TON || 20);
  const tell = (t: string) => adminIds.forEach(a => notify(a, t));
  const today = () => 'ma_spent_' + new Date().toISOString().slice(0, 10);

  async function raw(path: string, body?: unknown): Promise<any> {
    const token = getToken() || env.MARKETAPP_TOKEN || '';
    if (!token) throw new AppError('MARKETAPP_TOKEN kiritilmagan', 503);
    const r = await fetcher(BASE + path, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: token, 'content-type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const txt = await r.text();
    if (r.status === 429) throw new AppError("Juda ko'p urinish bo'ldi. 5–10 daqiqadan keyin qayta urinib ko'ring", 429);
    if (!r.ok) throw new AppError(`Marketapp ${r.status}: ${txt.slice(0, 160)}`, 502);
    try { return JSON.parse(txt); } catch { return {}; }
  }

  async function wallet() {
    const words = (env.MARKETAPP_MNEMONIC || '').trim().split(/\s+/);
    if (words.length < 12) throw new AppError('MARKETAPP_MNEMONIC kiritilmagan', 503);
    const kp = await mnemonicToPrivateKey(words);
    const w = env.MARKETAPP_WALLET === 'v4' ? WalletContractV4.create({ publicKey: kp.publicKey, workchain: 0 }) : WalletContractV5R1.create({ publicKey: kp.publicKey, workchain: 0 });
    return { kp, w };
  }
  /** Bot hamyonining manzili (UQ…), admin panelda token olingan hamyon bilan solishtirish uchun. */
  async function address(): Promise<string | null> {
    try { return (await wallet()).w.address.toString({ bounceable: false }); } catch { return null; }
  }

  let chain: Promise<unknown> = Promise.resolve(), lastSeq = -1, lastAt = 0;
  /** Hamyondan to'lovlar navbat bilan ketadi: ikkitasi bir vaqtda ketsa, bittasi blokcheynda yo'qolib qolardi */
  function sendTx(tx: Parameters<typeof sendNow>[0]): Promise<void> { const p = chain.then(() => sendNow(tx)); chain = p.catch(() => {}); return p; }
  async function sendNow(tx: { validUntil?: number; messages: { address: string; amount: string; payload?: string | null; stateInit?: string | null; bounce?: boolean; comment?: string }[] }) {
    const words = (env.MARKETAPP_MNEMONIC || '').trim().split(/\s+/);
    if (words.length < 12) throw new AppError('MARKETAPP_MNEMONIC kiritilmagan', 503);
    const kp = await mnemonicToPrivateKey(words);
    const w = env.MARKETAPP_WALLET === 'v4' ? WalletContractV4.create({ publicKey: kp.publicKey, workchain: 0 }) : WalletContractV5R1.create({ publicKey: kp.publicKey, workchain: 0 });
    const client = new TonClient({ endpoint: API, apiKey: env.TONCENTER_API_KEY });
    const c = client.open(w as any) as any;
    // toncenter (kalitsiz) soniyasiga 1 ta so'rov beradi: 429 bo'lsa kutib qayta uriniladi (so'rov qabul qilinmagan bo'ladi)
    const retry = async <T,>(fn: () => Promise<T>): Promise<T> => {
      for (let i = 0; ; i++) {
        try { return await fn(); } catch (e: any) {
          const st = e?.response?.status ?? e?.status;
          if (i >= 5 || !(st === 429 || st >= 500 || /429/.test(String(e?.message)))) throw e;
          await new Promise(r => setTimeout(r, 1500 * (i + 1)));
        }
      }
    };
    // Qoldiq boshqa manbadan (TonAPI) seqno bilan BIR VAQTDA olinadi: navbat kutilmaydi, Stars tezroq ketadi
    const quick = fetcher(`${process.env.TONAPI_URL || 'https://tonapi.io'}/v2/accounts/${w.address.toRawString()}`, { signal: AbortSignal.timeout(4000) }).then(async r => r.ok ? BigInt((await r.json() as any).balance) : null).catch(() => null);
    let seqno: number = await retry(() => c.getSeqno());
    for (let i = 0; seqno <= lastSeq && i < 20; i++) { await new Promise(r => setTimeout(r, 3000)); seqno = await retry(() => c.getSeqno()); } // oldingi to'lov blokka tushguncha
    if (seqno <= lastSeq) lastSeq = -1; // 1 daqiqada tushmadi: o'sha to'lov eskirgan, shu raqam bilan davom etamiz
    // IGNORE_ERRORS: hamyonda TON yetmasa tarmoq to'lovni JIMGINA tashlab ketadi. Shuning uchun oldindan qaraymiz
    const queued = Date.now() - lastAt < 60_000; // oldingi to'lov hozirgina ketgan: tez qoldiq eskirgan bo'lishi mumkin
    let bal = queued ? null : await quick;
    if (bal === null) { await new Promise(r => setTimeout(r, 1200)); bal = await retry(() => client.getBalance(w.address)).catch(() => null); }
    const need = tx.messages.reduce((a, m) => a + BigInt(m.amount), 0n) + 20_000_000n;
    if (bal !== null && bal < need) throw new AppError(`Bot hamyonida TON yetmaydi: kerak ${(Number(need) / 1e9).toFixed(2)}, bor ${(Number(bal) / 1e9).toFixed(2)} TON. Hamyonni to'ldiring`, 503);
    await new Promise(r => setTimeout(r, 1200));
    await retry(() => c.sendTransfer({
      seqno, secretKey: kp.secretKey, sendMode: SendMode.PAY_GAS_SEPARATELY + SendMode.IGNORE_ERRORS,
      messages: tx.messages.map(m => internal({ to: m.address, value: BigInt(m.amount), bounce: m.bounce ?? true, body: m.comment || (m.payload ? Cell.fromBase64(m.payload) : undefined) })),
    }));
    lastSeq = seqno; lastAt = Date.now();
  }


  // ---------- Fragment (Stars / Premium) — Marketapp API orqali, hamyondan TON bilan ----------
  const fcache = new Map<string, { t: number; v: number }>();
  const fput = (k: string, v: number) => { fcache.set(k, { t: Date.now(), v }); return v; };
  /** Narx TON'da (Marketapp'ga to'lanadigan), 60 soniya keshlanadi */
  async function fragTon(kind: 'stars' | 'premium', n: number, fresh = false): Promise<number> {
    const key = kind + n, c = fcache.get(key);
    if (!fresh && c && Date.now() - c.t < 60_000) return c.v;
    let v = 0;
    if (kind === 'stars') { const r = await raw('/v1/fragment/stars/price/', { quantity: n }); v = Number(r.ton ?? r.gram); }
    else {
      const r = await raw('/v1/fragment/premium/price/', {});
      for (const m of [3, 6, 12]) { const x = Number(r?.[`months${m}`]?.ton ?? r?.[`months${m}`]?.gram); if (x > 0) fput('premium' + m, x); }
      v = fcache.get(key)?.v ?? 0;
    }
    if (!(v > 0)) throw new AppError('Narx olinmadi', 502);
    return fput(key, v);
  }
  /** Tannarx so'mda (TON narxi * kurs), yaxlitlanmagan. fresh=true: keshsiz, eng yangi narx */
  async function fragCost(kind: 'stars' | 'premium', n: number, fresh = false): Promise<number> {
    const [ton, rate] = await Promise.all([fragTon(kind, n, fresh), tonRate().then(r => costRate(svc, r))]);
    if (!(rate > 0)) throw new AppError("TON kursi olinmadi", 503);
    return ton * rate;
  }
  const fragPct = (kind: 'stars' | 'premium') => { const v = svc.setting(`frag_markup_${kind}`, -1); return Math.max(0, v >= 0 ? v : svc.setting('frag_markup', 15)); };
  /** Pro ustamasi: Stars uchun alohida foiz (frag_pro_stars) bo'lsa shu, bo'lmasa umumiy Pro foizi */
  const proPct = (kind: 'stars' | 'premium') => { const v = kind === 'stars' ? svc.setting('frag_pro_stars', -1) : -1; return Math.max(0, v >= 0 ? v : svc.setting('sub_markup_pct', 5)); };
  /** So'mdagi sotuv narxi: TON narxi * kurs * (1 + ustama%), 100 so'mgacha yuqoriga */
  async function fragSom(kind: 'stars' | 'premium', n: number, sub = false): Promise<number> {
    const [ton, rate] = await Promise.all([fragTon(kind, n), tonRate().then(r => costRate(svc, r))]);
    if (!(rate > 0)) throw new AppError('TON kursi olinmadi, birozdan keyin urinib ko\'ring', 503);
    const normal = fragPct(kind), pct = sub ? Math.min(normal, proPct(kind)) : normal; // Pro: past ustama, haqiqiy TON narxi o'zgarmaydi
    return Math.ceil(ton * rate * (1 + pct / 100) / 100) * 100;
  }
  /** t.me sahifasidan ochiq profil (ism + rasm). Topilmasa null. 10 daqiqa keshlanadi. */
  const tgCache = new Map<string, { at: number; v: { name: string; photo: string } | null }>();
  async function tgProfile(username: string): Promise<{ name: string; photo: string } | null> {
    const u = username.replace(/^@/, '').toLowerCase(), c = tgCache.get(u);
    if (c && Date.now() - c.at < 600000) return c.v;
    let v: { name: string; photo: string } | null = null;
    try {
      const r = await fetcher(`https://t.me/${u}`, { signal: AbortSignal.timeout(6000) });
      const h = await r.text();
      const og = (k: string) => (h.match(new RegExp(`<meta property="og:${k}" content="([^"]*)"`)) || [])[1] || '';
      const dec = (x: string) => x.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
      const name = dec(og('title')).replace(/^Telegram: Contact @.*/i, '').trim(), photo = dec(og('image'));
      if (name || photo.includes('cdn')) v = { name: name || u, photo: /^https:\/\/(cdn|telegram)/.test(photo) && !/telegram\.org\/img/.test(photo) ? photo : '' };
    } catch { v = null; }
    tgCache.set(u, { at: Date.now(), v });
    return v;
  }
  /** Marketapp "photo" ba'zan HTML (<img src=...>) yoki nisbiy havola bo'ladi: oddiy https havolaga keltiramiz */
  function cleanPhoto(x: unknown): string {
    let p = String(x || '').trim();
    const m = p.match(/src=["']([^"']+)["']/); if (m) p = m[1];
    p = p.replace(/&amp;/g, '&');
    if (p.startsWith('//')) p = 'https:' + p;
    else if (p.startsWith('/')) p = 'https://fragment.com' + p;
    return /^(https:\/\/|data:image\/)/.test(p) ? p : '';
  }
  /** Telegram'dagi haqiqiy odam (ism + rasm). Premium bo'lsa premium:true. Topilmasa null. */
  async function fragRecipient(kind: 'stars' | 'premium', username: string): Promise<{ name: string; photo: string; premium?: boolean } | null> {
    const u = username.replace(/^@/, '');
    try {
      const r = await raw(`/v1/fragment/${kind}/recipient/`, { username: u });
      if (!r?.name) return null;
      let photo = cleanPhoto(r.photo);
      if (!photo) photo = (await tgProfile(u))?.photo || '';
      return { name: String(r.name), photo };
    } catch (e: any) {
      const m = String(e?.message);
      // Fragment: "This account is already subscribed to Telegram Premium" → odamda Premium bor
      if (kind === 'premium' && /^Marketapp (400|404|422)/.test(m) && /already|subscri|has premium|premium/i.test(m)) {
        const t = await tgProfile(u);
        return { name: t?.name || '@' + u, photo: t?.photo || '', premium: true };
      }
      if (/^Marketapp (400|404|422)/.test(m)) return null;
      throw e;
    }
  }
  /** Sotib olish: Marketapp tranzaksiya beradi, hamyon imzolab yuboradi. Xato `sent` bayrog'i bilan: tranzaksiya ketgan-ketmaganini bildiradi. */
  async function fragBuy(kind: 'stars' | 'premium', username: string, n: number, before?: (dest: string, nano: number) => void): Promise<number> {
    const ton = await fragTon(kind, n);
    if (ton > maxTon()) throw new AppError(`Bir to'lov limiti oshdi (${ton.toFixed(2)} TON)`);
    const spent = svc.setting(today(), 0) / 1000;
    if (spent + ton > dailyTon()) throw new AppError(`Kunlik limit oshdi (${(spent + ton).toFixed(2)} TON)`);
    const u = username.replace(/^@/, '');
    const sent = await raw(`/v1/fragment/${kind}/buy/`, kind === 'stars' ? { username: u, quantity: n, currency: 'TON' } : { username: u, months: n, currency: 'TON' });
    const real = (sent.transaction?.messages || []).reduce((a: number, x: any) => a + Number(x.amount || 0), 0) / 1e9;
    if (!(real > 0) || real > maxTon()) throw new AppError(`Tranzaksiya summasi noto'g'ri (${real} TON)`);
    if (real > ton * 1.02 + 0.1) throw new AppError(`Summa kutilganidan qimmat (${real.toFixed(3)} TON, kutilgan ${ton.toFixed(3)})`);
    const big = [...sent.transaction.messages].sort((a: any, b: any) => Number(b.amount) - Number(a.amount))[0]; before?.(big.address, Number(big.amount));
    try { await sendTx(sent.transaction); } catch (e: any) { if (!(e instanceof AppError)) e.sent = true; throw e; }
    svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', today(), String(svc.setting(today(), 0) + Math.round(real * 1000)));
    return real;
  }

  /** Mijozga TON yuborish (tonsell.ts). bounce=false: hali ochilmagan yangi hamyonga ham yetadi. Xatoda `sent`: ketgan bo'lishi mumkin */
  async function sendTon(to: string, nano: number, memo = ''): Promise<void> {
    if (dry()) throw new AppError('Hamyon ulanmagan', 503);
    if (!Number.isSafeInteger(nano) || nano <= 0) throw new AppError("Summa noto'g'ri");
    try { await sendTx({ messages: [{ address: to, amount: String(nano), bounce: false, comment: memo || undefined }] }); } catch (e: any) { if (!(e instanceof AppError)) e.sent = true; throw e; }
  }

  /** Called right after a customer rents a Marketapp-sourced listing. Never throws. */
  let rateHook: (() => void) | undefined; // kurs o'zgarganda: narxlarni darhol yangilash
  const onRateShift = (f: () => void) => { rateHook = f; };
  async function fulfil(rentalId: number): Promise<void> {
    const r = svc.get<any>('SELECT r.*, l.meta lmeta, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', rentalId);
    const m = meta(r?.lmeta).marketapp;
    if (!r || !m || r.status !== 'pending') return;
    let paid = false; // TON yuborilgan (yoki yuborilgan bo'lishi mumkin): shundan keyin mijoz pulini avtomatik QAYTARMAYMIZ
    try {
      const ton = Number(m.nano_per_day) * r.days / 1e9;
      if (ton > maxTon()) throw new AppError(`Bir to'lov limiti oshdi (${ton.toFixed(2)} TON)`);
      const spent = svc.setting(today(), 0) / 1000;
      if (spent + ton > dailyTon()) throw new AppError(`Kunlik limit oshdi (${(spent + ton).toFixed(2)} TON)`);
      // Kurs keskin o'zgargan bo'lsa zarar ko'rmaslik uchun: haqiqiy tannarx (TON narx + gaz) mijoz to'lagan ijara narxidan oshsa — to'lamaymiz, pul qaytadi
      resetRateCache(); const rate = costRate(svc, await tonRate().catch(() => 0)) || Number(svc.textSetting('ton_cost_som')) || 0; // eng yangi kurs, bo'lmasa oxirgi ma'lumi
      if (rate > 0) { const costSom = (ton + svc.gasTon()) * rate; if (costSom > r.rent) throw new AppError(`TON kursi keskin o'zgardi: tannarx ${Math.round(costSom)} so'm, ijara narxi ${r.rent} so'm (zarar bo'lardi)`); }
      if (dry()) { tell(`🧪 SINOV (dry-run): ijara #${rentalId} «${r.title}» uchun Marketapp'ga ${ton.toFixed(3)} TON to'lanardi. Hamyon seed'i (MARKETAPP_MNEMONIC) kiritilmagani uchun haqiqiy to'lov o'chiq. Ijarani qo'lda bajaring.`); return; }
      const sent = await raw(`/v1/rent/${m.nft_address}/pay/`, { duration: r.days * 86400, price_per_day: String(m.nano_per_day), sale_during_rent: !!m.sellable });
      // Haqiqiy yuborilgan summa (gaz/komissiya bilan) — foyda hisobi shunga asoslanadi
      const real = (sent.transaction?.messages || []).reduce((a: number, x: any) => a + Number(x.amount || 0), 0) / 1e9;
      if (real > ton + 0.5) throw new AppError(`To'lov summasi kutilganidan qimmat (${real.toFixed(3)} TON, kutilgan ${ton.toFixed(3)})`);
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_try_${rentalId}`, '1'); // server shu payt o'chib qolsa ham pul o'zi qaytib ketmaydi
      try { await sendTx(sent.transaction); } catch (e: any) { paid = !(e instanceof AppError); if (!paid) svc.run('DELETE FROM settings WHERE key=?', `ma_try_${rentalId}`); throw e; }
      paid = true;
      // Haqiqiy gaz sozlamadagidan qimmat chiqsa adminga aytamiz (narx eski gaz bilan hisoblangan)
      const back = Math.max(0, svc.setting('marketapp_gas_mton', 100) / 1000 - svc.gasTon()); // hamyonga qaytadigan ortiqcha gaz
      const gas = real - ton, gasSet = Math.max(0, svc.setting('marketapp_gas_mton', 100)) / 1000;
      if (gas > gasSet + 0.005) tell(`⚠️ Ijara #${rentalId}: haqiqiy gaz ${gas.toFixed(3)} TON, sozlamada ${gasSet.toFixed(3)}. Admin → Sozlamalar → «Gaz xarajati»ni ${Math.ceil(gas * 1000)} qiling.`);
      if (real > 0 && ton > 0) {
        const est = svc.setting(`ma_cost_${rentalId}`, 0);
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_cost_${rentalId}`, String(Math.round(est * Math.max(ton, real - back) / ton)));
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_real_${rentalId}`, String(Math.round(Math.max(ton, real - back) * 1000)));
      }
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', today(), String(svc.setting(today(), 0) + Math.round(ton * 1000)));
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_paid_${rentalId}`, '1');
      svc.confirmDelivered(rentalId, 'admin');
      tell(`✅ Ijara #${rentalId} «${r.title}»: Marketapp'ga ${ton.toFixed(3)} TON (narx) / haqiqatda ${real.toFixed(3)} TON yuborildi (gaz bilan).`);
      notify(r.renter_id, `✅ «${r.title}» tayyor! Ilovada «Ijaralar» bo'limini oching va ${meta(r.lmeta).marketapp?.kind === 'numbers' ? '«Kodni olish» tugmasini bosing' : "ko'rsatilgan qadamlarni bajaring"}.`);
    } catch (e: any) {
      const msg = String(e?.message || e);
      if (paid) { tell(`🚨 DIQQAT: ijara #${rentalId} «${r.title}» uchun TON yuborilgan (yoki yuborilgan bo'lishi mumkin), lekin keyin xato: ${msg}\nMijoz puli AVTOMATIK QAYTARILMADI (zarar bo'lmasligi uchun). Hamyoningizdagi tranzaksiyani tekshiring: agar ketgan bo'lsa Marketapp'da narsani qo'lda bering va «Berdim» bosing; ketmagan bo'lsa ijarani bekor qiling.`); return; }
      const shifted = /^TON kursi/.test(msg);
      if (shifted) { try { rateHook?.(); } catch { /* ignore */ } }
      const taken = /^Marketapp (400|404|409|410|422)/.test(msg); // Marketapp: narsa endi mavjud emas (boshqa kimdir olgan)
      tell(`⚠️ Ijara #${rentalId} «${r.title}» avtomatik bajarilmadi: ${msg}\nMijozga pul qaytariladi.${taken ? '\nNarsa Marketapp\'da band bo\'lgan, bozordan yashirildi.' : ''}`);
      try { svc.cancelRental(rentalId, 'admin', taken ? '(bu narsa hozirgina boshqa mijoz tomonidan olindi)' : shifted ? '(TON kursi o\'zgardi — narxlar yangilandi. Pul qaytarildi, iltimos qayta urinib ko\'ring)' : '(vaqtinchalik texnik xatolik, birozdan keyin qayta urinib ko\'ring)'); } catch (e2) { console.error('marketpay cancel', e2); }
      if (taken) { try { svc.run("UPDATE listings SET status='hidden' WHERE id=?", r.listing_id); } catch { /* ignore */ } }
    }
  }

  /** Marketapp ijarasini `days` kunga uzaytirish (TON to'lovi). Hamyon yo'q/sinov rejimida false qaytaradi (qo'lda uzaytiriladi). */
  async function extend(rentalId: number, days: number, rent = 0): Promise<boolean> {
    const r = svc.get<any>('SELECT r.*, l.meta lmeta, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', rentalId);
    const m = meta(r?.lmeta).marketapp;
    if (!r || !m) return true; // Marketapp narsasi emas: tashqi to'lov kerak emas
    const ton = Number(m.nano_per_day) * days / 1e9;
    if (ton > maxTon()) throw new AppError(`Bir to'lov limiti oshdi (${ton.toFixed(2)} TON)`);
    const spent = svc.setting(today(), 0) / 1000;
    if (spent + ton > dailyTon()) throw new AppError(`Kunlik limit oshdi (${(spent + ton).toFixed(2)} TON)`);
    // Kurs ko'tarilgan bo'lsa zarariga uzaytirmaymiz
    if (rent > 0) { const rate = costRate(svc, await tonRate().catch(() => 0)), c = (ton + svc.gasTon()) * rate; if (!(rate > 0) || c > rent) throw new AppError(`TON kursi o'zgardi: tannarx ${Math.round(c)} so'm, uzaytirish narxi ${rent} so'm (zarar bo'lardi)`); }
    if (dry()) { tell(`🧪 SINOV: ijara #${rentalId} «${r.title}» ${days} kunga uzaytirilardi (${ton.toFixed(3)} TON), lekin hamyon seed'i yo'q yoki dry-run yoqilgan. Qo'lda uzaytiring.`); return false; }
    const sent = await raw(`/v1/rent/${m.nft_address}/extend/`, { duration: days * 86400, price_per_day: String(m.nano_per_day) });
    const real = (sent.transaction?.messages || []).reduce((a: number, x: any) => a + Number(x.amount || 0), 0) / 1e9;
    // Himoya: Marketapp "duration"ni jami muddat deb tushunsa, summa kutilganidan ancha ko'p bo'ladi — yubormaymiz
    if (!(real > 0) || real > ton + 0.35) throw new AppError(`Uzaytirish summasi kutilganidan farq qiladi (${real.toFixed(3)} TON, kutilgan ${ton.toFixed(3)})`);
    try { await sendTx(sent.transaction); } catch (e: any) { if (!(e instanceof AppError)) e.sent = true; throw e; }
    { const rate = costRate(svc, await tonRate().catch(() => 0)); if (rate > 0) svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_cost_${rentalId}`, String(svc.setting(`ma_cost_${rentalId}`, 0) + Math.round(real * rate))); }
    svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', today(), String(svc.setting(today(), 0) + Math.round(ton * 1000)));
    tell(`🔁 Ijara #${rentalId} «${r.title}» ${days} kunga uzaytirildi: ${ton.toFixed(3)} TON (narx) / ${real.toFixed(3)} TON yuborildi (gaz bilan).`);
    return true;
  }

  const following = new Set<number>();
  /** Mijoz ilovani yopib, chatdan tasdiqlasa ham gift profilga chiqsin: holatni server kuzatadi */
  async function follow(userId: number, rentalId: number) {
    if (following.has(rentalId)) return; following.add(rentalId);
    try {
      for (let i = 0; i < 60; i++) {
        await new Promise(r => setTimeout(r, tick).unref());
        const st = await access(userId, rentalId, { poll: true });
        if (st?.status === 'expired') return void notify(userId, `⏳ ${st.message}`);
        if (st?.status !== 'confirmed' && st?.status !== 'ready') continue;
        return void notify(userId, st.display_error ? `⚠️ Akkauntingiz ulandi, lekin gift profilga chiqmadi: ${String(st.display_error).slice(0, 150)}\nIlovada «Ijaralar» → «Qayta urinish» ni bosing.` : "✅ Gift profilingizga ulandi. Bir necha daqiqada ko'rinadi.");
      }
    } catch (e) { console.error('gift ulanishi', rentalId, (e as Error).message); } finally { following.delete(rentalId); }
  }
  /** Access data for the renter: numbers -> login code, gifts -> Telegram login link, usernames -> TonConnect. */
  async function access(userId: number, rentalId: number, body: { link?: string; poll?: boolean; display?: boolean; chat?: boolean; redo?: boolean } = {}): Promise<any> {
    const r = svc.get<any>('SELECT r.*, l.meta lmeta, l.kind, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', rentalId);
    const m = meta(r?.lmeta).marketapp;
    if (!r || r.renter_id !== userId || !m) throw new AppError('Ijara topilmadi', 404);
    if (r.status !== 'active' || svc.setting(`ma_paid_${rentalId}`, 0) !== 1) throw new AppError('Ijara hali tayyor emas, birozdan keyin urinib ko\'ring');
    if (m.kind === 'numbers') {
      await raw(`/v1/rent/${m.nft_address}/toggle-login-code/`, { can_receive: 1 });
      return raw(`/v1/rent/${m.nft_address}/login-code/`, {});
    }
    if (m.kind === 'gifts' && !String(body.link ?? '').trim()) {
      const cid = String(userId);
      if (body.redo && !body.poll) svc.run('DELETE FROM settings WHERE key=?', `ma_disp_${rentalId}`); // mijoz giftni olib tashlagan: qaytadan ko'rsatiladi
      // Marketapp umumiy (barcha mijozlar uchun bitta) tokenida 429 chiqib qolishining oldini olish uchun:
      // har bir ijara uchun so'rovlar orasida minimal tanaffus (3s, poll va tugma alohida) qo'yamiz,
      // tez-tez kelgan so'rovlarga esa Marketapp'ga yangi murojaat qilmay, saqlangan oxirgi holatni qaytaramiz.
      const nowSec = Math.floor(Date.now() / 1000), minGap = 3;
      const cacheKey = `ma_laststatus_${rentalId}`, lastKey = `ma_last${body.poll ? 'poll' : 'call'}_${rentalId}`;
      if (nowSec - svc.setting(lastKey, 0) < minGap) {
        const cached = svc.textSetting(cacheKey);
        if (cached) { try { return JSON.parse(cached); } catch { /* ignore, fall through */ } }
      }
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', lastKey, String(nowSec));
      let st: any;
      try {
        st = body.poll ? await raw(`/v1/rent/tg/status/?customer_id=${encodeURIComponent(cid)}`) : await raw('/v1/rent/tg/connect/', { customer_id: cid });
      } catch (e: any) {
        // Marketapp'ning o'zi vaqtincha cheklab qo'yganini "xatolik" emas, "biroz kuting" deb ko'rsatamiz.
        const m = String(e?.message || ''), w = /Confirmation timed out|login expired/i.test(m) ? "Havolaning vaqti o'tdi (2 daqiqa). «Yangi havola olish» ni bosing." : /declined/i.test(m) ? "Telegram'da rad etildi. «Yangi havola olish» ni bosib, bu safar tasdiqlang." : '';
        if (e instanceof AppError && e.status === 429) st = { status: 'rate_limited' };
        else if (w) st = { status: 'expired', message: w };
        else if (/limiting new connections/i.test(m)) throw new AppError("Telegram hozir yangi ulanishlarni cheklab turibdi. 2-3 daqiqadan keyin qayta bosing.", 503);
        else throw e;
      }
      // Marketapp 4-qadam: Telegram ulangach, giftni mijoz profilida ko'rsatish (display). Soatiga 3 martadan oshmasin.
      if (st && (st.status === 'confirmed' || st.status === 'ready') && (body.display || svc.setting(`ma_disp_${rentalId}`, 0) !== 1)) {
        try {
          const d: any = await raw(`/v1/rent/tg/${m.nft_address}/display/`, { customer_id: cid });
          svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_disp_${rentalId}`, '1');
          st = { ...st, displayed: d?.displayed || true, display_message: d?.message || '' };
        } catch (e: any) { st = { ...st, display_error: e instanceof AppError && e.status === 429 ? "Juda ko'p urinish bo'ldi, biroz kuting" : String(e?.message || e) }; }
      }
      else if (st && (st.status === 'confirmed' || st.status === 'ready')) st = { ...st, displayed: true }; // oldin qo'yilgan
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', cacheKey, JSON.stringify(st).slice(0, 2000));
      // Ba'zi Android'larda t.me/oauth havolasi ilova ichidan ochilmaydi: uni bot chatiga ham yuboramiz va natijani o'zimiz kuzatamiz
      if (sendLink && st?.link && (body.chat || svc.textSetting(`ma_sent_${rentalId}`) !== st.link)) {
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_sent_${rentalId}`, st.link);
        await sendLink(userId, `🎁 «${r.title}» ni profilingizga ulash\n\nPastdagi tugmani bosing va Telegram so'ragan kirishni tasdiqlang. Havola 2 daqiqa ishlaydi.`, st.link).then(() => { st.in_chat = true; svc.run('UPDATE settings SET value=? WHERE key=?', JSON.stringify(st).slice(0, 2000), cacheKey); }, () => {});
        if (!body.poll) void follow(userId, rentalId);
      }
      return st;
    }
    const link = String(body.link ?? '').trim();
    if (!/^(tc|https):\/\//.test(link)) throw new AppError("Havola noto'g'ri");
    try { return { ...(await raw(`/v1/rent/${m.nft_address}/tonconnect/`, { tonconnect_url: link })), connected: true }; }
    catch (e: any) { if (/^Marketapp 4/.test(String(e?.message))) { console.error('tonconnect', rentalId, e.message); throw new AppError("Ulanib bo'lmadi. Havola eskirgan bo'lishi mumkin: Fragment'da yangi «Copy Link» oling va darhol yuboring"); } throw e; }
  }
  return { onRateShift, fulfil, extend, access, dry, address, raw, fragPct, fragTon, fragCost, fragSom, fragRecipient, fragBuy, sendTon };
}
export type MarketPay = ReturnType<typeof makeMarketPay>;
