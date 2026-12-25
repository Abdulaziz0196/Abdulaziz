/**
 * Stars/Premium haqiqatan ketdimi: TON yuborilgach zanjirdan (TonAPI) tekshiriladi. Zanjir faqat O'QILADI.
 * Buyurtma TON hamyondan chiqqani ko'rinishi bilan «bajarildi» bo'ladi, yana 1 daqiqa qaytib kelmasligi kuzatiladi (seen → ok). Ketmagan yoki qaytib kelgan bo'lsa, mijozga pul o'zi qaytadi.
 */
import { AppError, type Service } from './service.ts';

const API = process.env.TONAPI_URL || 'https://tonapi.io';
export type FragState = 'send' | 'wait' | 'seen' | 'ok' | 'none' | 'back' | 'check' | 'undone';
interface Row { order_id: number; dest: string; nano: number; at: number; hash: string; state: FragState }
interface Out { hash: string; t: number; dest: string; nano: number; text: string }
const GIVE_UP = 720; // tranzaksiya 60 soniyada eskiradi: 12 daqiqada ham ko'rinmasa, ketmagan

export function makeFragWatch(svc: Service, address: () => Promise<string | null>, raw: (a: string) => string, alert: (t: string) => void, fetcher: typeof fetch = fetch, clock = () => Math.floor(Date.now() / 1000), pause = 1200) {
  svc.run("CREATE TABLE IF NOT EXISTS frag_tx(order_id INTEGER PRIMARY KEY, dest TEXT NOT NULL DEFAULT '', nano INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL, hash TEXT NOT NULL DEFAULT '', state TEXT NOT NULL)");
  svc.run("UPDATE frag_tx SET state='wait' WHERE state='send'"); // server yuborish paytida o'chib qolgan
  const order = (id: number) => svc.get<any>('SELECT o.*, u.first_name, u.username FROM orders o LEFT JOIN users u ON u.id=o.user_id WHERE o.id=?', id);
  const set = (id: number, state: FragState, hash = '') => svc.run('UPDATE frag_tx SET state=?, hash=? WHERE order_id=?', state, hash, id);
  const line = (o: any) => `#${o.id} ${o.title} → ${o.target} (${o.first_name ?? ''}${o.username ? ' @' + o.username : ''}, ${o.price} so'm)`;

  /** Sotilgan TON oddiy o'tkazma, u qaytmaydi. Mijoz o'sha hamyondan bizga TON yuborsa (balans to'ldirish), bu «qaytib keldi» emas */
  const plain = (id: number) => / TON$/.test(String(order(id)?.title ?? ''));
  /** Yuborishdan oldin yoziladi: server o'chib qolsa ham iz qoladi */
  const begin = (id: number, dest: string, nano: number) => { svc.run("INSERT INTO frag_tx(order_id,dest,nano,at,state) VALUES(?,?,?,?,'send') ON CONFLICT(order_id) DO UPDATE SET dest=excluded.dest,nano=excluded.nano,at=excluded.at,state='send',hash=''", id, dest, nano, clock()); };
  const sent = (id: number) => { svc.run("UPDATE frag_tx SET state='wait', at=? WHERE order_id=?", clock(), id); };
  const drop = (id: number) => { svc.run("DELETE FROM frag_tx WHERE order_id=? AND state='send'", id); };

  /** Hamyondan chiqqan va unga qaytgan pullar, `since` gacha. To'liq olinmasa xato: chala ro'yxatga qarab pul qaytarilmaydi */
  async function chain(since: number): Promise<{ out: Out[]; back: Out[] }> {
    const me = await address(); if (!me) throw new Error("hamyon yo'q");
    const out: Out[] = [], back: Out[] = []; let before = 0;
    for (let p = 0; p < 15; p++) {
      if (p) await new Promise(r => setTimeout(r, pause));
      const r = await fetcher(`${API}/v2/blockchain/accounts/${me}/transactions?limit=100${before ? '&before_lt=' + before : ''}`, { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error('tonapi ' + r.status);
      const txs: any[] = ((await r.json()) as any).transactions; if (!Array.isArray(txs)) throw new Error('tonapi javobi notanish');
      const item = (x: any, m: any, dest: string): Out => ({ hash: String(x.hash), t: Number(x.utime), dest, nano: Number(m.value || 0), text: String(m.decoded_body?.text ?? '').replace(/\s+/g, ' ').slice(0, 120) });
      for (const x of txs) {
        for (const m of x.out_msgs ?? []) if (m.destination?.address) out.push(item(x, m, m.destination.address));
        if (x.in_msg?.source?.address && Number(x.in_msg.value) > 0) back.push(item(x, x.in_msg, x.in_msg.source.address));
      }
      if (txs.length < 100 || Number(txs.at(-1).utime) < since) return { out, back };
      before = Number(txs.at(-1).lt);
    }
    throw new Error("tranzaksiyalar ko'p, oxirigacha o'qilmadi");
  }
  function lost(r: Row, state: 'none' | 'back') {
    set(r.order_id, state); const o = order(r.order_id); if (!o) return;
    const why = state === 'none' ? "TON hamyondan ketmagan (hamyonda TON yetmagan yoki tarmoq qabul qilmagan)" : 'TON qaytib kelgan, Telegram buyurtmani qabul qilmagan';
    if (state === 'back' && r.state === 'seen' && o.status === 'done') { undo(o.id); alert(`⚠️ ${line(o)}\n${why}. Mijozga pul avtomatik qaytarildi.`); }
    else if (o.status === 'pending') { svc.decideOrder(o.id, false); alert(`⚠️ ${line(o)}\n${why}. Mijozga pul avtomatik qaytarildi.`); }
    else if (o.status === 'done') alert(`❗️ ${line(o)}\nMijozga BORMAGAN: ${why}, lekin «bajarildi» deb yozilgan.\nAdmin → Xizmatlar → Buyurtmalar: «Qayta yuborish» yoki «Pulni qaytarish».`);
  }
  /** Eski buyurtmalar (tekshiruvsiz «bajarildi» bo'lgan, 14 kun): bir marta ko'riladi */
  const old = () => svc.all<any>("SELECT o.id, o.title, o.price, o.created_at, o.decided_at FROM orders o JOIN settings s ON s.key='ocost_'||o.id WHERE o.status='done' AND (o.title LIKE '% Stars' OR o.title LIKE 'Premium %') AND o.created_at>? AND o.id NOT IN (SELECT order_id FROM frag_tx) ORDER BY o.id", clock() - 14 * 86400);

  let busy = false, last = 0, read = 0;
  async function tick() {
    const now = clock(); if (busy) return;
    const wait = svc.all<Row>("SELECT * FROM frag_tx WHERE state IN ('wait','seen') ORDER BY order_id"), past = now - last > 600 ? old() : [];
    if (now - last > 600) last = now; // xato bo'lsa ham keyingi urinish 10 daqiqadan keyin
    if (!wait.length && !past.length) return;
    if (!past.length && now - read < 12 && !wait.some(r => r.state === 'wait' && now - r.at < 90)) return; // yangi to'lov: har 3 soniyada, qolgani sekinroq
    read = now;
    busy = true;
    try {
      const made = (id: number) => Number(order(id)?.created_at ?? now);
      const { out, back } = await chain(Math.min(...wait.map(r => made(r.order_id)), ...wait.map(r => r.at), ...past.map(o => o.created_at)) - 60);
      const used = new Set(svc.all<any>("SELECT hash FROM frag_tx WHERE hash<>''").map(x => x.hash));
      for (const r of wait) {
        const hit = r.state === 'seen' ? out.find(x => x.hash === r.hash) : out.find(x => !used.has(x.hash) && x.t >= r.at - 180 && raw(x.dest) === raw(r.dest) && x.nano === r.nano);
        if (!hit) { if (r.state === 'wait' && now - r.at > GIVE_UP) lost(r, 'none'); continue; }
        used.add(hit.hash);
        if (!plain(r.order_id) && back.some(b => b.t >= hit.t && b.t < hit.t + 900 && raw(b.dest) === raw(r.dest) && b.nano >= r.nano * .8)) { lost(r, 'back'); continue; }
        set(r.order_id, now - hit.t < 60 ? 'seen' : 'ok', hit.hash); // rad etilsa pul shu 1 daqiqada qaytadi
        if (order(r.order_id)?.status === 'pending') svc.decideOrder(r.order_id, true);
      }
      if (past.length) {
        const rate = Number(svc.textSetting('ton_cost_som')) || 0;
        for (const o of past) {
          const n = /\d+/.exec(o.title)?.[0], near = out.filter(x => !used.has(x.hash) && x.t >= o.created_at - 10 && x.t <= (o.decided_at || o.created_at) + 180);
          const kind = /Stars/.test(o.title) ? /stars/i : /premium/i, est = rate ? svc.setting(`ocost_${o.id}`, 0) / rate * 1e9 : 0;
          const hit = near.find(x => kind.test(x.text) && x.text.includes(String(n))) ?? near.find(x => est && Math.abs(x.nano - est) < est * .25);
          const r: Row = { order_id: o.id, dest: hit?.dest ?? '', nano: hit?.nano ?? 0, at: o.created_at, hash: '', state: 'check' };
          svc.run("INSERT OR IGNORE INTO frag_tx(order_id,dest,nano,at,state) VALUES(?,?,?,?,'check')", r.order_id, r.dest, r.nano, r.at);
          if (!near.length && Math.min(...[...out, ...back].map(x => x.t)) > o.created_at) continue; // hamyon o'shandan keyin ochilgan (almashgan): bilib bo'lmaydi
          if (!near.length) { lost(r, 'none'); continue; } // shu paytda hamyondan umuman pul chiqmagan
          if (!hit) continue; // noaniq: adminda «tekshirib bo'lmadi»
          used.add(hit.hash);
          if (back.some(b => b.t >= hit.t && b.t < hit.t + 900 && raw(b.dest) === raw(hit.dest) && b.nano >= hit.nano * .8)) lost(r, 'back'); else set(o.id, 'ok', hit.hash);
        }
      }
    } finally { busy = false; }
  }
  const state = (id: number) => svc.get<Row>('SELECT * FROM frag_tx WHERE order_id=?', id);
  /** Bormagan, lekin «bajarildi» deb yozilgan buyurtma: pulni qaytarish */
  function undo(id: number) {
    if (!['none', 'back'].includes(state(id)?.state ?? '')) throw new AppError("Bu buyurtma bormagani tasdiqlanmagan", 409);
    const o = svc.undoOrder(id); set(id, 'undone'); return o;
  }
  /** Qayta yuborish. Holat darhol o'zgaradi: ikki marta bosilsa ham ikkinchisi o'tmaydi */
  async function resend(id: number, buy: (kind: 'stars' | 'premium', target: string, n: number, before: (dest: string, nano: number) => void) => Promise<unknown>) {
    const s = state(id), o = order(id);
    if (!o || plain(id) || o.status !== 'done' || !['none', 'back'].includes(s?.state ?? '')) throw new AppError('Bu buyurtmani qayta yuborib bo\'lmaydi', 409);
    set(id, 'send');
    try { await buy(/Stars/.test(o.title) ? 'stars' : 'premium', o.target, Number(/\d+/.exec(o.title)![0]), (d, n) => begin(id, d, n)); sent(id); return { ok: true }; }
    catch (e: any) { if (e?.sent) sent(id); else set(id, s!.state); throw e; }
  }
  return { begin, sent, drop, tick, state, undo, resend };
}
export type FragWatch = ReturnType<typeof makeFragWatch>;
