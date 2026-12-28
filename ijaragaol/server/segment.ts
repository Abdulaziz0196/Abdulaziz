/** Mijozlar toifalari: «giftni profiliga qo'ymaganlar», «ijarasi tugayotganlar»… Kim kirishini AI emas, shu kod bazadan aniqlaydi. */
import { config } from './config.ts';
import type { Service } from './service.ts';

export const SEGMENTS: Record<string, string> = {
  qoymagan: "ijaraga olgan gift/username'ini profiliga qo'ymaganlar", tugayapti: 'ijarasi 24 soat ichida tugaydiganlar', ijarachi: 'hozir ijarasi borlar',
  pro: 'Pro obunasi borlar', prosiz: "Pro obunasi yo'qlar", qarzdor: 'balansi minusdagilar', balansli: 'balansida puli borlar', xaridsiz: 'hali hech narsa olmaganlar', nofaol: '7 kundan beri kirmaganlar', javobsiz: 'javob kutayotganlar',
};
export interface Seg { u: any; items: string[] }
interface Rent { id: number; renter_id: number; title: string; kind: string; starts_at: number; ends_at: number | null }

const clean = (t: string) => String(t).replace(/[\s\[\]]+/g, ' ').trim().slice(0, 60);
const active = (svc: Service) => svc.all<Rent>("SELECT r.id, r.renter_id, l.title, l.kind, r.starts_at, r.ends_at FROM rentals r JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=r.renter_id WHERE r.status='active' AND u.banned=0 AND ((l.kind='gift' AND l.meta LIKE '%\"marketapp\"%') OR l.kind='username') ORDER BY r.id").filter(r => !config.adminIds.includes(r.renter_id));
/** Gift yoki username kimda: ijara raqami → tekshirilgan vaqt va joyida ekani. Faqat Telegram javobi yoziladi, taxmin emas */
const seen = new Map<number, { t: number; on: boolean }>();
/** true = profilida, false = qo'yilmagan, null = tekshirilmagan (raqamni bilib bo'lmaydi) */
export function placed(svc: Service, r: { id: number; kind: string }): boolean | null {
  if (r.kind === 'gift') return svc.setting(`ma_disp_${r.id}`, 0) === 1 || svc.setting(`gift_on_${r.id}`, 0) === 1 ? true : seen.get(r.id)?.on ?? null;
  if (r.kind !== 'username') return null;
  return svc.setting(`un_on_${r.id}`, 0) === 1 ? true : seen.get(r.id)?.on ?? null;
}
/** «Desk Calendar #84713» → DeskCalendar-84713 */
export const giftSlug = (title: string) => { const m = title.match(/^(.+?)\s*#\s*(\d+)\s*$/), n = m?.[1].replace(/[^A-Za-z0-9]/g, ''); return n ? `${n}-${m![2]}` : null; };
export type GiftWhere = (slugs: string[]) => Promise<Record<string, number>>;
/** Gift kimning profilida ko'rinib turibdi: Telegram'ning o'zidan so'raladi (3 daqiqada bir marta) */
export async function refreshGifts(svc: Service, where: GiftWhere, self = 0, now = Math.floor(Date.now() / 1000)) {
  const l = active(svc).filter(r => r.kind === 'gift' && placed(svc, r) !== true && now - (seen.get(r.id)?.t ?? 0) > 180).map(r => ({ r, s: giftSlug(r.title) })).filter((x): x is { r: Rent; s: string } => !!x.s).slice(0, 40);
  if (!l.length) return;
  const got = await where(l.map(x => x.s));
  for (const { r, s } of l) {
    if (!Object.hasOwn(got, s)) { seen.delete(r.id); continue; } // javob yo'q: «qo'ymagan» deyilmaydi
    const h = Number(got[s]), on = h !== 0 && h !== self && !config.adminIds.includes(h); // boshqa akkauntiga yoki kanaliga qo'ygan bo'lsa ham joyida
    seen.set(r.id, { t: now, on });
    if (on) svc.run('INSERT INTO settings(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=1', `gift_on_${r.id}`);
  }
}
/** Username'lar Telegram'da kimda turganini so'raydi: ko'pi bilan 10 ta, har biri 30 daqiqada bir marta (Telegram cheklamasin) */
export async function refreshPlaces(svc: Service, holder: (name: string) => Promise<number>, self = 0, now = Math.floor(Date.now() / 1000)) {
  const l = active(svc).filter(r => r.kind === 'username' && placed(svc, r) !== true && now - (seen.get(r.id)?.t ?? 0) > 1800 && /^@?\w{4,32}$/.test(r.title.trim())).slice(0, 10);
  for (const r of l) {
    let h: number; try { h = await holder(r.title.trim().replace(/^@/, '')); } catch { return; }
    const on = h > 0 && h !== self && !config.adminIds.includes(h); // kanaliga yoki boshqa akkauntiga qo'ygan bo'lsa ham joyida
    seen.set(r.id, { t: now, on });
    if (on) svc.run('INSERT INTO settings(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=1', `un_on_${r.id}`);
  }
}
/** Bitta ijaradagi username hozir shu mijozdami (ulash oynasi so'raydi). null = hozir bilib bo'lmadi. Telegram cheklamasin: bittasi 15 soniyada bir, hammasi soatiga 60 marta */
const asked: number[] = [], last = new Map<number, { t: number; v: boolean | 'other' }>();
export async function checkUser(svc: Service, r: { id: number; title: string; renter_id: number }, holder: (name: string) => Promise<number>, now = Math.floor(Date.now() / 1000)): Promise<boolean | 'other' | null> {
  const s = last.get(r.id); if (s && now - s.t < 15) return s.v;
  while (asked.length && now - asked[0] > 3600) asked.shift();
  if (asked.length >= 60 || !/^@?\w{4,32}$/.test(r.title.trim())) return null;
  asked.push(now);
  let h: number; try { h = await holder(r.title.trim().replace(/^@/, '')); } catch { return null; }
  const v = h === r.renter_id ? true : h > 0 ? 'other' : false; last.set(r.id, { t: now, v }); seen.set(r.id, { t: now, on: v === true });
  if (v === true) svc.run('INSERT INTO settings(key,value) VALUES(?,1) ON CONFLICT(key) DO UPDATE SET value=1', `un_on_${r.id}`);
  else svc.run('DELETE FROM settings WHERE key=?', `un_on_${r.id}`);
  return v;
}
export function segment(svc: Service, name: string, now = Math.floor(Date.now() / 1000)): Seg[] {
  const group = (rs: Rent[]) => { const m = new Map<number, Seg>(); for (const r of rs) { const s = m.get(r.renter_id) ?? { u: svc.user(r.renter_id), items: [] }; s.items.push(clean(r.title)); m.set(r.renter_id, s); } return [...m.values()]; };
  if (name === 'qoymagan') return group(active(svc).filter(r => placed(svc, r) === false));
  if (name === 'tugayapti' || name === 'ijarachi') return group(svc.all<Rent>("SELECT r.id, r.renter_id, l.title, l.kind, r.starts_at, r.ends_at FROM rentals r JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=r.renter_id WHERE r.status='active' AND u.banned=0 AND (?=0 OR (r.ends_at>? AND r.ends_at<?)) ORDER BY r.ends_at", name === 'tugayapti' ? 1 : 0, now, now + 86400).filter(r => !config.adminIds.includes(r.renter_id)));
  const Q: Record<string, [string, ...number[]]> = {
    pro: ['u.sub_until>?', now], prosiz: ['COALESCE(u.sub_until,0)<=?', now], qarzdor: ['u.balance<0'], balansli: ['u.balance>0'], nofaol: ['COALESCE(u.last_seen,0)<? AND u.created_at<?', now - 7 * 86400, now - 7 * 86400],
    xaridsiz: ["NOT EXISTS(SELECT 1 FROM rentals r WHERE r.renter_id=u.id AND r.status!='cancelled') AND NOT EXISTS(SELECT 1 FROM orders o WHERE o.user_id=u.id AND o.status!='refunded')"],
    javobsiz: ['EXISTS(SELECT 1 FROM messages m WHERE m.user_id=u.id AND m.from_admin=0 AND m.read=0)'],
  };
  const q = Object.hasOwn(Q, name) ? Q[name] : null; if (!q) return [];
  return svc.all<any>(`SELECT u.* FROM users u WHERE u.banned=0 AND ${q[0]} ORDER BY u.id`, ...q.slice(1) as number[]).filter(u => !config.adminIds.includes(u.id)).map(u => ({ u, items: [] }));
}
export const segName = (s: Seg) => `${clean(s.u?.first_name || 'Mijoz')}${s.u?.username ? ' @' + s.u.username : ''} (ID ${s.u?.id})${s.items.length ? ': ' + s.items.join(', ') : ''}`;
/** Ega uchun doim ko'rinib turadigan qator */
export function placeFacts(svc: Service): string {
  const off = segment(svc, 'qoymagan'), unk = active(svc).filter(r => placed(svc, r) === null).length;
  return `PROFILIGA QO'YMAGANLAR (hozir, gift va username): ${off.length ? `${off.length} kishi\n${off.slice(0, 25).map(s => '- ' + segName(s)).join('\n')}` : unk ? 'aniqlangani yo\'q' : "yo'q, hamma qo'ygan"}${unk ? `\n(${unk} tasi hali tekshirilmagan, ularni qo'ymagan DEMA)` : ''}`;
}
/** «Qo'yolmaganlarga yoz» deyilsa va matn aytilmasa */
export function helpText(s: Seg): string {
  const x = s.items.map(i => `«${i}»`).join(', '), l = s.u?.lang;
  if (l === 'ru') return `Здравствуйте! Вы взяли в аренду ${x}, но ещё не поставили в профиль. Нужна помощь? Откройте приложение → «Аренды» и следуйте подсказкам. Если не получается, напишите сюда, при необходимости позову админа.`;
  if (l === 'en') return `Hello! You rented ${x} but have not added it to your profile yet. Need help? Open the app → Rentals and follow the steps. If it does not work, write here and I will call the admin if needed.`;
  return `Salom! ${x} ni ijaraga olgansiz, lekin hali profilingizga qo'ymabsiz. Yordam kerakmi? Ilovani oching → Ijaralar, u yerda qadamlari yozilgan. Qiynalsangiz shu yerga yozing, kerak bo'lsa adminni ham chaqiraman.`;
}
/** Ega «profiliga qo'ymaganlarga yoz» deyaptimi (AI boshqa odamga ilashib ketmasin) */
export const wantsNudge = (t: string) => { const s = t.toLowerCase().replace(/[‘’ʻʼ`']/g, ''); return /qoy(a?\s?ol)?m(a(gan|di|yap|yot|vot)|epti)/.test(s) && /\b(yoz|yubor|jonat|ayt)/.test(s) && !/\b(yozma|yuborma|jonatma|aytma|yozdi|yozgan|aytgan|yubordi)|@|\d{5,}|gur?uh|gruh|reklam/.test(s); };
