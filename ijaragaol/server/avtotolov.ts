/** Karta avto-to'lov tizimi (s.gegonet.uz/avtotolov): to'lov yaratish, webhook imzosi, holatni tekshirish. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { config } from './config.ts';
import { AppError, type Service } from './service.ts';

/** O'zi yopilgan so'rov belgisi (admin rad etgan so'rovda bo'lmaydi) */
const CLOSED = 'yopildi: ';

type Env = Record<string, string | undefined>;
type Fetcher = typeof fetch;

export function makeAvtotolov(env: Env, fetcher: Fetcher = fetch, keySrc?: () => string) {
  const key = () => keySrc?.() || env.AVTOTOLOV_KEY || '';
  const base = () => (env.AVTOTOLOV_URL || 'https://s.gegonet.uz/avtotolov/api.php').replace(/\?.*$/, '');
  const enabled = () => !!key();

  async function call(action: string, init: { method?: string; body?: unknown; query?: string } = {}): Promise<any> {
    const r = await fetcher(`${base()}?a=${action}${init.query ? '&' + init.query : ''}`, {
      method: init.method || 'GET',
      headers: { 'X-Api-Key': key(), 'content-type': 'application/json' },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: AbortSignal.timeout(15000),
    });
    const txt = await r.text();
    let j: any = null; try { j = JSON.parse(txt); } catch { /* not json */ }
    if (!r.ok || !j || j.error || j.ok === false) throw new AppError(String(j?.error || j?.message || `To'lov tizimi javob bermadi (${r.status})`).slice(0, 200));
    return j;
  }

  /** Yangi to'lov: mijoz qaytgan `amount` so'mni `card` ga o'tkazadi. */
  async function create(amount: number, orderId: string) {
    const j = await call('create', { method: 'POST', body: { amount, order_id: orderId } });
    const d = j.data && typeof j.data === 'object' ? j.data : j;
    return { id: String(d.id), amount: Math.round(Number(d.amount)) || amount, card: String(d.card || ''), expires_at: d.expires_at ?? null };
  }
  const cancel = (id: string) => call('cancel', { method: 'POST', body: { id: Number(id) } }).catch(() => {});
  const status = (id: string) => call('status', { query: `id=${encodeURIComponent(id)}` });

  /** Webhook imzosi: X-Signature = HMAC-SHA256(xom tana, KALIT) */
  function verify(raw: string, sig: string) {
    if (!key() || !sig) return false;
    const want = createHmac('sha256', key()).update(raw).digest('hex');
    const a = Buffer.from(want), b = Buffer.from(String(sig).trim().toLowerCase());
    return a.length === b.length && timingSafeEqual(a, b);
  }

  const isPaid = (s: unknown) => !/un-?paid|un-?confirm|un-?approved|incomplete|(^|[^a-z])(not?|fail\w*|wait\w*|pending|cancel\w*|expired|refund\w*)([^a-z]|$)/i.test(String(s ?? '')) && /paid|success|complete|confirm|approved|done|tolandi|to'landi/i.test(String(s ?? ''));

  /** Tushgan to'lovni qabul qilish (webhook ham, status-tekshiruv ham shu orqali). Qayta chaqirilsa zarar yo'q. */
  function settle(svc: Service, topupId: number, paidAmount?: number): boolean {
    const t = svc.get<any>("SELECT * FROM topups WHERE id=? AND provider='avtotolov'", topupId);
    if (!t || t.status === 'approved') return false;
    const amt = Math.round(Number(paidAmount));
    if (t.status === 'rejected') {
      // Muddati o'tgan yoki mijoz bekor qilgan so'rovga pul kechikib keldi: yo'qolmasin. Admin rad etganiga tegilmaydi
      if (!String(t.note || '').startsWith(CLOSED)) return false;
      const sum = amt > 0 ? amt : t.amount, twice = svc.get<any>("SELECT id FROM topups WHERE user_id=? AND id<>? AND status='approved' AND provider<>'avtotolov' AND amount=? AND created_at>=?", t.user_id, t.id, sum, t.created_at)
        ?? svc.get<any>("SELECT id FROM ledger WHERE user_id=? AND kind='admin_adjust' AND amount=? AND created_at>=?", t.user_id, sum, t.created_at);
      if (twice) { // chek yoki admin orqali allaqachon qo'shilgan bo'lishi mumkin: ikki marta tushmasin
        svc.run('UPDATE topups SET note=? WHERE id=?', String(t.note).slice(CLOSED.length), t.id);
        for (const a of config.adminIds) svc.notify(a, `⚠️ To'ldirish #${t.id} (${sum} so'm, ID ${t.user_id}) yopilgandan keyin to'landi. Shu summa mijozga boshqa yo'l bilan qo'shilgan ko'rinadi, shuning uchun avtomatik qo'shilmadi. Tekshirib ko'ring.`);
        return false;
      }
      svc.run("UPDATE topups SET status='pending' WHERE id=? AND status='rejected'", t.id);
    }
    if (Number.isFinite(amt) && amt > 0 && amt !== t.amount) svc.run('UPDATE topups SET amount=? WHERE id=?', amt, t.id);
    try { svc.decideTopup(t.id, true); return true; } catch { return false; }
  }

  /** Avtomatik yopish: hisob raqami izohda qoladi, pul kechikib kelsa topiladi */
  const close = (svc: Service, id: number, why: string) => { svc.run("UPDATE topups SET status='rejected', note=?||?||';'||note, decided_at=? WHERE id=? AND status='pending'", CLOSED, why, Math.floor(Date.now() / 1000), id); };
  /** Mijoz bekor qilmoqchi: pul allaqachon tushgan bo'lsa, bekor qilinmaydi, balansga qo'shiladi (true) */
  async function drop(svc: Service, t: { id: number; note?: string }, why: string): Promise<boolean> {
    const inv = /inv:([^;\s]+)/.exec(t.note || '')?.[1];
    if (inv && enabled()) {
      try { const j = await status(inv); const d = j.data && typeof j.data === 'object' ? j.data : j; if (isPaid(d.status ?? d.state ?? j.status)) { settle(svc, t.id, d.amount); return true; } } catch { /* holat noma'lum: kechikib kelsa webhook topadi */ }
      await cancel(inv);
    }
    close(svc, t.id, why);
    return svc.get<any>('SELECT status s FROM topups WHERE id=?', t.id)?.s === 'approved';
  }

  /** Zaxira: webhook yetib kelmasa ham, kutilayotgan to'lovlar holati har necha soniyada tekshiriladi. */
  let polling = false;
  async function poll(svc: Service) {
    if (!enabled() || polling) return; polling = true;
    try { await pollAll(svc); } finally { polling = false; }
  }
  async function pollAll(svc: Service) {
    const rows = svc.all<any>("SELECT id, note FROM topups WHERE status='pending' AND provider='avtotolov' AND created_at>? ORDER BY id DESC LIMIT 20", Math.floor(Date.now() / 1000) - 900);
    for (const r of rows) {
      const inv = /inv:([^;\s]+)/.exec(r.note || '')?.[1]; if (!inv) continue;
      try { const j = await status(inv); const d = j.data && typeof j.data === 'object' ? j.data : j; if (isPaid(d.status ?? d.state ?? j.status)) settle(svc, r.id, d.amount); } catch { /* keyingi safar */ }
    }
    // 5 daqiqada to'lanmagan so'rovlar avtomatik bekor qilinadi (to'lov provayderida ham)
    const stale = svc.all<any>("SELECT id, note, created_at FROM topups WHERE status='pending' AND provider='avtotolov' AND created_at<=? ORDER BY id LIMIT 50", Math.floor(Date.now() / 1000) - 305), hour = Math.floor(Date.now() / 1000) - 3600;
    for (const r of stale) {
      const inv = /inv:([^;\s]+)/.exec(r.note || '')?.[1];
      try {
        if (inv) { const j = await status(inv); const d = j.data && typeof j.data === 'object' ? j.data : j; if (isPaid(d.status ?? d.state ?? j.status)) { settle(svc, r.id, d.amount); continue; } await cancel(inv).catch(() => {}); }
      } catch { if (r.created_at > hour) continue; /* provayder jim: pul to'langan bo'lishi mumkin, 1 soat qayta so'raymiz */ }
      close(svc, r.id, 'muddat tugadi (5 daqiqa)');
    }
    await recheck(svc);
  }
  /** O'zi yopilgan so'rovlar 2 kun davomida qayta so'raladi: to'lov kech tasdiqlangan yoki xabari server o'chiq paytda kelgan bo'lsa ham pul yo'qolmasin.
   *  Ikki marta tushmaydi: settle() chek yoki admin orqali qo'shilganini tekshiradi */
  const seen = new Map<number, number>();
  async function recheck(svc: Service) {
    const t = Math.floor(Date.now() / 1000);
    const rows = svc.all<any>("SELECT id, user_id, note, decided_at FROM topups WHERE status='rejected' AND provider='avtotolov' AND note LIKE ? AND created_at>? ORDER BY id DESC LIMIT 300", CLOSED + '%', t - 2 * 86400)
      .filter(r => t - (seen.get(r.id) ?? 0) > (t - (r.decided_at || 0) < 3600 ? 60 : 900)).slice(0, 10); // yangisi har daqiqada, eskisi 15 daqiqada
    for (const r of rows) {
      const inv = /inv:([^;\s]+)/.exec(r.note || '')?.[1]; seen.set(r.id, inv ? t : Infinity); if (!inv) continue;
      try {
        const j = await status(inv), d = j.data && typeof j.data === 'object' ? j.data : j, st = d.status ?? d.state ?? j.status;
        if (isPaid(st)) { if (settle(svc, r.id, d.amount)) for (const a of config.adminIds) svc.notify(a, `✅ Kechikkan to'lov topildi: To'ldirish #${r.id}, mijoz (ID ${r.user_id}) balansiga qo'shildi.`); }
        else if (/cancel/i.test(String(st))) seen.set(r.id, Infinity); // bekor qilingan hisobga pul kelmaydi
      } catch { /* keyingi safar */ }
    }
  }
  return { enabled, create, cancel, status, verify, isPaid, settle, drop, poll };
}
export type Avtotolov = ReturnType<typeof makeAvtotolov>;
