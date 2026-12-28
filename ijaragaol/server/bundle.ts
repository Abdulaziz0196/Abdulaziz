/** To'plam: mijoz 2 va undan ko'p narsani bitta to'lovda oladi. Chegirma faqat FOYDADAN beriladi, tannarxga tegmaydi */
import { AppError, type Service } from './service.ts';
import type { MarketPay } from './marketpay.ts';

export interface BundleItem { type: 'rent' | 'stars' | 'premium' | 'vpn' | 'donat'; listing?: number; days?: number; n?: number; target?: string; plan?: string; pack?: number; uid?: string; server?: string }
interface Line { price: number; /** chegirma shundan hisoblanadi */ profit: number; title: string; err?: string }
type Run = (uid: number, b: any) => unknown;
const MAX = 8;

export function makeBundle(svc: Service, d: { run: Record<'rent' | 'frag' | 'donat' | 'vpn', Run>; vpnPlans: (uid: number) => { id: string; price: number; pro: number; days: number; gb: number }[]; pay?: MarketPay; fragOn: () => boolean; fragPrice: (uid: number, kind: 'stars' | 'premium', n: number) => Promise<number>; checkId: (pack: any, uid: string, server: string) => Promise<void>; alert?: (t: string) => void; wait?: number }) {
  const on = () => svc.setting('bundle_on', 1) === 1;
  const pct = (n: number) => n < 2 ? 0 : Math.min(60, Math.max(0, n === 2 ? svc.setting('bundle_2', 20) : n === 3 ? svc.setting('bundle_3', 30) : svc.setting('bundle_4', 40)));
  const int = (v: unknown) => Math.floor(Number(v) || 0), busy = new Set<number>();

  function clean(raw: unknown): BundleItem[] {
    if (!Array.isArray(raw) || !raw.length) throw new AppError("To'plam bo'sh");
    if (raw.length > MAX) throw new AppError(`To'plamga ko'pi bilan ${MAX} ta narsa sig'adi`);
    const seen = new Set<string>();
    return raw.map((x: any) => {
      const s = (v: unknown, l: number) => String(v ?? '').trim().slice(0, l);
      const it: BundleItem = x?.type === 'rent' ? { type: 'rent', listing: int(x.listing), days: int(x.days) } : x?.type === 'stars' || x?.type === 'premium' ? { type: x.type, n: int(x.n), target: s(x.target, 40) }
        : x?.type === 'vpn' ? { type: 'vpn', plan: s(x.plan, 20) } : x?.type === 'donat' ? { type: 'donat', pack: int(x.pack), uid: s(x.uid, 40), server: s(x.server, 40) } : (() => { throw new AppError("Noto'g'ri tur"); })();
      const k = it.type === 'rent' ? 'r' + it.listing : it.type; if (seen.has(k)) throw new AppError("Bu narsa to'plamda bor"); seen.add(k); // xizmatlar har turidan bittadan
      return it;
    });
  }
  async function line(uid: number, it: BundleItem): Promise<Line> {
    if (it.type === 'rent') {
      const l = svc.get<any>('SELECT * FROM listings WHERE id=?', it.listing!); if (!l) throw new AppError("E'lon topilmadi", 404);
      if (l.status !== 'active') throw new AppError("Bu e'lon hozir ijarada");
      if (!svc.botStock(l)) throw new AppError("Bu e'lon to'plamga kirmaydi");
      const q = svc.quote(uid, l.id, it.days!), ma = /"marketapp"/.test(String(l.meta)), cost = svc.maCost(l.meta, q.days), m = Math.max(0, svc.setting('marketapp_markup', 25));
      // O'z narsasi: tannarxi yozilmagan, shuning uchun foyda deb faqat odatdagi ustama qismi olinadi
      return { price: q.total, profit: ma ? (cost > 0 ? q.rent + q.fee - cost : 0) : Math.floor(q.rent * m / (100 + m)) + q.fee, title: l.title };
    }
    if (it.type === 'stars' || it.type === 'premium') {
      if (!d.pay || !d.fragOn()) throw new AppError('Xizmat hozir mavjud emas', 503);
      const price = await d.fragPrice(uid, it.type, it.n!), cost = await d.pay.fragCost(it.type, it.n!);
      return { price, profit: price - Math.ceil(cost), title: it.type === 'stars' ? `${it.n} Stars` : `Premium ${it.n} oy` };
    }
    if (it.type === 'vpn') { // tannarxi noma'lum: Pro narxidan pastga tushirilmaydi
      const p = d.vpnPlans(uid).find(x => x.id === it.plan); if (!p) throw new AppError('Paket topilmadi', 404);
      return { price: p.price, profit: p.price - p.pro, title: `VPN: ${p.days} kun, ${p.gb ? p.gb + ' GB' : 'cheksiz'}` };
    }
    const p = svc.donatFor(uid, it.pack!, it.uid!);
    return { price: p.price, profit: p.cost > 0 ? p.price - p.cost : 0, title: p.title };
  }
  async function price(uid: number, items: BundleItem[]) {
    const lines: Line[] = await Promise.all(items.map(it => line(uid, it).catch(e => { if (!(e instanceof AppError)) throw e; return { price: 0, profit: 0, title: '', err: e.message }; })));
    const good = lines.filter(l => !l.err), offAt = (n: number) => lines.map(l => l.err ? 0 : Math.floor(Math.max(0, l.profit) * pct(n) / 100)), offs = offAt(good.length), sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
    return { lines, offs, n: good.length, old: sum(lines.map(l => l.price)), save: sum(offs), next: Math.max(0, sum(offAt(good.length + 1)) - sum(offs)) };
  }
  async function quote(uid: number, raw: unknown) {
    if (!on()) throw new AppError('Xizmat hozir mavjud emas', 503);
    const items = clean(raw), p = await price(uid, items), total = p.old - p.save, balance = svc.user(uid)?.balance ?? 0;
    return { items: p.lines.map((l, i) => ({ title: l.title, price: l.price, now: l.price - p.offs[i], err: l.err })), n: p.n, old: p.old, save: p.save, total, next: p.next, balance, shortfall: Math.max(0, total - balance) };
  }
  /** Pul yechilishidan oldin hammasi tekshiriladi: narxi, balans, qabul qiluvchi, o'yin ID */
  async function precheck(uid: number, it: BundleItem) {
    if (it.type === 'stars' || it.type === 'premium') {
      if (!/^@?[A-Za-z0-9_]{4,32}$/.test(it.target!)) throw new AppError('Telegram username kiriting (masalan @ism)');
      const who = await d.pay!.fragRecipient(it.type, it.target!); if (!who) throw new AppError("Bu username Telegram'da topilmadi");
      if (who.premium) throw new AppError('Bu foydalanuvchida Premium allaqachon bor');
    }
    if (it.type === 'donat') { const p = svc.get<any>('SELECT * FROM donat_packs WHERE id=? AND active=1', it.pack!); if (p) await d.checkId(p, it.uid!, it.server!); }
  }
  async function buy(uid: number, raw: unknown, seen: number) {
    if (!on()) throw new AppError('Xizmat hozir mavjud emas', 503);
    if (busy.has(uid)) throw new AppError("Oldingi to'plam hali tayyorlanmoqda", 409);
    busy.add(uid); let bg = false;
    try {
      const items = clean(raw); if (items.length < 2) throw new AppError("To'plamda kamida 2 ta narsa bo'lsin");
      await Promise.all(items.map(it => precheck(uid, it)));
      const p = await price(uid, items), bad = p.lines.find(l => l.err), total = p.old - p.save;
      if (bad) throw new AppError(bad.err!, 409);
      if (!(seen > 0) || total > seen) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409);
      const lack = total - (svc.user(uid)?.balance ?? 0); if (lack > 0) throw new AppError(`Balans yetmaydi: ${lack} so'm kerak`, 402);
      const perk = svc.perkOf(uid), res: { title: string; ok: boolean | null; error?: string }[] = p.lines.map(l => ({ title: l.title, ok: null }));
      const one = async (i: number) => {
        const it = items[i], pr = p.lines[i].price;
        try {
          // Chegirma shu xaridning o'ziga yoziladi: bitta narsa bo'lmasa, aynan unga to'langan pul qaytadi
          await svc.inBundle({ uid, off: p.offs[i], perk }, async () => it.type === 'rent' ? d.run.rent(uid, { listing: it.listing, days: it.days, total: pr }) : it.type === 'vpn' ? d.run.vpn(uid, { plan: it.plan, price: pr })
            : it.type === 'donat' ? d.run.donat(uid, { pack: it.pack, uid: it.uid, server: it.server, price: pr }) : d.run.frag(uid, { kind: it.type, n: it.n, target: it.target, price: pr }));
          res[i].ok = true;
        } catch (e) { res[i].ok = false; res[i].error = e instanceof AppError ? e.message : 'Xatolik yuz berdi'; if (!(e instanceof AppError)) console.error('bundle', e); }
      };
      const work = Promise.all(items.map((_, i) => one(i))); bg = true;
      void work.then(() => { busy.delete(uid); const u = svc.user(uid); d.alert?.(`📦 To'plam: ${u?.username ? '@' + u.username : u?.first_name || uid}, ${items.length} ta narsa, jami ${total} so'm (chegirma ${p.save} so'm, foydangizdan)\n${res.map(r => `${r.ok ? '✅' : '↩️'} ${r.title}${r.error ? `: ${r.error}` : ''}`).join('\n')}`); }).catch(e => console.error('bundle', e));
      let t: any; await Promise.race([work, new Promise(r => { t = setTimeout(r, d.wait ?? 12_000); })]); clearTimeout(t); // uzoq cho'zilsa, natijani bot yozadi
      return { ok: true, total, save: p.save, items: res.map(r => ({ ...r })) };
    } finally { if (!bg) busy.delete(uid); }
  }
  return { on, quote, buy };
}
