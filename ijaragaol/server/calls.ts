import { config } from './config.ts';
import { missedText } from './prices.ts';
import { segment } from './segment.ts';
import type { Service } from './service.ts';

/**
 * Mijozlarga navbat bilan qo'ng'iroq: bittasi tugagach keyingisi. Navbat bazada, server qayta yonsa ham davom etadi.
 * Cheklovlar akkaunt spamga tushmasligi va odamlar bezovta bo'lmasligi uchun: 9:00-21:00, kuniga 20 ta, oraliq 1 daqiqa.
 */
export const CALL_DAY = 20, CALL_GAP = 60;
const STUCK = 13 * 60, AGAIN = 3 * 86400;
const plain = (t: string) => t.toLowerCase().replace(/[‘’ʻʼ`']/g, '');
/** Mijoz «boshqa tel qilmang» desa, ommaviy qo'ng'iroq unga boshqa bormaydi */
export const noCall = (t: string) => /(tel\w*|zvon\w*|qo?ng?iroq\w*|bezovta)\s+(qilma|qma|qilmen|qmen|qilish\w* kerak ?mas|kerak ?mas)|не звони/.test(plain(t)) && !/(nega|nima ?uchun|nmaga)/.test(plain(t));
/** Ega «hamma mijozga birma-bir telefon qil» deyaptimi */
export const wantsCallAll = (t: string) => { const s = plain(t); return /\b(tel|telefon\w*|qongiroq\w*|qo?ngroq\w*|zvon\w*)\b/.test(s) && /(barcha|barxa|hamma|har bi?ri?\b|mijozlarga|odamlarga)/.test(s) && !/(qilma|qma|toxta|tohta|bekor|orniga)/.test(s); };
/** Ega to'xtab turgan navbatni hozir davom ettirishni aytyaptimi: «navbatdagini boshla», «shu 25 tani bugun qil» */
export const wantsGoOn = (t: string) => { const s = plain(t); return /(navbat|qo?ng?iroq|\b(tel|telefon|zvon)\b|\d+ ?ta)/.test(s) && /(davom|boshla|o?taver|\bhozi?r?\b|bugun|qilaver|qivor|keyingi|qilinma)/.test(s) && !/(to[xh]?ta|bekor|nega|nechta|qancha|qachon|qanday|reklama|gur?uh|gruh|xabar|yoz)/.test(s); };
/** Bittalab buyurilgan qo'ng'iroq sababi (navbatlisi call_q'da turadi) */
export const noteCall = (svc: Service, uid: number, text: string, now = Math.floor(Date.now() / 1000)) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `called_${uid}`, `${now}|${text}`);
const WROTE = 'telefon qilinmadi, botdan yozildi';
/** Shu mijozga oxirgi 3 kunda nima deb tel qilingan: AI «men tel qilmadim» deb yolg'on aytmasin */
export function calledFor(svc: Service, uid: number, now = Math.floor(Date.now() / 1000)): { text: string; at: number; wrote?: boolean } | null {
  let r: { text: string; at: number; wrote?: boolean } | undefined;
  try { const q = svc.get<any>("SELECT text, at, note FROM call_q WHERE user_id=? AND state!='wait'", uid); if (q) r = { text: q.text, at: q.at, wrote: q.note === WROTE }; } catch { /* navbat hali ochilmagan */ }
  const m = svc.textSetting(`called_${uid}`).match(/^(\d+)\|([\s\S]+)$/); if (m && Number(m[1]) > (r?.at ?? 0)) r = { at: Number(m[1]), text: m[2] };
  return r && now - r.at < 3 * 86400 ? r : null;
}
/** «Nimaga tel qilyapsiz?», «kim bu tel qilgan»; first = qo'ng'iroqdan keyingi birinchi gap: «xov», «nima gap», «?» ham shu haqda */
export function asksCall(t: string, first = false): boolean {
  const s = plain(t).trim(), w = s.split(/\s+/).length;
  if (first && w <= 3 && /^(xo+v|ho+v|xo+y|ho+y|alo+|allo+|nima|nma|kim|nega|nimaga|tinchlikmi|eshitaman|gapiring|labbay|lab+ay|\?)/.test(s)) return true;
  return w <= 12 && /\b(tel|telefon|zvon\w*|qo?ng?iroq\w*)\s+(qil|qip|qivo|qv|bol)/.test(s) && /\b(nega|nimaga|nmaga|nimadi|nma|nima|nechun|kim|kimsiz|kimsan)\b/.test(s) && !/(raqam|nomer|qilma|qma)/.test(s);
}
interface Row { user_id: number; text: string; admin: number; state: string; note: string; at: number }

export interface CallDeps { call: (uid: number, topic: string) => Promise<unknown>; drop: (uid: number) => void; online: () => boolean; later: (admin: number, t: string) => void; known: (uid: number) => boolean }
export function makeCalls(svc: Service, d: CallDeps, clock = () => Math.floor(Date.now() / 1000)) {
  svc.run("CREATE TABLE IF NOT EXISTS call_q(user_id INTEGER PRIMARY KEY, text TEXT NOT NULL, admin INTEGER NOT NULL, state TEXT NOT NULL DEFAULT 'wait', note TEXT NOT NULL DEFAULT '', pos INTEGER NOT NULL DEFAULT 0, from_id INTEGER NOT NULL DEFAULT 0, at INTEGER NOT NULL DEFAULT 0)");
  svc.run("UPDATE call_q SET state='no', note='server yangilanayotganda uzildi' WHERE state='now'"); // eski suhbat endi yo'q, navbat kutib qolmasin
  const put = (k: string, v: number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const day = () => Math.floor((clock() + 5 * 3600) / 86400), hour = () => Math.floor(((clock() + 5 * 3600) % 86400) / 3600);
  const n = (st: string) => svc.get<any>('SELECT COUNT(*) n FROM call_q WHERE state=?', st)!.n as number;
  const refused = (uid: number) => svc.all<any>('SELECT body FROM messages WHERE user_id=? AND from_admin=0 ORDER BY id DESC LIMIT 300', uid).some(m => noCall(String(m.body ?? '')));
  const today = () => (svc.setting('call_d', 0) === day() ? svc.setting('call_n', 0) : 0);
  /** Kunlik chegara; ega «bugun davom et» desa, shu kunga ko'payadi */
  const limit = () => CALL_DAY + (svc.setting('call_xd', 0) === day() ? svc.setting('call_x', 0) : 0);
  /** Kimga tel qilsa bo'ladi: support akkaunt topa oladigan, o'zbekcha gaplashadigan, rad etmagan mijozlar */
  function pick(seg: string) {
    const ids = seg === 'hamma' ? svc.all<any>('SELECT id FROM users WHERE banned=0').map(u => u.id as number) : segment(svc, seg).map(z => z.u.id as number);
    const out: number[] = []; let skip = 0;
    for (const id of ids) {
      if (config.adminIds.includes(id)) continue; const u = svc.user(id)! as any;
      if (u.banned || !(u.username || d.known(id)) || (u.lang && u.lang !== 'uz') || clock() - svc.setting(`callq_${id}`, 0) < AGAIN || refused(id)) { skip++; continue; }
      out.push(id);
    }
    return { ids: out.sort((a, b) => Number(d.known(b)) - Number(d.known(a))), skip }; // avval support bilan yozishganlar
  }
  const left = () => n('wait') + n('now');
  function start(ids: number[], text: string, admin: number) {
    svc.run('DELETE FROM call_q'); put('call_pause', 0);
    ids.forEach((id, i) => svc.run('INSERT OR IGNORE INTO call_q(user_id,text,admin,pos) VALUES(?,?,?,?)', id, text, admin, i));
  }
  const report = () => {
    const talked = svc.all<any>("SELECT q.note, u.first_name nm, u.id FROM call_q q JOIN users u ON u.id=q.user_id WHERE q.state='ok' AND q.note!='' ORDER BY q.at DESC LIMIT 10");
    const why = svc.all<any>("SELECT note, COUNT(*) c FROM call_q WHERE state='no' AND note!='' GROUP BY note ORDER BY c DESC LIMIT 4").map(r => `${String(r.note).slice(0, 70)}: ${r.c} ta`).join('; ');
    return `gaplashildi ${n('ok')}, ko'tarmadi yoki bo'lmadi ${n('no')}${why ? ` (${why})` : ''}${n('wait') ? `, navbatda ${n('wait')}` : ''}${talked.length ? '\nJavoblar:\n' + talked.map(r => `• ${String(r.nm || 'Mijoz').slice(0, 30)} (ID ${r.id}): «${r.note.slice(0, 150)}»`).join('\n') : ''}`;
  };
  /** AI egaga holatini ayta olsin */
  const facts = () => (left() || n('ok') || n('no') ? `NAVBATLI QO'NG'IROQLAR (${left() ? hour() < 9 || hour() >= 21 ? 'kechasi kutyapti, 9:00 da davom etadi' : svc.setting('call_pause', 0) > clock() ? 'Telegram cheklagani uchun kutyapti' : today() >= limit() ? 'bugungisi tugadi, ertaga davom etadi; ega hozir davom et desa: qongiroqlar davom:true' : 'ketyapti' : 'tugagan'}): ${report()}\nTelefon bo'lmaganlarga sababi va xizmatlar narxi BOTDAN o'zi yozib yuborilgan (dastur yuborgan, ro'yxat so'rama). Navbatdagilarga telefon o'rniga botdan yozish: qongiroqlar yoz:true.\n` : '');
  /** Bugungi chegara tugab, navbat ertaga qolganmi */
  const held = () => n('wait') > 0 && today() >= limit();
  /** Ega buyurdi: qolganlari ham bugun. Kechasi va Telegram cheklovida baribir kutadi */
  function goOn(): string {
    const c = n('wait'); if (!c) return "navbatda hech kim qolmagan";
    put('call_xd', day()); put('call_x', Math.max(0, today() + c - CALL_DAY));
    if (svc.setting('call_pause', 0) > clock()) return `Telegram support akkauntni cheklagan, shuning uchun ${c} kishiga hozir tel qilib bo'lmaydi. Cheklov tugagach o'zi davom etadi`;
    if (hour() < 9 || hour() >= 21) return `Toshkentda hozir kech. ${c} kishiga soat 9:00 da boshlayman`;
    return `qolgan ${c} kishiga hozir boshladim, har biridan keyin 1 daqiqa oraliq. Tugagach natijasini yozaman`;
  }
  /** Telefon o'rniga botdan yozish: navbatdagilar; all = telefon bo'lmaganlarga ham qayta */
  function writeRest(all: boolean): number {
    const l = svc.all<any>(`SELECT * FROM call_q WHERE state='wait'${all ? " OR state='no'" : ''}`);
    for (const r of l) { svc.run("UPDATE call_q SET state='no', note=CASE WHEN state='wait' THEN ? ELSE note END, at=? WHERE user_id=?", WROTE, clock(), r.user_id); }
    void post(l); return l.length;
  }
  /** Telegram sekundiga ~30 ta xabarga ruxsat beradi, shuning uchun oraliq bilan */
  async function post(l: { user_id: number; text: string }[]) {
    for (const r of l) { if (!svc.user(r.user_id)?.banned) svc.notify(r.user_id, missedText(svc, r.user_id, r.text, false)); await new Promise(z => setTimeout(z, 60)); }
  }
  /** Telefonsiz: botdan yoziladi, mijoz xohlasa support akkauntga o'zi tel qiladi. Username shart emas */
  const readers = (seg: string) => (seg === 'hamma' ? svc.all<any>('SELECT id FROM users WHERE banned=0').map(u => u.id as number) : segment(svc, seg).map(z => z.u.id as number))
    .filter(id => { const u = svc.user(id) as any; return !config.adminIds.includes(id) && !u.banned && (!u.lang || u.lang === 'uz'); });
  function write(ids: number[], text: string, admin: number): number {
    start(ids, text, admin); svc.run("UPDATE call_q SET state='no', note=?, at=?", WROTE, clock());
    void post(ids.map(user_id => ({ user_id, text }))); return ids.length;
  }
  const counts = () => ({ wait: n('wait'), no: n('no') });
  const topic = () => svc.get<any>("SELECT text FROM call_q WHERE state='wait' LIMIT 1")?.text ?? '';
  const stop = () => { const c = n('wait'); svc.run("DELETE FROM call_q WHERE state='wait'"); return c; };
  function close(r: Row, state: 'ok' | 'no', note: string) {
    svc.run('UPDATE call_q SET state=?, note=?, at=? WHERE user_id=?', state, note.slice(0, 400), clock(), r.user_id); put('call_last', clock());
    if (state === 'no') svc.notify(r.user_id, missedText(svc, r.user_id, r.text)); // telefon bo'lmadi: kim va nima uchun tel qilgani, xizmatlar narxi botdan yoziladi
    if (!left()) d.later(r.admin, `📞 Qo'ng'iroqlar tugadi: ${report()}`);
  }
  /** Suhbat tugadi. Navbatdagi qo'ng'iroq bo'lsa true */
  function ended(uid: number): boolean {
    const r = svc.get<any>("SELECT * FROM call_q WHERE user_id=? AND state='now'", uid); if (!r) return false;
    close(r, 'ok', svc.all<any>("SELECT body FROM messages WHERE user_id=? AND from_admin=0 AND id>? AND body LIKE '📞%' ORDER BY id", uid, r.from_id).map(m => m.body.replace('📞', '').trim()).join(' / ')); return true;
  }
  let busy = false;
  async function tick() {
    if (busy) return; const cur = svc.get<any>("SELECT * FROM call_q WHERE state='now'");
    if (cur) { if (clock() - cur.at > STUCK) { d.drop(cur.user_id); svc.run("UPDATE call_q SET state='no', note='natijasi noma''lum' WHERE user_id=?", cur.user_id); if (!left()) d.later(cur.admin, `📞 Qo'ng'iroqlar tugadi: ${report()}`); } return; }
    if (!d.online() || hour() < 9 || hour() >= 21 || clock() < svc.setting('call_pause', 0) || clock() - svc.setting('call_last', 0) < CALL_GAP || today() >= limit()) return;
    const r = svc.get<any>("SELECT * FROM call_q WHERE state='wait' ORDER BY pos LIMIT 1"); if (!r) return;
    if (svc.user(r.user_id)?.banned || refused(r.user_id)) { svc.run('DELETE FROM call_q WHERE user_id=?', r.user_id); if (!left()) d.later(r.admin, `📞 Qo'ng'iroqlar tugadi: ${report()}`); return; }
    busy = true;
    svc.run("UPDATE call_q SET state='now', at=?, from_id=(SELECT COALESCE(MAX(id),0) FROM messages) WHERE user_id=?", clock(), r.user_id);
    put('call_n', today() + 1); put('call_d', day()); put(`callq_${r.user_id}`, clock());
    try { await d.call(r.user_id, `${r.text.replace(/[.!?\s]+$/, '')}. Savolingiz bo'lsa, bemalol so'rang. Bunday qo'ng'iroq kerak bo'lmasa, «boshqa telefon qilmang» deng.`); }
    catch (e) {
      const m = String((e as Error).message); d.drop(r.user_id);
      if (/flood|spam/i.test(m)) { // davom etsa akkaunt bloklanadi
        // FloodWait = «shuncha soniya kut» (oddiy limit), PeerFlood = spam deb cheklangan
        const sec = /peer ?flood|spam/i.test(m) ? 0 : Number(m.match(/(\d+) seconds/)?.[1] || 0), wait = sec ? Math.min(86400, Math.max(3600, sec + 600)) : 86400;
        svc.run("UPDATE call_q SET state='wait' WHERE user_id=?", r.user_id); put(`callq_${r.user_id}`, 0); put('call_pause', clock() + wait);
        d.later(r.admin, `⚠️ ${sec ? `Telegram ko'p qo'ng'iroq uchun vaqtincha limit qo'ydi, ${Math.ceil(wait / 3600)} soat kutaman` : "Telegram support akkauntni spam deb chekladi. Akkaunt bloklanmasligi uchun qo'ng'iroqlarni 1 kunga to'xtatdim"} (${m.slice(0, 90)}). Qolgan ${n('wait')} kishiga telefon o'rniga botdan yozish: «qolganlariga botdan yoz» deng. Hozircha: ${report()}`);
      } else if (svc.get<any>("SELECT 1 x FROM call_q WHERE user_id=? AND state='now'", r.user_id)) close(r, 'no', m);
    } finally { busy = false; }
  }
  return { pick, start, stop, left, ended, tick, facts, held, goOn, topic, writeRest, write, readers, counts };
}
export type Calls = ReturnType<typeof makeCalls>;
