/** Foyda tekshiruvi: hozirgi sozlamalarda har xizmatdan qancha qoladi va oxirgi 30 kunda aslida qancha qolgan (VPN kirmaydi). Hech narsani o'zgartirmaydi */
import type { Service } from './service.ts';
import type { MarketPay } from './marketpay.ts';
import type { StarGifts } from './stargifts.ts';
import { costRate, lastTonRate } from './marketapp.ts';
import { config } from './config.ts';

export interface MRow { name: string; cost: number; price: number; pro: number; note?: string; st: 'ok' | 'warn' | 'bad' }
export interface MTip { st: 'warn' | 'bad'; text: string; key?: string }
const som = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ') + " so'm";
const state = (cost: number, ...p: number[]): MRow['st'] => { const m = Math.min(...p); return m < cost ? 'bad' : m < cost * 1.03 ? 'warn' : 'ok'; };

export function makeMargin(svc: Service, pay?: MarketPay, sg?: StarGifts, clock = () => Math.floor(Date.now() / 1000)) {
  const S = svc.setting;
  return async () => {
    const rows: MRow[] = [], tips: MTip[] = [];
    const add = (name: string, cost: number, price: number, pro: number, note?: string) => { if (cost > 0) rows.push({ name, cost: Math.round(cost), price: Math.round(price), pro: Math.round(pro), note, st: state(cost, price, pro) }); };
    const market = lastTonRate(), buy = S('ton_buy_som', 0), rate = costRate(svc, market), subPct = Math.max(0, S('sub_markup_pct', 5)), rentPct = Math.max(0, S('sub_markup_rent', 20));
    if (market > 0 && buy < market * 1.005) tips.push({ st: 'warn', key: 'tonBuySom', text: `Narxlar bozor kursidan hisoblanyapti (1 TON = ${som(market)}). TON'ni bundan qimmat olsangiz, farqi sizdan ketadi. «Men 1 TON'ni necha so'mdan olaman» ga haqiqiy narxingizni yozing` });
    if (!(market > 0)) tips.push({ st: 'bad', text: "TON kursi olinmadi, ijara narxini tekshirib bo'lmadi. Birozdan keyin qayta tekshiring" });
    // Ijara: 7 kunlik o'rtacha misol
    const gas = Math.max(0, S('marketapp_gas_mton', 100)) / 1000 * rate, fee = svc.fees().serviceFee;
    for (const [k, n] of [['gifts', 'NFT gift ijarasi'], ['usernames', 'Username ijarasi'], ['numbers', '+888 raqam ijarasi']] as const) {
      const v = S(`marketapp_markup_${k}`, -1), pct = Math.max(0, v >= 0 ? v : S('marketapp_markup', 25)), c = 10_000 + gas;
      if (rate > 0) add(n, c, c * (1 + pct / 100) + fee, c * (1 + Math.min(pct, rentPct) / 100) + Math.round(fee / 2), `Misol: 10 000 so'mlik narsa, gaz va xizmat haqi bilan. Ustama ${pct}%, Pro ${Math.min(pct, rentPct)}%`);
    }
    if (pay) await Promise.all(([['stars', 50, '50 Stars'], ['stars', 500, '500 Stars'], ['premium', 3, 'Premium 3 oy'], ['premium', 12, 'Premium 12 oy']] as const).map(async ([k, n, name]) => { try { const [c, a, b] = await Promise.all([pay.fragCost(k, n), pay.fragSom(k, n, false), pay.fragSom(k, n, true)]); add(name, c, a, b); } catch { /* narx olinmadi */ } }));
    const c50 = rows.find(r => r.name === '50 Stars')?.cost ?? 0, p50 = S('stars50_pro', 9700);
    if (c50 && p50 > 0 && p50 < c50) {
      const loss = c50 - p50, stop = loss > S('stars50_loss', 1500);
      tips.push({ st: 'warn', key: 'stars50Pro', text: stop ? `Pro uchun 50 Stars aksiyasi o'zi to'xtagan: tannarx ${som(c50)}, aksiya narxi ${som(p50)}` : `Pro uchun 50 Stars aksiyasi: tannarx ${som(c50)}, siz ${som(p50)} ga sotasiz. Har birida ${som(loss)} minus, bitta Pro haftasiga ${S('stars50_week', 1)} marta oladi. Minus bo'lmasin desangiz narxni ${som(Math.ceil(c50 / 100) * 100)} qiling yoki 0 yozib o'chiring` });
    }
    const star = S('star_som_auto', 0) || S('star_som', 200);
    if (sg) add("Oddiy Telegram sovg'asi (15 ⭐)", 15 * star, sg.price(15), sg.price(15, true));
    // Donat
    const packs = svc.all<any>('SELECT * FROM donat_packs WHERE active=1'), noCost = packs.filter(p => !(p.cost > 0 && p.cur)).length;
    const dn: MRow[] = packs.filter(p => p.cost > 0 && p.cur).map(p => { const cost = svc.donatCostSom(p.cost, p.cur), price = svc.donatPrice(p), pro = p.offer_id ? Math.ceil(cost * (1 + Math.min(S('donat_markup', 8), subPct) / 100) / 100) * 100 : svc.donatBoth(p).pro; return { name: `Donat: ${p.game} ${p.title}`, cost, price, pro, st: state(cost, price, pro) }; }).sort((a, b) => Math.min(a.price, a.pro) / a.cost - Math.min(b.price, b.pro) / b.cost);
    const low = packs.filter(p => !p.offer_id && p.cost > 0 && p.cur && Math.min(p.price, p.price_pro > 0 ? p.price_pro : p.price) < svc.donatCostSom(p.cost, p.cur)).length;
    rows.push(...dn.filter(r => r.st === 'bad'), ...dn.filter(r => r.st !== 'bad').slice(0, 2));
    if (dn.length) tips.push(...(low ? [{ st: 'warn' as const, text: `Donat: ${low} ta paketga siz yozgan narx tannarxdan arzon (dollar kursi ${som(svc.donatCostSom(1, 'USD'))} bo'yicha). Bot ularni tannarxida sotyapti: minus yo'q, foyda ham yo'q. «Donat» bo'limida narxini yoki tannarxini to'g'rilang` }] : []));
    if (noCost) tips.push({ st: 'warn', text: `Donat: ${noCost} ta paketga tannarx yozilmagan, minusmi yo'qmi bilib bo'lmaydi` });
    const usd = svc.donatCostSom(1, 'USD'); if (svc.textSetting('smspool_key') && S('sp_on', 1) === 1) { const f = (p: number) => Math.ceil(usd * .3 * (1 + p / 100) / 100) * 100; add('Raqamlar (0.30 $ lik)', usd * .3, f(S('sp_pct', 40)), f(S('sp_pct_pro', 25))); }
    // ---- oxirgi 30 kun: aslida ----
    const from = clock() - 30 * 86400, f = svc.fees(), adm = new Set(config.adminIds);
    const cat = new Map<string, { name: string; n: number; income: number; cost: number; unknown: number }>(), minus: { what: string; at: number; income: number; cost: number }[] = [];
    const put = (name: string, what: string, at: number, income: number, cost: number, unknown = false) => { const c = cat.get(name) ?? { name, n: 0, income: 0, cost: 0, unknown: 0 }; c.n++; if (unknown) c.unknown++; else { c.income += income; c.cost += cost; if (cost > income) minus.push({ what, at, income: Math.round(income), cost: Math.round(cost) }); } cat.set(name, c); };
    for (const r of svc.all<any>("SELECT r.id,r.rent,r.fee,r.owner_id,r.created_at,l.title,l.meta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.status!='cancelled' AND r.created_at>=?", from)) {
      const ma = /"marketapp"/.test(String(r.meta)), free = S(`coin_rental_${r.id}`, 0) === 1, cost = S(`ma_cost_${r.id}`, 0), p2p = !ma && !adm.has(r.owner_id);
      const income = free ? 0 : p2p ? r.fee + r.rent * f.p2pPct / 100 : r.rent + r.fee;
      if (free && !cost) continue; // o'z narsangiz tekin berilgan: pul chiqmagan
      put(ma ? 'Marketapp ijarasi' : p2p ? "Odamlar e'lonidan ulush" : "O'z narsalaringiz ijarasi", `Ijara #${r.id} ${r.title}${free ? ' (tekin sovg\'a)' : ''}`, r.created_at, income, cost, ma && !cost);
    }
    for (const o of svc.all<any>("SELECT id,title,price,meta,created_at FROM orders WHERE status='done' AND created_at>=?", from)) {
      if (/"plan"|vpn/i.test(String(o.meta)) || /^VPN/i.test(o.title)) continue;
      const name = /Stars$/.test(o.title) ? 'Stars' : /^Premium/.test(o.title) ? 'Premium' : /^Raqam:/.test(o.title) ? 'Raqamlar' : /^Telegram sovg/.test(o.title) ? "Oddiy sovg'alar" : /"game"/.test(String(o.meta)) ? 'Donat' : 'Boshqa';
      let cost = S(`ocost_${o.id}`, 0);
      if (!cost && name === 'Donat') { try { const p = svc.get<any>('SELECT cost,cur FROM donat_packs WHERE id=?', JSON.parse(o.meta).pack); if (p?.cost > 0 && p.cur) cost = svc.donatCostSom(p.cost, p.cur); } catch { /* yo'q */ } }
      put(name, `#${o.id} ${o.title}`, o.created_at, o.price, cost, !cost);
    }
    const led = (...k: string[]) => svc.get<{ s: number | null }>(`SELECT SUM(amount) s FROM ledger WHERE kind IN (${k.map(() => '?').join(',')}) AND created_at>=?`, ...k, from)?.s ?? 0;
    const subs = -led('subscription'), given = led('referral') + led('prize') + led('promo');
    const cats = [...cat.values()].map(c => ({ ...c, income: Math.round(c.income), profit: Math.round(c.income - c.cost) })).sort((a, b) => a.profit - b.profit);
    const profit = cats.reduce((a, c) => a + c.profit, 0) + subs - given;
    // Sovrinlar: eng yomon holat = har g'olib faqat eng kam ballni yig'gan. Pro bo'lmaganlarda ijaradan qoladigan ulush bilan solishtiramiz
    const mk = Math.max(0, S('marketapp_markup_gifts', -1) >= 0 ? S('marketapp_markup_gifts', -1) : S('marketapp_markup', 25)), keep = mk / (100 + mk);
    for (const [p, n, k] of [['week', 'Haftalik', 'prizeMin'], ['month', 'Oylik', 'prizeMinMonth']] as const) {
      const c = svc.prizeCfg(p); if (!(c.pool > 0) || !(keep > 0)) continue;
      const top = c.pool * c.winners / (c.winners * (c.winners + 1) / 2), need = Math.ceil(top / keep / 10_000) * 10_000;
      if (c.min < need) tips.push({ st: 'warn', key: k, text: `${n} sovrin: 1-o'rin ${som(top)} oladi, lekin ${som(c.min)} savdo qilgan odamdan sizga taxminan ${som(c.min * keep)} qoladi. Minimal ballni ${som(need).replace(" so'm", '')} qilsangiz yoki sovrinni kamaytirsangiz minus bo'lmaydi` });
    }
    const ny = svc.nyCfg(); if (ny.on) tips.push({ st: 'warn', key: 'nyOn', text: `Yangi yil konkursi: ${som(ny.cash.reduce((a: number, b: number) => a + b, 0))} va ${ny.gifts} ta giftni 30 kunga berasiz (giftlar eng ko'pi ${som(ny.gifts * ny.giftMax * 30)}). Bu reklama xarajati, va'da qilingan` });
    const un = cats.reduce((a, c) => a + c.unknown, 0);
    if (minus.length) tips.unshift({ st: 'bad', text: `Oxirgi 30 kunda ${minus.length} ta savdo minus bo'lgan, jami ${som(minus.reduce((a, m) => a + m.cost - m.income, 0))}. Ro'yxati pastda` });
    return { rows, tips, days30: { cats, subs, given, profit, unknown: un }, minus: minus.sort((a, b) => b.at - a.at).slice(0, 15), ton: { market: Math.round(market), used: Math.round(rate) } };
  };
}
