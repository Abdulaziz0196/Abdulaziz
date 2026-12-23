/**
 * Marketapp -> our market. Periodically imports the rentable gifts / usernames / numbers as listings
 * (price = Marketapp cost in so'm + markup %), hides the ones that are gone, and tells the admins what was added.
 * Fulfilment (paying Marketapp from the hot wallet and handing access over) lives in marketpay.ts.
 */
import { config } from './config.ts';
import type { Service } from './service.ts';
import { tonRate, costRate, type Marketapp, type RentItem, type RentKind } from './marketapp.ts';

const KIND: Record<RentKind, 'gift' | 'username' | 'number'> = { gifts: 'gift', usernames: 'username', numbers: 'number' };
const LABEL: Record<RentKind, string> = { gifts: 'gift', usernames: 'username', numbers: 'raqam' };
const KINDS: RentKind[] = ['gifts', 'usernames', 'numbers'];

/** Foiz: avval turga xos (gift/username/raqam), bo'lmasa umumiy marketapp_markup */
export const markupPct = (svc: Service, kind?: string) => { const v = kind ? svc.setting(`marketapp_markup_${kind}`, -1) : -1; return Math.max(0, v >= 0 ? v : svc.setting('marketapp_markup', 25)); };
const roundUp = (n: number) => Math.max(100, Math.ceil(n / 100) * 100);
export const somPerDay = (nanoPerDay: string, rate: number, pct: number) => roundUp(Number(nanoPerDay) / 1e9 * rate * (1 + pct / 100));

/** Pro obunachilar uchun aniqroq kunlik narx: 100 so'mga emas, 10 so'mga yaxlitlanadi */
export const exactPerDay = (nanoPerDay: string, rate: number, pct: number) => Math.max(10, Math.ceil(Number(nanoPerDay) / 1e9 * rate * (1 + pct / 100) / 10) * 10);

/** Telegram gift picture on Fragment's CDN: "Plush Pepe #2445" -> plushpepe-2445 */
export function giftImage(name: string): string | null {
  const m = /^(.*?)\s*#\s*(\d+)\s*$/.exec(name || '');
  if (!m) return null;
  const slug = m[1].toLowerCase().replace(/[^a-z0-9]/g, '');
  return slug ? `https://nft.fragment.com/gift/${slug}-${m[2]}.medium.jpg` : null;
}

export interface SyncResult { added: Record<string, number>; updated: number; hidden: number; skipped: string[] }

export function makeMarketSync(svc: Service, ma: Marketapp, notify: (u: number, t: string) => void, opts: { pages?: number; rate?: () => Promise<number> } = {}) {
  const getRate = opts.rate ?? (() => tonRate());
  const pages = opts.pages ?? 3;
  let running = false;
  let lastDigest = 0;

  async function fetchAll(kind: RentKind): Promise<RentItem[]> {
    const out: RentItem[] = []; let cursor: string | undefined;
    for (let i = 0; i < pages; i++) {
      const p = await ma.list(kind, { cursor, limit: 100, sort_by: undefined });
      out.push(...p.items);
      if (!p.cursor || !p.items.length) break;
      cursor = p.cursor;
    }
    return out;
  }

  async function sync(): Promise<SyncResult> {
    const res: SyncResult = { added: {}, updated: 0, hidden: 0, skipped: [] };
    if (!ma.enabled || running) return res;
    running = true;
    try {
      const rate = costRate(svc, await getRate());
      if (!(rate > 0)) { res.skipped.push('kurs'); return res; }
      svc.run("INSERT INTO settings(key,value) VALUES('ton_cost_som',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", String(rate));
      const owner = config.adminIds[0] ?? 0;
      const first = !svc.get<{ n: number }>("SELECT COUNT(*) n FROM listings WHERE meta LIKE '%\"marketapp\"%'")!.n;
      for (const kind of KINDS) {
        let items: RentItem[];
        try { items = await fetchAll(kind); } catch (e) { res.skipped.push(kind); console.error('marketsync', kind, e); continue; }
        const rows = svc.all<{ id: number; image_url: string | null; status: string; price_per_day: number; min_days: number; max_days: number; meta: string }>(
          "SELECT id,image_url,status,price_per_day,min_days,max_days,meta FROM listings WHERE kind=? AND meta LIKE '%\"marketapp\"%'", KIND[kind]);
        if (!items.length && rows.length > 5) { res.skipped.push(kind); continue; } // suspicious empty answer: don't wipe the market
        const byAddr = new Map<string, (typeof rows)[number]>();
        for (const r of rows) { try { byAddr.set(JSON.parse(r.meta).marketapp.nft_address, r); } catch { /* ignore */ } }
        const seen = new Set<string>();
        const traits = (it: RentItem) => { const o: Record<string, string> = {}; for (const a of it.attributes || []) { const t = String(a.trait_type || '').toLowerCase(); if (a.value && (t === 'model' || t === 'backdrop' || t === 'symbol')) o[t] = String(a.value); } return o; };
        for (const it of items) {
          seen.add(it.nft_address);
          const basePrice = somPerDay(it.price_per_day, rate, markupPct(svc, kind)), exact = exactPerDay(it.price_per_day, rate, markupPct(svc, kind));
          const minD0 = Math.max(1, Math.ceil(it.min_duration / 86400)), maxD0 = Math.max(minD0, Math.floor(it.max_duration / 86400));
          const lim = (_p: number): [number, number] => [minD0, maxD0]; // muddat chegarasi har foydalanuvchi uchun so'rov paytida qo'llanadi (obuna / birinchi buyurtma — 31 kun)
          const ex = byAddr.get(it.nft_address);
          if (!ex) {
            const [minD, maxD] = lim(basePrice);
            const sub = (it.attributes || []).slice(0, 3).map(a => a.value).filter(Boolean).join(' · ');
            const meta = JSON.stringify({ ...traits(it), exact, marketapp: { nft_address: it.nft_address, kind, nano_per_day: it.price_per_day, sellable: !!it.is_sellable_during_rent } });
            svc.run('INSERT INTO listings(owner_id,kind,title,subtitle,price_per_day,min_days,max_days,status,meta,created_at,image_url) VALUES(?,?,?,?,?,?,?,?,?,?,?)',
              owner, KIND[kind], it.nft_name || it.nft_address.slice(0, 10), sub, basePrice, minD, maxD, 'active', meta, Math.floor(Date.now() / 1000), kind === 'gifts' ? giftImage(it.nft_name) : null);
            res.added[kind] = (res.added[kind] || 0) + 1;
          } else {
            const m = JSON.parse(ex.meta);
            const base = basePrice; // chegirmasiz narx
            const cost = Number(it.price_per_day) / 1e9 * rate * 1.02; // chegirma tannarxdan pastga tushirmaydi
            const price = m.discount ? Math.min(base, roundUp(Math.max(cost, base * (1 - m.discount / 100)))) : base;
            if (m.discount) m.base = base;
            const ex10 = m.discount ? Math.max(10, Math.ceil(Math.max(cost, exact * (1 - m.discount / 100)) / 10) * 10) : exact;
            const exactChanged = m.exact !== ex10; m.exact = ex10;
            const [minD, maxD] = lim(price);
            const tr = traits(it); const trNew = Object.entries(tr).some(([k, v]) => m[k] !== v); if (trNew) Object.assign(m, tr);
            const changed = exactChanged || trNew || ex.price_per_day !== price || (m.discount && m.base !== base) || ex.min_days !== minD || ex.max_days !== maxD || m.marketapp.nano_per_day !== it.price_per_day;
            if (kind === 'gifts' && !ex.image_url) { const im = giftImage(it.nft_name); if (im) svc.run('UPDATE listings SET image_url=? WHERE id=?', im, ex.id); }
            if (ex.status === 'rented') continue; // never touch an item mid-rental
            m.marketapp.nano_per_day = it.price_per_day;
            const revive = ex.status === 'hidden' && m.marketapp.gone;
            if (revive) delete m.marketapp.gone;
            if (changed || revive) {
              svc.run('UPDATE listings SET price_per_day=?,min_days=?,max_days=?,meta=?,status=? WHERE id=?', price, minD, maxD, JSON.stringify(m), revive ? 'active' : ex.status, ex.id);
              res.updated++;
            }
          }
        }
        for (const [addr, r] of byAddr) {
          if (seen.has(addr) || r.status !== 'active') continue;
          const m = JSON.parse(r.meta); m.marketapp.gone = 1;
          svc.run("UPDATE listings SET status='hidden', meta=? WHERE id=?", JSON.stringify(m), r.id);
          res.hidden++;
        }
      }
      const total = Object.values(res.added).reduce((a, b) => a + b, 0);
      if (total > 0) {
        const put = (k: string, v: number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
        put('ma_new_at', Math.floor(Date.now() / 1000)); put('ma_new_n', total);
        const parts = KINDS.filter(k => res.added[k]).map(k => `${res.added[k]} ta ${LABEL[k]}`).join(', ');
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'ma_new_txt', parts);
        if (svc.setting('marketapp_notify_admin', 0) === 1) config.adminIds.forEach(a => notify(a, `🆕 Bozorga yangi narsalar qo'shildi: ${parts}.\nNarx: Marketapp narxi + ustama (turiga qarab).`));
        // optional digest to users: off by default, never on the very first import, at most once per 6 hours
        if (!first && svc.setting('marketapp_notify_users', 0) === 1 && Date.now() - lastDigest > 6 * 3600_000) {
          lastDigest = Date.now();
          for (const u of svc.audience('all')) notify(u, `🆕 Bozorga ${parts} qo'shildi! Ilovani oching.`);
        }
      }
      return res;
    } finally { running = false; }
  }
  return { sync };
}
export type MarketSync = ReturnType<typeof makeMarketSync>;
