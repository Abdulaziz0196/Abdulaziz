import type { Service } from './service.ts';
import { tonSelling } from './marketapp.ts';

/** AI narxni yoddan aytishi uchun: Stars, Premium va oddiy sovg'a narxlari orqa fonda yig'ilib turadi. Hammasi ilovadagi sotuv narxi (tannarx yozilmaydi). */
type Row = { t: string; n: number; full: number; pro: number };
interface Tab { at: number; stars: Row[]; premium: Row[]; gifts: Row[] }
const now = () => Math.floor(Date.now() / 1000);
const PACKS = [50, 100, 250, 500, 1000, 2500];

export function makePrices(svc: Service, pay: { fragSom: (k: 'stars' | 'premium', n: number, sub?: boolean) => Promise<number>; fragCost: (k: 'stars' | 'premium', n: number) => Promise<number> } | null, sg: { list: () => Promise<{ stars: number; emoji: string }[]>; price: (stars: number, sub?: boolean) => number } | null) {
  return async function tick() {
    const row = async (k: 'stars' | 'premium', n: number, t: string): Promise<Row> => ({ t, n, full: await pay!.fragSom(k, n, false), pro: await pay!.fragSom(k, n, true) });
    const some = async (l: Promise<Row>[]) => (await Promise.allSettled(l)).flatMap(x => x.status === 'fulfilled' && x.value.full > 0 ? [x.value] : []);
    const stars = pay ? await some(PACKS.map(n => row('stars', n, `${n} Stars`))) : [], premium = pay ? await some([3, 6, 12].map(n => row('premium', n, `Premium ${n} oy`))) : [];
    // Pro aksiyasi: 50 Stars (ilovadagi pro50 bilan bir xil shart)
    const p = stars.find(x => x.n === 50), base = svc.setting('stars50_pro', 9700);
    if (p && base > 0 && base < p.pro && await pay!.fragCost('stars', 50).then(c => c - base <= svc.setting('stars50_loss', 1500), () => false)) { p.pro = base; p.t = `50 Stars (Pro narxi haftasiga ${svc.setting('stars50_week', 1)} marta)`; }
    const by = new Map<number, string>(); for (const g of sg ? await sg.list().catch(() => []) : []) if (!(by.get(g.stars) ?? '').includes(g.emoji)) by.set(g.stars, (by.get(g.stars) ?? '') + g.emoji);
    const gifts = [...by].slice(0, 8).map(([n, e]) => ({ t: `${e} (${n} ⭐ lik)`, n, full: sg!.price(n, false), pro: sg!.price(n, true) }));
    if (stars.length || premium.length || gifts.length) svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'price_tab', JSON.stringify({ at: now(), stars, premium, gifts } satisfies Tab));
  };
}

const som = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ') + " so'm";
/** «Pro'siz 11 000 so'm, Pro bilan 10 500 so'm (500 so'm tejaydi)» */
export function both(svc: Service, full: number, pro: number): string {
  if (!(pro > 0) || pro >= full || svc.setting('hide_pro', 0) === 1) return som(full);
  return `Pro'siz ${som(full)}, Pro bilan ${som(pro)} (${som(full - pro)} tejaydi)`;
}

type Line = { t: string; short: string; full: number; pro: number; x?: string };
/** Shu mijozga ilovada ko'rinadigan narxlar, bo'lim-bo'lim. said = mijoz gapi («300 stars» desa, aynan shuni ham hisoblaydi) */
function groups(svc: Service, uid: number, said = ''): { fresh: boolean; list: { h: string; l: Line[] }[] } {
  const list: { h: string; l: Line[] }[] = [], on = (k: string) => svc.setting(k, 1) === 1, rg = (n: number) => svc.regional(uid, n), add = (h: string, l: Line[]) => { if (l.length) list.push({ h, l }); };
  let tab: Tab | null = null; try { tab = JSON.parse(svc.textSetting('price_tab') || 'null'); } catch { /* bo'sh */ }
  const fresh = !!tab && now() - tab.at < 1800;
  if (tab && fresh) {
    const to = (r: Row): Line => ({ t: r.t, short: r.t.replace(/ \(.*/, ''), full: rg(r.full), pro: rg(r.pro) }), stars = tab.stars.map(to), ref = tab.stars.find(x => x.n === 1000) ?? tab.stars.at(-1);
    if (ref) for (const n of new Set([...said.matchAll(/(\d[\d ]{0,6}\d|\d)\s*(?:ta\s+)?(?:star|yulduz|юлдуз|звезд|⭐)/gi)].map(m => Number(m[1].replace(/ /g, ''))))) {
      if (n < 50 || n > 100_000 || tab.stars.some(x => x.n === n)) continue;
      const c = (v: number) => rg(Math.ceil(v / ref.n * n / 100) * 100); stars.push({ t: `${n} Stars (taxminan)`, short: '', full: c(ref.full), pro: c(ref.pro) });
    }
    add('Telegram Stars', stars); add('Telegram Premium', tab.premium.map(to)); add("Oddiy Telegram sovg'asi", tab.gifts.map(g => ({ ...to(g), short: `Sovg'a ${g.t.replace(/ \(.*/, '')}` })));
  }
  for (const [k, t] of [['username', 'Username'], ['gift', 'NFT gift'], ['number', '+888 raqam']]) { // eng arzoni, xizmat haqi bilan (to'lanadigan summa)
    const l: Line[] = [];
    for (const x of svc.all<any>("SELECT id, title, min_days FROM listings WHERE kind=? AND status='active' AND owner_id<>? ORDER BY price_per_day*min_days, id LIMIT 5", k, uid)) {
      try { const q = svc.quote(uid, x.id, x.min_days || 1); if (!q.minutes) l.push({ t: `eng arzoni ${x.title}, ${q.days} kun, xizmat haqi ichida`, short: `${t} ijarasi, ${q.days} kun`, full: q.full_total || q.total, pro: q.pro_total || q.total }); } catch { /* olib bo'lmaydi */ }
    }
    add(`${t} ijarasi`, l.sort((a, b) => a.full - b.full).slice(0, 1));
  }
  const tn = rg(tonSelling(svc)); if (tn > 0) add('TON sotib olish (hamyonga o\'zi yuboriladi)', [{ t: '1 TON', short: '1 TON', full: tn, pro: tn }]);
  const [n, p] = svc.textSetting('sp_from').split('|').map(Number);
  if (svc.textSetting('smspool_key') && on('sp_on') && n > 0 && p > 0) add('Akkaunt ochish uchun raqam', [{ t: 'Telegram uchun, eng arzon davlat', short: 'Telegram ochish uchun raqam', full: rg(n), pro: rg(p) }]);
  if (svc.textSetting('vpn_url') && svc.textSetting('vpn_key') && on('vpn_on')) try { add('VPN', (JSON.parse(svc.textSetting('vpn_plans') || '[]') as any[]).map(x => { const t = `${x.days} kun, ${x.gb ? x.gb + ' GB' : 'cheksiz'}`; return { t, short: `VPN ${t}`, full: x.price, pro: x.pro }; })); } catch { /* tarif yo'q */ }
  for (const g of svc.donatCatalog(false, uid) as any[]) { const name = g.name ?? g.title ?? g.slug;
    add(`Donat, ${name}`, g.packs.slice(0, 8).map((x: any) => ({ t: x.title, short: `${name}: ${x.title}`, full: x.full, pro: x.pro, x: x.first ? `; shu mijozning birinchi donatiga ${som(x.price)}` : '' }))); }
  return { fresh, list };
}
/** AI uchun to'liq jadval */
export function priceFacts(svc: Service, uid: number, said = ''): string {
  const { fresh, list } = groups(svc, uid, said);
  return `NARXLAR (hozirgi, ilovadagi bilan bir xil. Faqat shu yerdagi raqamlarni ayt, o'zingdan narx to'qima. Ro'yxatda yo'q narsa so'ralsa, ilovada ko'rinishini ayt)
${fresh ? '' : "- Stars, Premium, sovg'a narxi hozir yangilanyapti: raqam aytma, bosh sahifada ko'rinishini ayt.\n"}${list.map(g => `- ${g.h}:\n${g.l.map(x => `  ${x.t}: ${both(svc, x.full, x.pro)}${x.x ?? ''}`).join('\n')}`).join('\n')}\n`;
}
/** Telefonni ko'tarmagan mijozga: kim tel qilgani, sababi va har xizmatning eng arzon narxi */
export function missedText(svc: Service, uid: number, why: string, rang = true): string {
  const l = groups(svc, uid).list.map(g => g.l.reduce((a, b) => (b.full < a.full ? b : a))), pro = svc.setting('hide_pro', 0) !== 1 && l.some(x => x.pro > 0 && x.pro < x.full);
  const name = String(svc.user(uid)?.first_name ?? '').slice(0, 40).trim();
  const ua = svc.textSetting('ua_user').replace(/^@/, '');
  return `${rang ? '📞' : '👋'} Assalomu alaykum${name ? ', ' + name : ''}! Men IjaragaOL botining sun'iy yordamchisiman.${rang ? " Sizga telefon qildim, lekin bog'lana olmadim." : ''}

Aytmoqchi bo'lganim: ${why.replace(/[.!?\s]+$/, '')}.${l.length ? `

Bizda bor xizmatlar, eng arzon narxi:
${l.slice(0, 14).map(x => `• ${x.short}: ${som(x.full)}${pro && x.pro < x.full ? `, Pro bilan ${som(x.pro)}` : ''}`).join('\n')}` : ''}${pro ? `

💎 Pro obuna ${som(svc.subInfo(uid).price)}, 25 kunga: hammasi arzonroq.` : ''}

${ua ? `📞 Gaplashib olmoqchi bo'lsangiz, @${ua} ga Telegramdan telefon qiling, o'zim javob beraman.\n` : ''}Savolingiz bo'lsa, yozing. Telefon kerak bo'lmasa, «tel qilmang» deng.`;
}
