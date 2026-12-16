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

export function makeMarketapp(token = process.env.MARKETAPP_TOKEN || '', fetcher: typeof fetch = fetch) {
  const enabled = !!token;
  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!enabled) throw new Error('MARKETAPP_TOKEN kiritilmagan');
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
  return { enabled, list };
}
export type Marketapp = ReturnType<typeof makeMarketapp>;
