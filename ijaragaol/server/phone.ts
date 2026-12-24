import { noBrand, slang } from './slang.ts';
import type { Service } from './service.ts';
import { intro, knowledge, RULES, BANTER, wantsAdmin, type Support } from './ai.ts';

/**
 * Mijoz bilan telefon suhbati. Bu yerda buyruq bajarish YO'Q: AI faqat gapiradi, adminni chaqiradi va ovozini almashtiradi.
 * Egasining buyruqlari (actions.ts) bu yo'lga umuman ulanmagan, mijoz nima desa ham narsa o'zgarmaydi.
 */
/** AI ovozini almashtira olishini bilsin */
export const SWAP = `
- OVOZING ALMASHADI. Suhbatdosh ovozingni almashtirishni yoki birovning ovozida gapirishni so'rasa, javob o'rniga FAQAT bitta belgi yoz: [[OVOZ Mirzaev]] (ro'yxatdagi ism; eshitishda buzilgan bo'lsa eng yaqinini tanla), [[OVOZ ayol]], [[OVOZ erkak]], [[OVOZ boshqa]] yoki oldingisiga qaytish uchun [[OVOZ asl]]. "Boshqa ovozim yo'q" yoki belgisiz "almashtirdim" dema.`;
/** Ovozda yozma matndek emas, og'zaki gapdek chiqishi uchun */
export const LIVELY = `
- Jonli odamdek, og'zaki gapir: kitobiy emas, kundalik so'zlashuv tilida ("ha, bo'ldi", "mayli", "qarang", "hozir aytaman"). Gaplar qisqa va har xil uzunlikda bo'lsin.
- Avval suhbatdoshning gapiga qisqa munosabat bildir ("Ha, tushundim.", "Voy, shunaqami?", "Zo'r-ku!"), keyin javob ber. Har safar boshqacha boshla, bir xil iborani takrorlama.
- Pauza va ohang tinish belgisidan chiqadi: vergul, uch nuqta, savol va undov belgilarini o'rnida qo'y. Kayfiyatiga moslash: xafa bo'lsa yumshoq, quvnoq bo'lsa quvnoq gapir.
- Rasmiy va shablon iboralar aytma ("sizga qanday yordam bera olaman", "murojaatingiz uchun rahmat"). "[kuladi]" kabi izoh yozma, u ovoz chiqarib o'qiladi.
- Jonli gapirsang ham, odammisan yoki botmisan deb so'rasa, sun'iy yordamchi ekaningni ochiq ayt.` + SWAP;
const PHONE = `
BU TELEFON SUHBATI:
- 1-2 ta qisqa gap bilan gapir, birinchi gap juda qisqa bo'lsin. Emoji, ro'yxat, havola aytma. Raqamlarni SO'Z bilan yoz.
- O'zbek tilida, lotin harflarida gapir. Muammosini so'rab, tushunib, bittadan qadam aytib yordam ber. Yaxshi eshitilmagan bo'lsa, qayta so'ra.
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

const plain = (t: string) => t.toLowerCase().replace(/[‘’ʻʼ`']/g, '').replace(/[^\p{L}\d]+/gu, ' ').trim();
const short = (name: string) => name.split(/\s+[—–-]\s+/)[0].trim();
/** Ayrim ovozlarda jinsi yozilmagan */
const genderOf = (v: { name: string; gender: string }) => v.gender || (/^(gul|lola)/i.test(v.name) ? 'female' : 'male');
function far(a: string, b: string): number { let p = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { const c = [i]; for (let j = 1; j <= b.length; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[b.length]; }
/** «Mirzaevga almashtir»: ovoz nomi, eshitishdagi bitta harf xatosi va qo'shimchalar bilan ham */
export function byName<T extends { name: string }>(heard: string, voices: T[]): T | undefined {
  const f = (x: string) => plain(x).replace(/x/g, 'h').replace(/y/g, ''), words = f(heard).split(' ');
  let best: { v: T; d: number; n: number } | undefined;
  for (const v of voices) for (const nm of f(short(v.name)).split(' ')) if (nm.length > 3) for (const w of words) for (const end of ['', 'niki', 'ning', 'cha', 'chi', 'dan', 'da', 'ga', 'ka', 'ni', 'n']) {
    if (!w.endsWith(end)) continue;
    const d = far(end ? w.slice(0, -end.length) : w, nm); if (d > (nm.length > 6 ? 2 : nm.length > 4 ? 1 : 0)) continue; // «Mirziyoyevga» = Mirzaev, «Sofiya» = Safiya
    if (!best || d < best.d || (d === best.d && nm.length > best.n)) best = { v, d, n: nm.length };
  }
  return best?.v;
}

export function makePhone(svc: Service, s: Support, clock = () => Math.floor(Date.now() / 1000)) {
  const live = new Map<number, { voice: string; changed?: number }>(), topics = new Map<number, string>(), told = new Map<number, number>();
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
    const name = String(svc.user(uid)?.first_name ?? '').replace(/[^\p{L}\s]/gu, '').trim().slice(0, 30), topic = topics.get(uid), all = !!topic && /Bunday qo'ng'iroq kerak bo'lmasa/.test(topic); topics.delete(uid); // ommaviy qo'ng'iroqda notanish odamga avval bot tanishtiriladi
    const text = `Assalomu alaykum${name ? ', ' + name : ''}! Men Ijaraga Ol botining sun'iy yordamchisiman. ${topic ? `${all ? intro(svc) + '. ' : ''}Admin sizga shuni aytishimni so'radi: ${topic}` : 'Eshitaman, qanday yordam kerak?'}`;
    s.add(uid, '📞 ' + text, { admin: true });
    return text;
  }
  const voiceOf = (uid: number) => live.get(uid)?.voice || undefined;
  let cache: { at: number; l: Awaited<ReturnType<Support['vl']['voices']>> } | undefined;
  const allVoices = async () => { if (!cache?.l.length || Date.now() - cache.at > 600_000) cache = { at: Date.now(), l: await s.vl.voices('uz').catch(() => []) }; return cache.l; };
  /** Ovoz haqidagi gap bo'lsa almashtirib, aytiladigan javobni qaytaradi; boshqa gap bo'lsa null */
  /** main: ega chatda buyurdi, asosiy ovoz hamma uchun almashadi (telefonda esa faqat shu qo'ng'iroqda) */
  async function voice(uid: number, heard: string, own = false, main = false): Promise<string | null> {
    const t = plain(heard), n = t.split(/\s+/).length, l = live.get(uid), soon = !!l?.changed && Date.now() - l.changed < 120_000;
    const other = /(narx|pul|som\b|balans|user|nom|matn|reklam|ijara|gurux|guruh|post|tel|zvon|qongir|yoz|xabar|sovg|gift|stars|blok|yubor|tashla)/.test(t), swap = /(almash|zgart|zgar\b)/.test(t) && n <= 6 && !other;
    const about = /ovoz(?!li)/.test(t) && !(main && other);
    if (n > 14 || !(about || swap || (soon && !other && n <= 4))) return null;
    if (about && /(qanaqa|qanday|qaysi|nechta)/.test(t) && /\b(bor|borku|bormi)\b/.test(t)) { const v = (await allVoices()).filter(v => !v.mine).map(v => short(v.name)); return v.length ? `${v.slice(0, 8).join(', ')} va boshqalar bor. Qaysi birini qo'yay?` : null; }
    const verb = /(zgar|almash|yoqma|boshqa|qayt|gapir|bolsin|bol\b|qil|qoy|\bot\b|\botgin|\boting|otkaz)/.test(t);
    if (about || swap || n <= 2 || verb) {
      const v = byName(t, (await allVoices()).filter(v => own || !v.mine)); if (v) return change(uid, v.id, main);
      if (own && /(\b(mening|meni|men|ozimni\S*|oz) ovoz|ovozim(ni|ga|da|cha)?\b|\bozimga\b)/.test(t)) { const m = (await allVoices()).find(v => v.mine); if (m) return change(uid, m.id, main); }
    }
    const guess = swap || soon ? wantsVoice('ovoz ' + heard) : null;
    const w = (about ? wantsVoice(heard) : null) ?? (swap || guess === 'ayol' || guess === 'erkak' ? guess : null) ?? (soon && /^(yana |endi )?(bitta )?(keyingi|boshqa)(si\S*|ga)?$/.test(t) ? 'boshqa' : null);
    return w ? change(uid, w, main) : null;
  }
  /** AI'ga beriladigan ovozlar ro'yxati */
  const names = async () => '\nOVOZLAR: ' + (await allVoices()).filter(v => !v.mine).map(v => short(v.name)).join(', ');
  /** AI [[OVOZ ...]] yozsa: almashtirib, aytiladigan javobni qaytaradi */
  async function mark(uid: number, raw: string, own = false, main = false): Promise<string | null> {
    const m = raw.match(/\[\[\s*OVOZ\s+([^\]]{1,40}?)\s*\]\]/i); if (!m) return null;
    const w = m[1].toLowerCase(); if (/^(ayol|erkak|asl|boshqa)$/.test(w)) return change(uid, w, main);
    const v = byName(m[1], (await allVoices()).filter(v => own || !v.mine)); return v ? change(uid, v.id, main) : `Bunaqa ovoz topilmadi. Masalan, ${(await allVoices()).filter(v => !v.mine).slice(0, 5).map(v => short(v.name)).join(', ')} bor. Qaysi birini qo'yay?`;
  }
  async function change(uid: number, want: string, base = false): Promise<string> {
    const l = live.get(uid) ?? { voice: '' }; live.set(uid, l); l.changed = Date.now();
    const put = (v: { id: string; name: string }) => {
      if (!base) { l.voice = v.id; return `Mayli, endi ${short(v.name)} ovozida gapiryapman. Qalay, yoqdimi?`; }
      const old = svc.textSetting('ai_voice_id'); if (old !== v.id) { set('ai_voice_prev', old); set('ai_voice_id', v.id); }
      return `Bo'ldi, endi asosiy ovozim ${short(v.name)}. Ovozli xabarda ham, telefonda ham, hammaga shu ovozda gapiraman.`;
    };
    if (want === 'asl' && base) { const id = svc.textSetting('ai_voice_prev'), v = (await allVoices()).find(v => v.id === id); return v ? put(v) : "Oldingi ovoz saqlanmagan ekan. Qaysi ovozni qo'yay?"; }
    if (want === 'asl') { l.voice = ''; return "Mayli, avvalgi ovozimga qaytdim. Davom etamiz, eshitaman."; }
    const every = await allVoices(), main = svc.textSetting('ai_voice_id'), cur = l.voice || main, g = want === 'ayol' ? 'female' : want === 'erkak' ? 'male' : '';
    const named = every.find(v => v.id === want);
    if (named) return put(named);
    // Egasining boshqa shaxsiy ovozlari taklif qilinmaydi, faqat umumiy ovozlar
    const all = every.filter(v => !v.mine && (!g || genderOf(v) === g)), i = all.findIndex(v => v.id === cur), next = all[(i + 1) % (all.length || 1)];
    if (!next || next.id === cur) return "Kechirasiz, hozir boshqa ovoz topolmadim. Shu ovozda davom etamiz, eshitaman.";
    return put(next);
  }
  async function say(uid: number, heard: string): Promise<{ text: string; end: boolean }> {
    if (!live.has(uid)) live.set(uid, { voice: '' });
    s.add(uid, '📞 ' + heard);
    const fin = (text: string, end = false) => { s.add(uid, '📞 ' + text, { admin: true }); return { text, end }; };
    const seen = () => svc.run('UPDATE messages SET read=1 WHERE user_id=? AND from_admin=0 AND read=0', uid);
    const swapped = await voice(uid, heard); if (swapped) { seen(); return fin(swapped); }
    let text = '', call = wantsAdmin(heard), end = false;
    if (!call) {
      const raw = await s.llm([{ role: 'system', content: RULES + '\n' + BANTER + `\nSO'KISH SO'ZLARI: ${slang(svc).join(', ')}\n` + PHONE + await names() + '\n\n' + knowledge(svc, uid, false, s.history(uid).slice(-3).map((m: any) => m.content).join(' ')) }, ...s.history(uid)], true);
      const v = await mark(uid, raw); if (v) { seen(); return fin(v); }
      call = /\[\[?\s*ADMIN\s*\]?\]/i.test(raw); end = /\[\[\s*TAMOM\s*\]\]/i.test(raw);
      text = noBrand(raw.replace(/\[\[?[^\]]*\]\]?/g, '').replace(/\*\*|__|📞/g, '').trim());
    }
    if (call) { const r = s.callAdmin(uid); text = `${text} ${r === 'limit' ? "Xabaringizni adminga saqlab qo'ydim, ko'rib javob beradi." : "Adminni chaqirdim, tez orada shu chatga javob yozadi."}`.trim(); } else seen();
    return fin(text || (end ? 'Xayr, omad!' : 'Yaxshi eshitilmadi, qaytarib yuboring.'), end);
  }
  return { deny, notice, start, say, voiceOf, voice, names, mark, topic: (uid: number, t: string) => { topics.set(uid, t); }, drop: (uid: number) => { topics.delete(uid); }, end: (uid: number) => { live.delete(uid); } };
}
export type Phone = ReturnType<typeof makePhone>;
