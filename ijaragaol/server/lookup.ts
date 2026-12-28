/** Ega so'rasa AI bazadan o'zi qidiradi. Faqat O'QIYDI: tayyor so'rovlar, erkin SQL yo'q; kalit, parol va to'liq karta raqami chiqmaydi. */
import type { Service } from './service.ts';
import { findUsers, som } from './ai.ts';
import { placed, segment, SEGMENTS, segName } from './segment.ts';

export const LOOKUP_HELP = `QIDIRISH
Javob uchun kerakli narsa pastdagi ma'lumotda bo'lmasa, "bilmayman", "ko'ra olmayman" DEMA: faqat [[QIDIR {json}]] yoz (JSON bir qatorda, 3 tagacha), dastur bazadan topib beradi, keyin javob yozasan. Ruxsat so'rama. Turlari:
{"nima":"mijoz","soz":"@ali"} odamning hammasi: ijara, to'lov, buyurtma, balans harakati, yozishmasi (soz: ID, username yoki ism)
{"nima":"ijara"} | "buyurtma" | "toldirish" | "yechish": oxirgilari; "nomer":26 bittasi, "soz":"calendar" nomi yoki odami bo'yicha, "kun":7 shuncha kunlik
{"nima":"elon","soz":"cake"} bozordagi e'lonlar va narxi, arzonidan; "tur":"gift" | "username" | "number"
{"nima":"hisob","kun":14} har kunlik savdo; {"nima":"reyting"} hafta va oy topi; {"nima":"balanslar"} eng ko'p balans va qarzdorlar
{"nima":"xabar","soz":"tolov"} mijozlar xabarlari ichidan qidirish; {"nima":"suhbat","soz":"reklama"} ega bilan oldingi suhbatlaringdan (30 kun) qidirish
{"nima":"toifa","kimlar":"qoymagan"} shu toifadagi mijozlar ro'yxati. kimlar: ${Object.keys(SEGMENTS).join(', ')}`;

const at = (t: number | null) => t ? new Date((t + 5 * 3600) * 1000).toISOString().slice(0, 16).replace('T', ' ') : '';
const one = (v: unknown, n = 80) => String(v ?? '').replace(/[\s\[\]]+/g, ' ').trim().slice(0, n);
const prof = (svc: Service, r: any) => { const p = r.status === 'active' ? placed(svc, r) : null; return p === null ? '' : p ? ', profilida turibdi' : ", profiliga QO'YMAGAN"; };
const who = (r: any) => `${one(r.first_name, 40) || 'Mijoz'}${r.username ? ' @' + r.username : ''} (ID ${r.uid ?? r.id})`;

export function lookup(svc: Service, x: any): string {
  const now = Math.floor(Date.now() / 1000), soz = one(x?.soz, 60).replace(/^@/, ''), like = `%${soz.replace(/[%_\\]/g, '\\$&')}%`, no = Math.trunc(Number(x?.nomer)) || 0;
  const kun = Math.min(366, Math.max(0, Math.trunc(Number(x?.kun)) || 0)), from = kun ? now - kun * 86400 : 0;
  const list = (name: string, r: any[], f: (r: any) => string) => `${name}: ${r.length ? '\n' + r.map(z => '- ' + f(z)).join('\n') : "hech narsa topilmadi"}`;
  const rows = (tab: string, cols: string, uid: string, title: string, join = '') => svc.all<any>(`SELECT ${cols}, u.first_name, u.username, u.id uid FROM ${tab} t ${join} JOIN users u ON u.id=t.${uid} WHERE ${no ? 't.id=?' : `t.created_at>=? AND (${title} LIKE ? ESCAPE '\\' OR u.first_name LIKE ? ESCAPE '\\' OR u.username LIKE ? ESCAPE '\\' OR CAST(u.id AS TEXT)=?)`} ORDER BY t.id DESC LIMIT 20`, ...(no ? [no] : [from, like, like, like, soz]));
  switch (x?.nima) {
    case 'mijoz': {
      const f = soz ? findUsers(svc, soz) : []; if (!f.length) return `«${soz}» degan mijoz topilmadi`;
      if (f.length > 3) return list(`«${soz}» ismli ${f.length} kishi bor`, f.slice(0, 20), u => `${who(u)}, balans ${som(u.balance)}`);
      return f.map(u => {
        const q = (s: string) => svc.all<any>(s, u.id), c = svc.userCard(u.id) as any;
        return [`${who(u)}: balans ${som(u.balance)}, jami sarflagan ${som(c.spent)}, taklif qilgan ${c.referrals} kishi, ${svc.subInfo(u.id).active ? `Pro ${at(u.sub_until)} gacha` : "Pro yo'q"}, ${u.banned ? 'BLOKLANGAN, ' : ''}qo'shilgan ${at(u.created_at)}, oxirgi kirgan ${at(u.last_seen) || "noma'lum"}`,
          list('Ijaralari', q('SELECT r.*, l.title, l.kind FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.renter_id=? ORDER BY r.id DESC LIMIT 10'), r => `#${r.id} ${one(r.title)} ${r.days} kun ${som(r.total)} ${r.status}${prof(svc, r)}, ${at(r.created_at)}${r.ends_at ? ', tugashi ' + at(r.ends_at) : ''}`),
          list("To'ldirishlari", q('SELECT * FROM topups WHERE user_id=? ORDER BY id DESC LIMIT 6'), r => `#${r.id} ${som(r.amount)} ${r.provider === 'ton' ? 'TON' : 'karta'} ${r.status}, ${at(r.created_at)}`),
          list('Buyurtmalari', q('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 6'), r => `#${r.id} ${one(r.title)} ${som(r.price)} ${r.status}, ${at(r.created_at)}`),
          list('Balans harakati', q('SELECT * FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 10'), r => `${r.amount > 0 ? '+' : ''}${som(r.amount)} ${one(r.note || r.kind)}, ${at(r.created_at)}`),
          list('Oxirgi yozishma', q('SELECT * FROM messages WHERE user_id=? ORDER BY id DESC LIMIT 6').reverse(), r => `${r.from_admin ? 'biz' : 'mijoz'}: ${one(r.body, 150) || r.kind}`)].join('\n');
      }).join('\n\n');
    }
    case 'ijara': return list('IJARALAR', rows('rentals', 't.id, t.days, t.total, t.status, t.created_at, t.ends_at, l.title, l.kind', 'renter_id', 'l.title', 'JOIN listings l ON l.id=t.listing_id'), r => { const cost = svc.setting(`ma_cost_${r.id}`, 0); return `#${r.id} ${one(r.title)}, ${r.days} kun, ${som(r.total)}${cost ? ` (bizga tushgani ${som(cost)})` : ''}, ${r.status}${prof(svc, r)}, ${who(r)}, ${at(r.created_at)}${r.ends_at ? ', tugashi ' + at(r.ends_at) : ''}`; });
    case 'buyurtma': return list('BUYURTMALAR', rows('orders', 't.id, t.title, t.price, t.target, t.status, t.created_at', 'user_id', 't.title'), r => `#${r.id} ${one(r.title)}, ${som(r.price)}, kimga ${one(r.target, 40)}, ${r.status}, ${who(r)}, ${at(r.created_at)}`);
    case 'toldirish': return list("TO'LDIRISHLAR", rows('topups', 't.id, t.amount, t.provider, t.status, t.created_at', 'user_id', 't.provider'), r => `#${r.id} ${som(r.amount)}, ${r.provider === 'ton' ? 'TON' : 'karta'}, ${r.status}, ${who(r)}, ${at(r.created_at)}`);
    case 'yechish': return list('PUL YECHISHLAR', rows('withdrawals', 't.id, t.amount, t.card, t.status, t.created_at', 'user_id', 't.status'), r => `#${r.id} ${som(r.amount)}, karta oxiri ${String(r.card).slice(-4)}, ${r.status}, ${who(r)}, ${at(r.created_at)}`);
    case 'elon': { const k = /^(gift|username|number)$/.test(String(x.tur)) ? x.tur : '%', w = [k, like] as const, n = svc.get<any>("SELECT COUNT(*) n FROM listings WHERE status!='hidden' AND kind LIKE ? AND title LIKE ? ESCAPE '\\'", ...w).n;
      return list(`E'LONLAR (jami ${n} ta, arzonidan)`, svc.all<any>("SELECT * FROM listings WHERE status!='hidden' AND kind LIKE ? AND title LIKE ? ESCAPE '\\' ORDER BY price_per_day LIMIT 20", ...w), l => `#${l.id} ${one(l.title)} (${l.kind}): kuniga ${som(l.price_per_day)}, ${l.min_days}-${l.max_days} kun, ${l.status === 'rented' ? 'band' : "bo'sh"}`); }
    case 'hisob': { const day0 = Math.floor((now + 18000) / 86400) * 86400 - 18000, s = (q: string, a: number) => svc.get<any>(q, a, a + 86400);
      return list('KUNLIK HISOB', Array.from({ length: Math.min(31, kun || 7) }, (_, i) => day0 - i * 86400), a => { const r = s("SELECT COUNT(*) n, COALESCE(SUM(total),0) t FROM rentals WHERE status!='cancelled' AND created_at>=? AND created_at<?", a), o = s("SELECT COUNT(*) n, COALESCE(SUM(price),0) t FROM orders WHERE status='done' AND created_at>=? AND created_at<?", a), t = s("SELECT COUNT(*) n, COALESCE(SUM(amount),0) t FROM topups WHERE status='approved' AND created_at>=? AND created_at<?", a), u = s('SELECT COALESCE(SUM(member),0) n, COALESCE(SUM(member=0 AND member_at>0),0) t FROM users WHERE created_at>=? AND created_at<?', a); return `${at(a).slice(0, 10)}: ijara ${r.n} ta ${som(r.t)}, buyurtma ${o.n} ta ${som(o.t)}, to'ldirish ${t.n} ta ${som(t.t)}, yangi mijoz (kanalga a'zo) ${u.n}, faqat Start bosgan ${u.t}`; }); }
    case 'reyting': return (['week', 'month'] as const).map(p => list(p === 'week' ? 'HAFTALIK TOP' : 'OYLIK TOP', svc.contest(undefined, undefined, p).rows, (r: any) => `${r.rank}. ${who(r)}: ${som(r.spent)}`)).join('\n');
    case 'balanslar': return list("ENG KO'P BALANS", svc.all<any>('SELECT * FROM users WHERE balance>0 ORDER BY balance DESC LIMIT 15'), u => `${who(u)}: ${som(u.balance)}`) + '\n' + list('QARZDORLAR', svc.all<any>('SELECT * FROM users WHERE balance<0 ORDER BY balance LIMIT 15'), u => `${who(u)}: ${som(u.balance)}`);
    case 'xabar': return list('XABARLAR', svc.all<any>("SELECT m.body, m.created_at, u.first_name, u.username, u.id uid FROM messages m JOIN users u ON u.id=m.user_id WHERE m.from_admin=0 AND m.body LIKE ? ESCAPE '\\' ORDER BY m.id DESC LIMIT 20", like), r => `${who(r)}, ${at(r.created_at)}: ${one(r.body, 150)}`);
    case 'suhbat': return list('OLDINGI SUHBATLAR', svc.all<any>("SELECT role, content, t FROM ai_hist WHERE content LIKE ? ESCAPE '\\' ORDER BY id DESC LIMIT 15", like).reverse(), r => `${at(r.t)} ${r.role === 'user' ? 'ega' : 'sen'}: ${one(r.content, 250)}`);
    case 'toifa': { const k = Object.hasOwn(SEGMENTS, String(x.kimlar)) ? String(x.kimlar) : ''; if (!k) return "bunday toifa yo'q"; const l = segment(svc, k); return list(`${SEGMENTS[k].toUpperCase()} (${l.length} kishi)`, l.slice(0, 40), segName); }
    default: return "bunday qidiruv turi yo'q";
  }
}

const QIDIR = /\[\[\s*QIDIR\b\s*([\s\S]*?)\]\]/gi;
/** AI javobida [[QIDIR]] bo'lsa natijasi, bo'lmasa null */
export function runLookups(svc: Service, raw: string): string | null {
  const m = [...raw.matchAll(QIDIR)].slice(0, 3); if (!m.length) return null;
  return m.map(z => { try { return lookup(svc, JSON.parse(z[1])); } catch (e) { return e instanceof SyntaxError ? "JSON xato, qaytadan to'g'ri yoz" : 'qidirib bo\'lmadi'; } }).join('\n\n').slice(0, 9000);
}
