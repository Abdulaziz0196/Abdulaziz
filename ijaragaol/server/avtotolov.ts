/** Karta avto-to'lov tizimi (s.gegonet.uz/avtotolov): to'lov yaratish, webhook imzosi, holatni tekshirish. */
import { createHmac, timingSafeEqual } from 'node:crypto';
import { AppError, type Service } from './service.ts';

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
    if (!t || t.status !== 'pending') return false;
    const amt = Math.round(Number(paidAmount));
    if (Number.isFinite(amt) && amt > 0 && amt !== t.amount) svc.run('UPDATE topups SET amount=? WHERE id=?', amt, t.id);
    try { svc.decideTopup(t.id, true); return true; } catch { return false; }
  }

  /** Zaxira: webhook yetib kelmasa ham, kutilayotgan to'lovlar holati har necha soniyada tekshiriladi. */
  async function poll(svc: Service) {
    if (!enabled()) return;
    const rows = svc.all<any>("SELECT id, note FROM topups WHERE status='pending' AND provider='avtotolov' AND created_at>? ORDER BY id DESC LIMIT 20", Math.floor(Date.now() / 1000) - 900);
    for (const r of rows) {
      const inv = /inv:([^;\s]+)/.exec(r.note || '')?.[1]; if (!inv) continue;
      try { const j = await status(inv); const d = j.data && typeof j.data === 'object' ? j.data : j; if (isPaid(d.status ?? d.state ?? j.status)) settle(svc, r.id, d.amount); } catch { /* keyingi safar */ }
    }
    // 5 daqiqada to'lanmagan so'rovlar avtomatik bekor qilinadi (to'lov provayderida ham)
    const stale = svc.all<any>("SELECT id, note FROM topups WHERE status='pending' AND provider='avtotolov' AND created_at<=? ORDER BY id LIMIT 50", Math.floor(Date.now() / 1000) - 305);
    for (const r of stale) {
      const inv = /inv:([^;\s]+)/.exec(r.note || '')?.[1];
      try {
        if (inv) { const j = await status(inv); const d = j.data && typeof j.data === 'object' ? j.data : j; if (isPaid(d.status ?? d.state ?? j.status)) { settle(svc, r.id, d.amount); continue; } await cancel(inv).catch(() => {}); }
      } catch { /* provayder javob bermasa ham so'rov yopiladi */ }
      svc.run("UPDATE topups SET status='rejected', note='muddat tugadi (5 daqiqa)', decided_at=? WHERE id=? AND status='pending'", Math.floor(Date.now() / 1000), r.id);
    }
  }
  return { enabled, create, cancel, status, verify, isPaid, settle, poll };
}
export type Avtotolov = ReturnType<typeof makeAvtotolov>;
