/**
 * GamesDrop.io Partner API (https://partner.gamesdrop.io) — o'yin valyutasini avtomatik yetkazish.
 * Token faqat serverda (admin panel yoki GAMESDROP_TOKEN). Hujjat: gamesdrop.io/en/docs/partner-api
 */
export class GdError extends Error {
  constructor(public code: string, message: string, public unknown = false) { super(message); }
}

export interface GdQuote { offerId: number; productOfferId?: number; price: number; currency: string; inStock: boolean; needsUser: boolean; needsServer: boolean; name: string; direct: boolean }
export interface GdOrder { orderId?: number; status: string; transactionId?: string; failure?: string; key?: string }

export function makeGamesDrop(tokenSrc: () => string, fetcher: typeof fetch = fetch, baseUrl = process.env.GAMESDROP_URL || 'https://partner.gamesdrop.io') {
  const token = () => (tokenSrc() || process.env.GAMESDROP_TOKEN || '').trim();
  const enabled = () => !!token();
  async function call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<any> {
    const t = token();
    if (!t) throw new GdError('NO_TOKEN', 'GamesDrop token kiritilmagan');
    let res: Response, txt = '';
    try {
      res = await fetcher(baseUrl + path, { method, headers: { Authorization: t, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) }, body: body !== undefined ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(25_000) });
      txt = await res.text();
    } catch (e: any) { throw new GdError('NETWORK', String(e?.message || e).slice(0, 120), true); }
    let j: any = {}; try { j = txt ? JSON.parse(txt) : {}; } catch { /* html */ }
    const err = j?.error;
    if (!res.ok || err) {
      const code = String((typeof err === 'object' ? err?.code : err) || res.status), msg = String((typeof err === 'object' ? err?.message : '') || j?.message || txt.slice(0, 120) || code);
      throw new GdError(code, msg, res.status >= 500 || code === 'SERVICE_UNAVAILABLE');
    }
    return j;
  }
  const quote = (j: any, id: number): GdQuote => ({ offerId: id, productOfferId: j.productOfferId, price: Number(j.unitPrice ?? j.price), currency: String(j.currency || 'USD'), inStock: j.canFulfillQuantity !== false && (j.unlimitedQuantity || (j.availableQuantity ?? 1) > 0 || j.available > 0 || j.selectedKeyStock > 0 || j.isReturnDataForCustomer === false), needsUser: !!j.isRequiredGameUserId, needsServer: !!j.isRequiredGameServerId, name: String(j.offerName || j.productName || ''), direct: j.isReturnDataForCustomer === false });
  return {
    enabled,
    balance: () => call('GET', '/api/v1/offers/balance') as Promise<{ balance: number; isPostpaid: boolean; currency: { code: string } }>,
    async search(q: string, limit = 60) {
      const j = await call('POST', '/api/v1/offers/sync', { search: q, category: 'Top Up', limit, page: 1 });
      return (j.rows || []).map((r: any) => ({ offerId: Number(r.offerGroupId), product: String(r.productName || ''), name: String(r.offerGroupName || ''), price: Number(r.price), currency: String(r.currency || 'USD'), inStock: !!r.inStock, needsUser: !!r.isRequiredGameUserId, needsServer: !!r.isRequiredGameServerId, region: String(r.regionName || '') }));
    },
    async findOne(offerId: number): Promise<GdQuote> { return quote(await call('POST', '/api/v1/offers/find-one', { offerId: Number(offerId), quantity: 1 }), Number(offerId)); },
    servers: (offerId: number) => call('POST', '/api/v1/offers/servers', { offerId: Number(offerId) }) as Promise<Record<string, string>>,
    async check(offerId: number, gameUserId: string, gameServerId = ''): Promise<{ ok: boolean; login?: string; message?: string }> {
      const j = await call('POST', '/api/v1/offers/check-game-data', { offerId: Number(offerId), gameUserId, ...(gameServerId ? { gameServerId } : {}) });
      return j.status === 'VALID' ? { ok: true, login: j.gameUserLogin } : { ok: false, message: j.message };
    },
    async createOrder(p: { offerId: number; price: number; transactionId: string; productOfferId?: number; gameUserId?: string; gameServerId?: string }): Promise<GdOrder> {
      const j = await call('POST', '/api/v1/offers/create-order', { offerId: Number(p.offerId), price: p.price, transactionId: p.transactionId, ...(p.productOfferId ? { productOfferId: p.productOfferId } : {}), customer: { ...(p.gameUserId ? { gameUserId: p.gameUserId } : {}), ...(p.gameServerId ? { gameServerId: p.gameServerId } : {}) } });
      return { orderId: j.orderId, status: String(j.status || 'SUBMITTED'), transactionId: j.transactionId, key: typeof j.key === 'string' && j.key ? j.key : undefined };
    },
    async orderStatus(transactionId: string): Promise<GdOrder> {
      const j = await call('POST', '/api/v1/offers/order-status', { transactionId });
      return { orderId: j.orderId, status: String(j.status || ''), failure: j.failureReason || j.failureCode, key: typeof j.key === 'string' && j.key ? j.key : undefined };
    },
  };
}
export type GamesDrop = ReturnType<typeof makeGamesDrop>;
export const gdDone = (s: string) => s === 'COMPLETED' || s === 'DELIVERED';
export const gdFail = (s: string) => s === 'CANCELED' || s === 'FAILED' || s === 'REFUND';

import type { Service } from './service.ts';
const setKey = (svc: Service, k: string, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);

/** Kutilayotgan (SUBMITTED/PROCESSING yoki javobi yo'qolgan) donat buyurtmalarini GamesDrop'dan so'rab hal qiladi. */
export async function gdPoll(svc: Service, gd: GamesDrop, alert: (t: string) => void) {
  if (!gd.enabled()) return;
  const rows = svc.all<{ id: number; created_at: number; title: string; target: string; tx: string }>("SELECT o.id, o.created_at, o.title, o.target, s.value tx FROM orders o JOIN settings s ON s.key='gdo_'||o.id WHERE o.status='pending'");
  for (const o of rows) {
    try {
      const r = await gd.orderStatus(o.tx);
      if (gdDone(r.status)) { gdDeliverKey(svc, o.id, r.key); svc.decideOrder(o.id, true); svc.run('DELETE FROM settings WHERE key=?', `gdo_${o.id}`); }
      else if (gdFail(r.status)) { svc.decideOrder(o.id, false); svc.run('DELETE FROM settings WHERE key=?', `gdo_${o.id}`); alert(`⚠️ Donat #${o.id} (${o.title} → ${o.target}) GamesDrop'da ${r.status}${r.failure ? ` (${r.failure})` : ''}. Mijozga pul qaytarildi.`); }
    } catch (e) {
      const age = Math.floor(Date.now() / 1000) - o.created_at;
      if (age > 1800 && !svc.get('SELECT 1 x FROM settings WHERE key=?', `gdn_${o.id}`)) { setKey(svc, `gdn_${o.id}`, '1'); alert(`⚠️ Donat #${o.id} (${o.title} → ${o.target}) 30 daqiqadan beri hal bo'lmadi (${String((e as Error).message).slice(0, 100)}). GamesDrop paneldan tekshirib, «Xizmatlar → Buyurtmalar» da qo'lda hal qiling.`); }
    }
  }
}

/** Avto paketlarning tannarxi va ombor holatini yangilaydi (sotuv narxi shundan hisoblanadi). */
export async function gdRefresh(svc: Service, gd: GamesDrop) {
  if (!gd.enabled()) return;
  for (const p of svc.all<{ offer_id: number }>('SELECT offer_id FROM donat_packs WHERE offer_id IS NOT NULL AND active=1')) {
    try { const q = await gd.findOne(p.offer_id); if (q.price > 0) svc.donatCost(p.offer_id, q.price, q.currency, q.inStock); } catch { /* keyingi safar */ }
  }
}

/** Kalit/kod (UC voucher) bo'lgan mahsulotda kodni mijozga yuboradi va zaxira uchun saqlaydi. */
export function gdDeliverKey(svc: Service, orderId: number, key?: string) {
  if (!key) return;
  const o = svc.get<{ user_id: number; title: string }>('SELECT user_id, title FROM orders WHERE id=?', orderId);
  if (!o) return;
  setKey(svc, `gdk_${orderId}`, key);
  svc.notify(o.user_id, `🔑 ${o.title}\nKodingiz: ${key}\n\nO'yinda: Do'kon → Kodni faollashtirish (Redeem) bo'limiga kiriting. Kodni hech kimga bermang.`);
}
