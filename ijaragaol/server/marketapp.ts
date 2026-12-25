/**
 * Marketapp (marketapp.org) rental API client. Read-only catalog for now.
 * The API token is read from the MARKETAPP_TOKEN environment variable on the server only.
 */
const BASE = process.env.MARKETAPP_BASE || 'https://api.marketapp.org';

export type RentKind = 'gifts' | 'usernames' | 'numbers';
export interface RentItem {
  nft_address: string; nft_name: string; owner: string; attributes: { trait_type?: string; value?: string }[];
  min_duration: number; max_duration: number; price_per_day: string; is_sellable_during_rent?: boolean;
}
export interface RentPage { cursor: string | null; items: RentItem[] }

export function makeMarketapp(tokenSrc: string | (() => string) = () => process.env.MARKETAPP_TOKEN || '', fetcher: typeof fetch = fetch) {
  const tokenOf = () => (typeof tokenSrc === 'function' ? tokenSrc() : tokenSrc);
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = tokenOf();
    if (!token) throw new Error('MARKETAPP_TOKEN kiritilmagan');
    const r = await fetcher(BASE + path, { ...init, headers: { Authorization: token, 'content-type': 'application/json', ...(init.headers || {}) }, signal: AbortSignal.timeout(15000) });
    if (!r.ok) throw new Error(`Marketapp ${r.status}: ${(await r.text()).slice(0, 200)}`);
    return r.json() as Promise<T>;
  }
  async function list(kind: RentKind, opts: { cursor?: string; limit?: number; sort_by?: string } = {}): Promise<RentPage> {
    const q = new URLSearchParams({ limit: String(Math.min(100, Math.max(1, opts.limit ?? 30))) });
    if (opts.cursor) q.set('cursor', opts.cursor);
    if (opts.sort_by) q.set('sort_by', opts.sort_by);
    return call<RentPage>(`/v1/rent/${kind}/?${q}`);
  }
  interface Coll { name: string; address?: string; extra_data?: { floor?: string | number; items?: number } }
  /** Kolleksiyalar (gift) va ularning eng arzon sotuv narxi (floor, TON) */
  async function collections(): Promise<Coll[]> {
    const r = await call<any>('/v1/collections/gifts/');
    return (Array.isArray(r) ? r : r?.items ?? r?.collections ?? []) as Coll[];
  }
  return { get enabled() { return !!tokenOf(); }, list, collections };
}
export type Marketapp = ReturnType<typeof makeMarketapp>;

// ---------- TON -> so'm rate (public TonAPI), cached 1 minute ----------
let rateCache: { v: number; t: number } | null = null;
export const resetRateCache = () => { rateCache = null; };
/** Tannarx kursi: ega TON'ni bozordan qimmatroq olgan bo'lsa (ton_buy_som), narxlar o'sha kurs bilan hisoblanadi. Kurs noma'lum (0) bo'lsa 0 */
export const costRate = (svc: { setting(k: string, d: number): number }, market: number) => {
  if (!(market > 0)) return 0;
  const own = svc.setting('ton_buy_som', 0), at = svc.setting('ton_buy_at', 0); // at: ega narxini yozgan paytdagi bozor kursi
  return Math.max(market, own, own > 0 && at > 0 ? Math.round(own * market / at) : 0); // bozor ko'tarilsa ega sotuvchisi ham shuncha ko'taradi; tushsa olingan narxdan pastga tushmaydi
};
/** Mijozga 1 TON necha so'm: tannarx kursi + ega qo'shgan so'm (ton_sell_add) */
export const tonPrice = (svc: { setting(k: string, d: number): number }, cost: number) => cost > 0 ? Math.ceil((cost + Math.max(0, svc.setting('ton_sell_add', 3000))) / 10) * 10 : 0;
/** AI aytadigan sotuv narxi: xizmat o'chiq, hamyon ulanmagan yoki kurs yo'q bo'lsa 0 */
export const tonSelling = (svc: { setting(k: string, d: number): number }) => svc.setting('ton_sell', 1) === 1 && !!process.env.MARKETAPP_MNEMONIC && process.env.MARKETAPP_DRY_RUN !== '1' ? tonPrice(svc, costRate(svc, lastTonRate())) : 0;
/** Oxirgi kurs necha ms oldin olingan */
export const tonRateAge = () => rateCache ? Date.now() - rateCache.t : Infinity;
/** Oxirgi ma'lum kurs (30 daqiqagacha), so'rov yubormaydi */
export const lastTonRate = () => tonRateAge() < 1800_000 ? rateCache!.v : 0;
export async function tonRate(fetcher: typeof fetch = fetch): Promise<number> {
  if (rateCache && Date.now() - rateCache.t < 60_000) return rateCache.v;
  try {
    const r = await fetcher('https://tonapi.io/v2/rates?tokens=ton&currencies=uzs', { signal: AbortSignal.timeout(8000) });
    const v = Number((await r.json() as any)?.rates?.TON?.prices?.UZS);
    if (v > 0) { rateCache = { v, t: Date.now() }; return v; }
  } catch { /* fall through */ }
  return lastTonRate(); // 30 daqiqadan eski kursda sotmaymiz: 0 = kurs yo'q
}
