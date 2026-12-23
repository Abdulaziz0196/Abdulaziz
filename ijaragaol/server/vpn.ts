/** VPN sotuvi. Kalitni (ulanish havolasini) egasining alohida VPN boti beradi, bu bot faqat sotadi. Kelishuv matni: VPN_SPEC */
import { randomBytes } from 'node:crypto';
import { AppError, type Service } from './service.ts';

export interface Plan { id: string; days: number; gb: number; price: number; pro: number }
const PRE = 'ijaragaol-', RETRY = 1800;
export const vpnTitle = (p: { days: number; gb: number }) => `VPN: ${p.days} kun, ${p.gb ? p.gb + ' GB' : 'cheksiz'}`;

export function makeVpn(svc: Service, alert: (t: string) => void, fetcher: typeof fetch = fetch, clock = () => Math.floor(Date.now() / 1000)) {
  const put = (k: string, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
  const url = () => svc.textSetting('vpn_url'), key = () => svc.textSetting('vpn_key');
  const plans = (): Plan[] => { try { const a = JSON.parse(svc.textSetting('vpn_plans') || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
  const on = () => svc.setting('vpn_on', 1) === 1 && !!url() && !!key() && plans().length > 0;
  async function call(body: object): Promise<any> {
    const r = await fetcher(url(), { method: 'POST', redirect: 'error', headers: { 'content-type': 'application/json', 'x-api-key': key() }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
    const t = await r.text(); let j: any = null; try { j = JSON.parse(t); } catch { /* html */ }
    if (!j || typeof j.ok !== 'boolean') throw new Error(`VPN bot ${r.status}: javob tushunarsiz`);
    return j;
  }
  const off = () => Math.min(90, svc.setting('vpn_off', 30)), proOf = (price: number) => Math.max(1000, Math.floor(price * (100 - off()) / 100 / 100) * 100);
  let asked = 0;
  /** Narxlar VPN botning o'zidan olinadi, Pro narxi foiz bilan arzonroq. Javob noto'g'ri bo'lsa eski tariflar qoladi */
  async function pull(): Promise<boolean> {
    if (svc.setting('vpn_auto', 1) !== 1 || !url() || !key()) return false; asked = clock();
    const j = await call({ action: 'plans' }); if (!j.ok || !Array.isArray(j.plans) || !j.plans.length) return false;
    const hex = (n: number, l: number) => Math.max(0, Math.floor(Number(n) || 0)).toString(16).padStart(l, '0').slice(-l);
    save({ plans: j.plans.slice(0, 12).map((p: any) => ({ id: hex(p.days, 3) + hex(p.gb, 5), days: p.days, gb: p.gb, price: p.price })) });
    put('vpn_pulled', String(clock())); return true;
  }
  const mine = (uid: number) => svc.all<any>("SELECT id,title,status,created_at,meta FROM orders WHERE user_id=? AND title LIKE 'VPN: %' AND status<>'refunded' ORDER BY id DESC LIMIT 20", uid).map(o => { let m: any = {}; try { m = JSON.parse(o.meta); } catch { /* bo'sh */ } return { id: o.id, title: o.title, status: o.status, link: m.link || '', until: m.until || 0, renewed: !!m.renewed }; });
  const catalog = (uid: number) => { const sub = svc.perkOf(uid) === 'sub'; return { on: on(), plans: plans().map(p => ({ ...p, full: p.price, price: sub ? p.pro : p.price })), mine: mine(uid) }; };
  const busy = new Set<number>();
  /** Bir xil order_id bilan qayta so'rash xavfsiz: VPN bot o'sha havolani qaytaradi */
  async function deliver(id: number): Promise<void> {
    if (busy.has(id)) return; busy.add(id);
    try {
      const o = svc.get<any>("SELECT * FROM orders WHERE id=? AND status='pending' AND title LIKE 'VPN: %'", id); if (!o || !url() || !key()) return;
      const m = JSON.parse(o.meta), j = await call({ action: 'create', order_id: PRE + id, days: m.days, gb: m.gb, ...(m.renew ? { renew: PRE + m.renew } : {}) });
      if (svc.get<any>('SELECT status FROM orders WHERE id=?', id)?.status !== 'pending') return; // shu orada admin hal qilgan
      if (!j.ok) { svc.decideOrder(id, false); alert(`🛡 VPN buyurtma #${id}: VPN bot rad etdi (${String(j.error ?? '').slice(0, 120)}). Pul mijozga qaytdi.`); return; }
      const link = String(j.link ?? ''); if (!/^(https|vless|vmess|trojan|ss|hysteria2|hy2|tuic|wireguard|happ):\/\/\S{4,3000}$/i.test(link)) throw new Error('VPN bot havola bermadi');
      const until = Number(j.expires_at) > clock() ? Math.floor(Number(j.expires_at)) : clock() + m.days * 86400;
      svc.run('UPDATE orders SET meta=? WHERE id=?', JSON.stringify({ ...m, link, until }), id); svc.decideOrder(id, true);
      if (m.renew) { const old = svc.get<any>('SELECT meta FROM orders WHERE id=?', m.renew); if (old) svc.run('UPDATE orders SET meta=? WHERE id=?', JSON.stringify({ ...JSON.parse(old.meta), renewed: 1 }), m.renew); }
      svc.notify(o.user_id, `🛡 VPN tayyor!\n${link}\n\nHavolani nusxalab, ilovaga qo'ying: Android'da GegoVPN, iPhone'da Happ. Yo'riqnoma: Xizmatlar → VPN.\nUni hech kimga bermang.`);
    } catch (e) {
      const o = svc.get<any>('SELECT status,created_at,meta FROM orders WHERE id=?', id); console.error('vpn', id, (e as Error).message);
      if (o?.status === 'pending' && clock() - o.created_at > 300 && !JSON.parse(o.meta).told) { svc.run('UPDATE orders SET meta=? WHERE id=?', JSON.stringify({ ...JSON.parse(o.meta), told: 1 }), id); alert(`⚠️ VPN buyurtma #${id} 5 daqiqada bajarilmadi: ${(e as Error).message.slice(0, 120)}. Yana urinib turibman, bo'lmasa ${RETRY / 60} daqiqada pul qaytadi.`); }
      if (o?.status === 'pending' && clock() - o.created_at > RETRY) { svc.decideOrder(id, false); void call({ action: 'cancel', order_id: PRE + id }).catch(() => {}); }
    } finally { busy.delete(id); }
  }
  function buy(uid: number, planId: string, price: number, renew = 0) {
    if (!on()) throw new AppError('Xizmat hozir mavjud emas', 503);
    const p = plans().find(x => x.id === planId); if (!p) throw new AppError('Paket topilmadi', 404);
    const sub = svc.perkOf(uid) === 'sub', cost = sub ? p.pro : p.price;
    if (cost !== price) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409);
    if (renew && !mine(uid).some(x => x.id === renew && x.status === 'done')) throw new AppError('Buyurtma topilmadi', 404);
    if (svc.get<{ n: number }>("SELECT COUNT(*) n FROM orders WHERE user_id=? AND status='pending' AND title LIKE 'VPN: %'", uid)!.n >= 2) throw new AppError('Oldingi VPN hali tayyorlanmoqda', 409);
    const o = svc.createDirectOrder(uid, vpnTitle(p), cost, '');
    svc.run('UPDATE orders SET meta=? WHERE id=?', JSON.stringify({ days: p.days, gb: p.gb, ...(renew ? { renew } : {}) }), o.id);
    if (!sub && p.pro < p.price) svc.proMiss(`o${o.id}`, uid, p.price - p.pro);
    void deliver(o.id);
    return { ok: true, id: o.id };
  }
  const tick = () => { if (clock() - asked > 600) pull().catch(e => console.error('vpn narx', (e as Error).message)); for (const o of svc.all<{ id: number }>("SELECT id FROM orders WHERE status='pending' AND title LIKE 'VPN: %' ORDER BY id LIMIT 20")) void deliver(o.id); };
  function save(b: any) {
    if (b.url !== undefined) { const u = String(b.url).trim(); let ok = u === ''; try { ok ||= new URL(u).protocol === 'https:'; } catch { /* xato */ } if (!ok || u.length > 300) throw new AppError("Manzil https:// bilan boshlansin"); put('vpn_url', u); }
    if (b.off !== undefined) { const o = Number(b.off); if (!Number.isInteger(o) || o < 0 || o > 90) throw new AppError('Pro chegirma 0–90 foiz'); put('vpn_off', String(o)); }
    if (b.auto !== undefined) put('vpn_auto', b.auto ? '1' : '0');
    if (b.on !== undefined) put('vpn_on', b.on ? '1' : '0');
    if (b.plans !== undefined) {
      if (!Array.isArray(b.plans) || b.plans.length > 12) throw new AppError('Tariflar 12 tadan oshmasin');
      const l = b.plans.map((x: any): Plan => { const n = (v: unknown) => Math.floor(Number(v) || 0), p = { id: /^[0-9a-f]{8}$/.test(String(x.id)) ? String(x.id) : randomBytes(4).toString('hex'), days: n(x.days), gb: n(x.gb), price: n(x.price), pro: n(x.pro) || Math.min(n(x.price), proOf(n(x.price))) };
        if (p.days < 1 || p.days > 730 || p.gb < 0 || p.gb > 10000 || p.price < 1000 || p.price > 10_000_000 || p.pro < 1000 || p.pro > p.price) throw new AppError("Tarif noto'g'ri: kun 1–730, narx 1 000 so'mdan, Pro narx oddiydan katta bo'lmasin"); return p; });
      put('vpn_plans', JSON.stringify(l));
    }
  }
  const newKey = () => { const k = randomBytes(24).toString('hex'); put('vpn_key', k); return k; };
  const test = async () => { if (!url() || !key()) throw new AppError('Avval manzil va kalitni kiriting'); try { const j = await call({ action: 'ping' }); if (!j.ok) throw new Error(String(j.error || 'rad etdi')); return { ok: true, prices: await pull().catch(() => false) }; } catch (e) { throw new AppError('Ulanmadi: ' + (e as Error).message.slice(0, 150)); } };
  const admin = () => ({ url: url(), tail: key().slice(-4), on: svc.setting('vpn_on', 1), live: on(), off: off(), auto: svc.setting('vpn_auto', 1), pulled: svc.setting('vpn_pulled', 0), plans: plans(), seen: svc.setting('card_used_seen', 0), sold: svc.get<any>("SELECT COUNT(*) n, COALESCE(SUM(price),0) s FROM orders WHERE status='done' AND title LIKE 'VPN: %'") });
  return { on, key, catalog, buy, deliver, tick, save, newKey, test, admin };
}
export type Vpn = ReturnType<typeof makeVpn>;
