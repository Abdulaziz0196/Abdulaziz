import type { Service } from './service.ts';

/** Hazil so'zlari: AI faqat suhbatdosh o'zi so'kinib hazillashsa ishlatadi. Ega o'zgartira oladi (admin panel → Chat yoki support chatda «shu so'zni qo'sh») */
export const SLANG = "dnx, naxuy, poxuy, pashol naxuy, blya, blyat, suka, ble, zaybal, zaybaldi, dolbayob, debil, durak, chort, pizdes, girt, yoqol, yoqole, tur yoqol, yopil, ovozingni o'chir, mazgi, mazgi yo'q, mazgi qotgan, kalla ishlamaydi, kallavaram, qovoq kalla, xumkalla, tentak, ahmoq, jinni, telba, galvars, ovsar, go'rso'xta, lapashang, landavur, anqov, merov, eshak, mol, buzoq, to'nka, to'ng'iz, it, maymun, yaramas, surbet, betsiz, bezbet, valaqi, laqma, ezma, dangasa, qo'tir, qurib ket, o'l e, vey, e bor-e, bor e, gapni ko'paytirma, boshimni og'ritma, miyamni yema, zeriktirding, ko'zing ko'rmi, uxlayapsanmi, tushunmaysanmi vapshe, nma deb valdirayapsan";
/** Ota-ona, jinsiy yoki millatga oid haqorat: shikoyat tushsa support akkaunt bloklanadi */
const HARD = /(^|[^a-z])(y[ie]?ban|yeban|[eo]nang|onang|otang|opang|singling|pid[ao]?r|qo'?to[qg']|qo'?toq|jalab|fohisha|qanjiq|haromi|sik(?!l)|am(?:i|ing)?(?![a-z])|besoqol|chuchmek|churka|g'alcha|o'?ldira|so'?yib)/i;
const norm = (w: string) => w.replace(/[‘’ʻʼ`]/g, "'").replace(/[\[\]«»"\n]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
export const words = (t: string) => [...new Set(t.split(/[,;\n]+/).map(norm).filter(w => w.length > 1))];
export const slang = (svc: Service) => words(svc.textSetting('fun_words') || SLANG);
export function setSlang(svc: Service, l: string[]): { n: number; bad: string[] } {
  const all = [...new Set(l.map(norm).filter(w => w.length > 1))], bad = all.filter(w => HARD.test(w.toLowerCase())), ok = all.filter(w => !bad.includes(w)).slice(0, 300);
  svc.run("INSERT INTO settings(key,value) VALUES('fun_words',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value", ok.join(', ')); return { n: ok.length, bad };
}

export const SELF = "Men IjaragaOL'ning sun'iy intellekt yordamchisiman";
const BRAND = /\b(chat ?gpt|gpt|open ?ai|astra|gemini|gemma|claude|anthropic|deepseek|qwen|llama|grok|codex|xpiki|voicelab|aisha)\b/i;
const ME = /(^|[^\p{L}])(men|man|meni|mening|menga|sizga yordam|model\p{L}*|asosida|yaratgan|yaratilgan|ishlab chiqqan|ishlab chiqilgan|я|меня|модель|создан\p{L}*|i|i'm|i’m|my|trained|based|developed)(?=[^\p{L}]|$)/iu;
/** Mijozga boshqa kompaniya modeli nomi bilan tanishtirib qo'ygan gap almashtiriladi («Astra Premium bor» kabi oddiy gapga tegilmaydi) */
export function noBrand(t: string): string {
  if (!BRAND.test(t)) return t;
  let put = false;
  const out = t.split(/(?<=[.!?\n])\s*/).flatMap(x => (BRAND.test(x) && ME.test(x) ? put ? [] : (put = true, [/[а-яё]/i.test(x) ? 'Я ИИ-помощник IjaragaOL.' : SELF + '.']) : [x]));
  return out.join(' ').trim();
}
