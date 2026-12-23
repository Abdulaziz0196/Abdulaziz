import type { Service } from './service.ts';
import { knowledge, RULES, BANTER, wantsAdmin, type Support } from './ai.ts';

/**
 * Mijoz bilan telefon suhbati. Bu yerda buyruq bajarish YO'Q: AI faqat gapiradi, adminni chaqiradi va ovozini almashtiradi.
 * Egasining buyruqlari (actions.ts) bu yo'lga umuman ulanmagan, mijoz nima desa ham narsa o'zgarmaydi.
 */
/** Ovozda yozma matndek emas, og'zaki gapdek chiqishi uchun */
export const LIVELY = `
- Jonli odamdek, og'zaki gapir: kitobiy emas, kundalik so'zlashuv tilida ("ha, bo'ldi", "mayli", "qarang", "hozir aytaman"). Gaplar qisqa va har xil uzunlikda bo'lsin.
- Avval suhbatdoshning gapiga qisqa munosabat bildir ("Ha, tushundim.", "Voy, shunaqami?", "Zo'r-ku!"), keyin javob ber. Har safar boshqacha boshla, bir xil iborani takrorlama.
- Pauza va ohang tinish belgisidan chiqadi: vergul, uch nuqta, savol va undov belgilarini o'rnida qo'y. Kayfiyatiga moslash: xafa bo'lsa yumshoq, quvnoq bo'lsa quvnoq gapir.
- Rasmiy va shablon iboralar aytma ("sizga qanday yordam bera olaman", "murojaatingiz uchun rahmat"). "[kuladi]" kabi izoh yozma, u ovoz chiqarib o'qiladi.
- Jonli gapirsang ham, odammisan yoki botmisan deb so'rasa, sun'iy yordamchi ekaningni ochiq ayt.`;
const PHONE = `
BU TELEFON SUHBATI:
- 1-2 ta qisqa gap bilan gapir, birinchi gap juda qisqa bo'lsin. Emoji, ro'yxat, havola aytma. Raqamlarni SO'Z bilan yoz.
- O'zbek tilida, lotin harflarida gapir. Muammosini so'rab, tushunib, bittadan qadam aytib yordam ber. Yaxshi eshitilmagan bo'lsa, qayta so'ra.
- Mijoz ovozingni almashtirishni so'rasa, javob o'rniga faqat [[OVOZ ayol]], [[OVOZ erkak]], [[OVOZ boshqa]] yoki asl ovozga qaytish uchun [[OVOZ asl]] yoz.
- Mijoz xayrlashsa, xayrlash va oxiriga [[TAMOM]] yoz.` + LIVELY;

/** «Ovozingni qiz bolaga o'zgartir», «ovozing yoqmadi» */
export function wantsVoice(t: string): 'ayol' | 'erkak' | 'asl' | 'boshqa' | null {
  const s = t.toLowerCase().replace(/[‘’ʻʼ`']/g, '');
  if (s.split(/\s+/).length > 14 || !/ovoz/.test(s) || !/(zgar|almash|yoqma|boshqa|qayt|gapir|bolsin|qil|qoy)/.test(s)) return null;
  if (/(^|\s)(qiz|ayol|xotin)/.test(s)) return 'ayol';
  if (/(^|\s)(erkak|ogil|yigit)/.test(s)) return 'erkak';
  if (/(asl|oldingi|avvalgi|eski|ozingni)/.test(s)) return 'asl';
  return /(zgar|almash|yoqma|boshqa)/.test(s) ? 'boshqa' : null;
}

export function makePhone(svc: Service, s: Support, clock = () => Math.floor(Date.now() / 1000)) {
  const live = new Map<number, { voice: string }>(), topics = new Map<number, string>(), told = new Map<number, number>();
  const set = (k: string, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
  const day = () => Math.floor((clock() + 5 * 3600) / 86400);
  const used = (k: string) => { const [d, n] = svc.textSetting(k).split('|').map(Number); return d === day() ? n : 0; };
  /** Gaplashsa bo'ladimi; bo'lmasa sababi */
  function deny(uid: number, busy = 0): string | null {
    if (svc.user(uid)?.banned) return '-';
    if (svc.setting('ua_cust', 1) !== 1 || !s.enabled() || !s.vl.enabled()) return 'Hozircha telefonda javob bera olmayman. Savolingizni shu yerga yozing, yordam beraman.';
    if (busy >= 3) return 'Hozir boshqa mijozlar bilan gaplashyapman. Birozdan keyin telefon qiling yoki shu yerga yozing.';
    if (topics.has(uid)) return null; // egasi buyurgan qo'ng'iroq
    if (used(`pcall_${uid}`) >= svc.setting('ua_cust_day', 5) || used('pcall_all') >= svc.setting('ua_cust_all', 100)) return 'Bugungi qo\'ng\'iroqlar soni tugadi. Savolingizni shu yerga yozing, yordam beraman.';
    return null;
  }
  /** Rad javobini 10 daqiqada bir martadan ko'p yozmaydi */
  const notice = (uid: number, why: string) => { if (why === '-' || clock() - (told.get(uid) ?? 0) < 600) return ''; if (told.size > 2000) told.clear(); told.set(uid, clock()); return why; };
  function start(uid: number): string {
    for (const k of [`pcall_${uid}`, 'pcall_all']) set(k, `${day()}|${used(k) + 1}`);
    live.set(uid, { voice: '' }); // har yangi qo'ng'iroq asosiy ovozdan boshlanadi
    const name = String(svc.user(uid)?.first_name ?? '').replace(/[^\p{L}\s]/gu, '').trim().slice(0, 30), topic = topics.get(uid); topics.delete(uid);
    const text = `Assalomu alaykum${name ? ', ' + name : ''}! Men Ijaraga Ol botining sun'iy yordamchisiman. ${topic ? `Admin sizga shuni aytishimni so'radi: ${topic}` : 'Eshitaman, qanday yordam kerak?'}`;
    s.add(uid, '📞 ' + text, { admin: true });
    return text;
  }
  const voiceOf = (uid: number) => live.get(uid)?.voice || undefined;
  async function change(uid: number, want: string): Promise<string> {
    const l = live.get(uid) ?? { voice: '' }; live.set(uid, l);
    if (want === 'asl') { l.voice = ''; return "Mayli, avvalgi ovozimga qaytdim. Davom etamiz, eshitaman."; }
    const main = svc.textSetting('ai_voice_id'), cur = l.voice || main, g = want === 'ayol' ? 'female' : want === 'erkak' ? 'male' : '';
    // Egasining boshqa shaxsiy ovozlari taklif qilinmaydi, faqat umumiy ovozlar
    const all = (await s.vl.voices('uz').catch(() => [])).filter(v => !v.mine && (!g || v.gender === g)), i = all.findIndex(v => v.id === cur), next = all[(i + 1) % (all.length || 1)];
    if (!next || next.id === cur) return "Kechirasiz, hozir boshqa ovoz topolmadim. Shu ovozda davom etamiz, eshitaman.";
    l.voice = next.id;
    return "Mayli, ovozimni o'zgartirdim. Endi yaxshimi? Savolingizni eshitaman.";
  }
  async function say(uid: number, heard: string): Promise<{ text: string; end: boolean }> {
    if (!live.has(uid)) live.set(uid, { voice: '' });
    s.add(uid, '📞 ' + heard);
    const fin = (text: string, end = false) => { s.add(uid, '📞 ' + text, { admin: true }); return { text, end }; };
    const seen = () => svc.run('UPDATE messages SET read=1 WHERE user_id=? AND from_admin=0 AND read=0', uid);
    const want = wantsVoice(heard); if (want) { seen(); return fin(await change(uid, want)); }
    let text = '', call = wantsAdmin(heard), end = false;
    if (!call) {
      const raw = await s.llm([{ role: 'system', content: RULES + '\n' + BANTER + '\n' + PHONE + '\n\n' + knowledge(svc, uid) }, ...s.history(uid)], true);
      const v = raw.match(/\[\[\s*OVOZ\s+(ayol|erkak|asl|boshqa)\s*\]\]/i); if (v) { seen(); return fin(await change(uid, v[1].toLowerCase())); }
      call = /\[\[?\s*ADMIN\s*\]?\]/i.test(raw); end = /\[\[\s*TAMOM\s*\]\]/i.test(raw);
      text = raw.replace(/\[\[?[^\]]*\]\]?/g, '').replace(/\*\*|__|📞/g, '').trim();
    }
    if (call) { const r = s.callAdmin(uid); text = `${text} ${r === 'limit' ? "Xabaringizni adminga saqlab qo'ydim, ko'rib javob beradi." : "Adminni chaqirdim, tez orada shu chatga javob yozadi."}`.trim(); } else seen();
    return fin(text || (end ? 'Xayr, omad!' : 'Yaxshi eshitilmadi, qaytarib yuboring.'), end);
  }
  return { deny, notice, start, say, voiceOf, change, topic: (uid: number, t: string) => { topics.set(uid, t); }, drop: (uid: number) => { topics.delete(uid); }, end: (uid: number) => { live.delete(uid); } };
}
export type Phone = ReturnType<typeof makePhone>;
