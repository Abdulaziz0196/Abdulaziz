/**
 * Balansni TON bilan to'ldirish. Mijoz bot hamyoniga TON yuboradi, izohida maxsus kod bo'ladi.
 * Bu yerda faqat zanjir O'QILADI (TonAPI): kalit va 24 so'z kerak emas, pul chiqarilmaydi.
 * So'm miqdori doim haqiqatda kelgan TON'dan hisoblanadi, mijoz yozgan raqamdan emas.
 */
import { randomInt } from 'node:crypto';
import { AppError, type Service } from './service.ts';
import { tonRate, tonRateAge } from './marketapp.ts';

const API = process.env.TONAPI_URL || 'https://tonapi.io', NANO = 1e9;
const HOLD = 900, GRACE = 120, MIN = 0.5, MAX = 1000, ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
interface Pay { code: string; topup_id: number; user_id: number; nano: number; rate: number; exp: number; created_at: number }

export function makeTonpay(svc: Service, address: () => Promise<string | null>, alert: (t: string) => void, fetcher: typeof fetch = fetch, clock = () => Math.floor(Date.now() / 1000), market: () => Promise<number> = async () => { const v = await tonRate(); return tonRateAge() < 600_000 ? v : 0; }) {
  svc.run(`CREATE TABLE IF NOT EXISTS ton_pay(code TEXT PRIMARY KEY, topup_id INTEGER NOT NULL, user_id INTEGER NOT NULL, nano INTEGER NOT NULL, rate REAL NOT NULL, exp INTEGER NOT NULL, created_at INTEGER NOT NULL)`);
  svc.run(`CREATE TABLE IF NOT EXISTS ton_tx(hash TEXT PRIMARY KEY, topup_id INTEGER, code TEXT NOT NULL DEFAULT '', nano INTEGER NOT NULL, src TEXT NOT NULL DEFAULT '', t INTEGER NOT NULL)`);
  const put = (k: string, v: string | number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const pct = () => Math.min(50, Math.max(0, svc.setting('ton_pay_pct', 2)));
  const on = () => svc.setting('ton_pay', 1) === 1;
  let addr: string | null = null;
  const wallet = async () => addr ??= await address();
  const enabled = async () => on() && !!(await wallet());
  /** 1 TON mijozga necha so'm: bozordan pct% past. Kurs olinmasa 0 */
  const rate = async () => { const m = await market(); return m > 0 ? m * (1 - pct() / 100) : 0; };
  const f = (n: number) => String(Math.round(n / 1e6) / 1000);
  const som = (n: number) => `${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} so'm`;
  const view = async (p: Pay, amount: number) => { const a = (await wallet())!; return { id: p.topup_id, ton: f(p.nano), amount, code: p.code, address: a, expires_at: p.exp, link: `https://app.tonkeeper.com/transfer/${a}?amount=${p.nano}&text=${p.code}` }; };

  async function info() { const w = on() && !!(await wallet()), r = w ? await rate() : 0; return { on: on(), why: !on() ? '' : !w ? 'wallet' : r > 0 ? '' : 'rate', rate: Math.floor(r), min: MIN, max: MAX }; }

  async function create(userId: number, ton: number) {
    if (!await enabled()) throw new AppError("TON bilan to'lov hozir o'chiq", 503);
    const nano = Math.round(Number(ton) * 1000) * 1e6;
    if (!(nano >= MIN * NANO) || nano > MAX * NANO) throw new AppError(`TON miqdori ${MIN} dan ${MAX} gacha bo'lsin`);
    const r = await rate(); if (!(r > 0)) throw new AppError("TON kursini ololmadik. Birozdan keyin urinib ko'ring", 503);
    const t = clock(), amount = Math.floor(nano / NANO * r);
    const same = svc.get<Pay>("SELECT p.* FROM ton_pay p JOIN topups x ON x.id=p.topup_id WHERE p.user_id=? AND p.nano=? AND p.exp>? AND x.status='pending' ORDER BY p.created_at DESC LIMIT 1", userId, nano, t + 300);
    if (same) return view(same, Math.floor(nano / NANO * same.rate));
    if (svc.get<any>('SELECT COUNT(*) n FROM ton_pay WHERE user_id=? AND created_at>?', userId, t - 3600).n >= 15) throw new AppError("Juda ko'p so'rov. Bir soatdan keyin urinib ko'ring", 429);
    if (!svc.setting('ton_since', 0)) put('ton_since', t - 60);
    // Eski kod yopiladi, lekin unga pul kelsa ham yo'qolmaydi (credit)
    svc.run("UPDATE topups SET status='rejected', note='TON: yangi so''rov', decided_at=? WHERE user_id=? AND provider='ton' AND status='pending' AND id NOT IN (SELECT topup_id FROM ton_tx WHERE topup_id IS NOT NULL)", t, userId);
    const id = Number(svc.run("INSERT INTO topups(user_id,amount,provider,note,created_at) VALUES(?,?,'ton',?,?)", userId, amount, `${f(nano)} TON`, t).lastInsertRowid);
    const p: Pay = { code: 'IJ' + Array.from({ length: 8 }, () => ABC[randomInt(ABC.length)]).join(''), topup_id: id, user_id: userId, nano, rate: r, exp: t + HOLD, created_at: t };
    svc.run('INSERT INTO ton_pay(code,topup_id,user_id,nano,rate,exp,created_at) VALUES(?,?,?,?,?,?,?)', p.code, id, userId, nano, r, p.exp, t);
    return view(p, amount);
  }
  const status = (userId: number, id: number) => { const x = svc.get<any>("SELECT status, amount FROM topups WHERE id=? AND user_id=? AND provider='ton'", id, userId); if (!x) throw new AppError("So'rov topilmadi", 404); return { ...x, seen: !!svc.get('SELECT 1 FROM ton_tx WHERE topup_id=?', id) }; };

  /** Kelgan TON necha so'm: ushlangan kurs faqat vaqtida va so'ralgan miqdorga, qolganiga hozirgi (arzonrog'i) */
  async function worth(p: Pay, nano: number, at: number): Promise<number> {
    const used = svc.get<any>('SELECT COALESCE(SUM(nano),0) n FROM ton_tx WHERE code=?', p.code).n; // shu kodga oldin kelgani: ushlangan kurs jami so'ralgan miqdorgacha
    const held = at <= p.exp + GRACE ? Math.min(nano, Math.max(0, p.nano - used)) : 0, rest = nano - held;
    if (!rest) return Math.floor(held / NANO * p.rate);
    const n = await rate(); if (!(n > 0)) throw new Error("kurs yo'q");
    return Math.floor(held / NANO * p.rate + rest / NANO * Math.min(p.rate, n));
  }
  function finish(id: number) { // pul yozib qo'yilgan, balansga hali o'tmagan (server o'chib qolgan bo'lsa ham)
    const x = svc.get<any>("SELECT t.*, u.first_name, u.username FROM topups t JOIN users u ON u.id=t.user_id WHERE t.id=? AND t.status='pending'", id); if (!x) return;
    svc.decideTopup(id, true); alert(`💎 TON to'lov: ${x.note} → ${som(x.amount)}\n${x.first_name}${x.username ? ' @' + x.username : ''} (ID ${x.user_id})`);
  }
  async function credit(hash: string, p: Pay, nano: number, src: string, at: number) {
    const amount = await worth(p, nano, at), t = clock(), note = `${f(nano)} TON`;
    if (amount < 1) return;
    svc.run('BEGIN IMMEDIATE'); let id = 0;
    try {
      if (!svc.get('SELECT 1 FROM ton_tx WHERE hash=?', hash)) {
        const x = svc.get<any>("SELECT id FROM topups WHERE id=? AND provider='ton' AND user_id=? AND status<>'approved' AND id NOT IN (SELECT topup_id FROM ton_tx WHERE topup_id IS NOT NULL)", p.topup_id, p.user_id);
        if (x) { id = x.id; svc.run("UPDATE topups SET status='pending', decided_at=NULL, amount=?, note=? WHERE id=?", amount, note, id); }
        else id = Number(svc.run("INSERT INTO topups(user_id,amount,provider,note,created_at) VALUES(?,?,'ton',?,?)", p.user_id, amount, note, t).lastInsertRowid); // shu kodga ikkinchi to'lov
        svc.run('INSERT INTO ton_tx(hash,topup_id,code,nano,src,t) VALUES(?,?,?,?,?,?)', hash, id, p.code, nano, src, at);
      }
      svc.run('COMMIT');
    } catch (e) { svc.run('ROLLBACK'); throw e; }
    if (id) finish(id);
  }

  async function page(before = 0): Promise<any[]> {
    const r = await fetcher(`${API}/v2/blockchain/accounts/${await wallet()}/transactions?limit=100${before ? '&before_lt=' + before : ''}`, { signal: AbortSignal.timeout(15_000) });
    if (!r.ok) throw new Error('tonapi ' + r.status);
    return ((await r.json()) as any).transactions ?? [];
  }
  let busy = false, last = 0;
  async function tick() {
    const since = svc.setting('ton_since', 0), t = clock(); if (busy || !since || !await wallet()) return;
    // Kutilayotgan to'lov bo'lsa har safar, bo'lmasa (kechikkan pul uchun) 10 daqiqada bir marta
    const hot = !!svc.get("SELECT 1 FROM ton_pay p JOIN topups x ON x.id=p.topup_id WHERE p.created_at>? AND x.status<>'approved'", t - 7200);
    if (!hot && t - last < 600) return;
    busy = true;
    try {
      for (const r of svc.all<any>("SELECT t.id FROM topups t JOIN ton_tx x ON x.topup_id=t.id WHERE t.status='pending' AND t.provider='ton'")) finish(r.id);
      const mark = svc.setting('ton_lt', 0), txs: any[] = []; let before = 0;
      for (let i = 0; i < 20; i++) {
        const l = await page(before); txs.push(...l.filter(x => x.lt > mark && x.utime >= since));
        const end = l.at(-1); if (l.length < 100 || end.lt <= mark || end.utime < since) break;
        before = end.lt; await new Promise(r => setTimeout(r, 1200));
      }
      for (const x of txs.sort((a, b) => a.lt - b.lt)) { // eskisidan yangisiga: xato chiqsa belgi oldinga surilmaydi
        const m = x.in_msg, nano = Number(m?.value) || 0;
        // success=false bo'lsa ham bounce=false xabarning puli hamyonda qoladi; bounce qilingani qaytib ketadi
        if (m?.msg_type === 'int_msg' && !m.bounced && (x.success || !m.bounce) && nano >= NANO / 100 && (!m.decoded_op_name || m.decoded_op_name === 'text_comment')) {
          const text = String(m.decoded_body?.text ?? ''), code = /\bIJ[A-Z2-9]{8}\b/.exec(text.toUpperCase())?.[0], p = code && svc.get<Pay>('SELECT * FROM ton_pay WHERE code=?', code), src = String(m.source?.address ?? '');
          if (p) await credit(String(x.hash), p, nano, src, x.utime);
          else if (hot && nano >= NANO / 10 && !svc.get('SELECT 1 FROM ton_tx WHERE hash=?', String(x.hash))) {
            svc.run('INSERT INTO ton_tx(hash,topup_id,nano,src,t) VALUES(?,NULL,?,?,?)', String(x.hash), nano, src, x.utime);
            alert(`⚠️ Hamyonga ${f(nano)} TON KODSIZ keldi, kimga tegishliligini bilmadim.\nIzoh: ${text.slice(0, 60) || "yo'q"}\nMijoz murojaat qilsa, tekshirib balansini o'zingiz qo'shing: https://tonviewer.com/transaction/${x.hash}`);
          }
        }
        put('ton_lt', x.lt);
      }
      svc.run("UPDATE topups SET status='rejected', note=note||' (vaqti o''tdi)', decided_at=? WHERE provider='ton' AND status='pending' AND created_at<? AND id NOT IN (SELECT topup_id FROM ton_tx WHERE topup_id IS NOT NULL)", t, t - HOLD - GRACE);
      last = t;
    } finally { busy = false; }
  }
  return { info, create, status, tick };
}
export type Tonpay = ReturnType<typeof makeTonpay>;
