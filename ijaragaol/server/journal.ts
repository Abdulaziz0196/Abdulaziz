/**
 * Maxfiy kanal: uni support akkaunt ochadi, egasini va botni admin qiladi. Keyin hammasini bot yozadi (akkaunt o'chib qolsa ham ishlaydi):
 * pul harakati, yangi mijozlar, admin ogohlantirishlari, kun yakuni va parol bilan yopilgan baza nusxasi.
 * Nusxa oddiy openssl bilan ochiladi (deploy/tiklash.sh), shuning uchun bu kod yo'qolsa ham tiklash mumkin.
 */
import { createCipheriv, pbkdf2, randomBytes } from 'node:crypto';
import { readFile, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { AppError, type Service } from './service.ts';
import type { Hub } from './account.ts';

export const ITER = 600_000, TITLE = 'IjaragaOL · maxfiy';
const TZ = 5 * 3600, MAX_FILE = 49 << 20;
/** `openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 -md sha256` bilan bir xil */
export async function seal(data: Buffer, pass: string) {
  const salt = randomBytes(8), k = await promisify(pbkdf2)(pass, salt, ITER, 48, 'sha256'), c = createCipheriv('aes-256-cbc', k.subarray(0, 32), k.subarray(32));
  return Buffer.concat([Buffer.from('Salted__'), salt, c.update(await promisify(gzip)(data)), c.final()]);
}
export interface JournalOut { bot: () => Promise<string>; text: (chat: number, t: string) => Promise<unknown>; file: (chat: number, name: string, data: Buffer, caption: string) => Promise<unknown> }

export function makeJournal(svc: Service, hub: Pick<Hub, 'online' | 'push'>, out: JournalOut, owner: number, dir: string, tell: (t: string) => void, clock = () => Math.floor(Date.now() / 1000)) {
  const put = (k: string, v: string | number) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const chat = () => svc.setting('jr_chat', 0), on = () => svc.setting('jr_on', 1) === 1, ready = () => on() && chat() !== 0 && svc.setting('jr_bot', 0) === 1;
  const som = (n: number) => String(Math.abs(n)).replace(/\B(?=(\d{3})+$)/g, ' ');
  const who = (id: number) => { const u = id > 0 ? svc.user(id) : null; return u ? `${String(u.first_name || 'Mijoz').slice(0, 30)}${u.username ? ' @' + u.username : ''} (${id})` : 'tizim'; };
  const max = (sql: string) => Number(svc.get<any>(sql)?.m ?? 0);
  const fail = (e: unknown) => put('jr_err', String((e as Error)?.message || e).slice(0, 160));

  // ---------- kanalni ochish ----------
  let making: Promise<void> | null = null;
  const make = () => (making ??= (async () => {
    if (!owner) throw new AppError('ADMIN_IDS sozlanmagan', 409);
    if (!hub.online()) throw new AppError('Support akkaunt ulanmagan', 409);
    const first = !chat(), known = chat();
    const r = await hub.push('channel', { uid: owner, username: svc.user(owner)?.username ?? '', bot: await out.bot(), title: TITLE, chat: known || null, link: clock() - svc.setting('jr_link_at', 0) > 86_400 }, 90_000);
    if (!Number(r.chat)) throw new Error('kanal ochilmadi');
    if (Number(r.chat) !== known) { put('jr_chat', Number(r.chat)); put('jr_led', max('SELECT MAX(id) m FROM ledger')); put('jr_usr', clock()); }
    put('jr_bot', r.bot ? 1 : 0); put('jr_adm', r.admin ? 1 : 0); put('jr_err', r.error ? String(r.error).slice(0, 160) : '');
    if (r.link) { put('jr_link_at', clock()); tell(`🔒 Maxfiy kanal tayyor. Shu havola bilan kiring, keyin sizni o'zim admin qilaman (havola 1 marta va 24 soat ishlaydi, hech kimga bermang):\n${r.link}`); }
    else if (first && r.admin) tell(`🔒 Maxfiy kanal tayyor: «${TITLE}». Siz adminsiz, chatlar ro'yxatingizda turibdi.`);
    if (first && !svc.textSetting('jr_pass')) tell("💾 Kunlik baza nusxasi uchun parol kerak: Admin panel → Yana → Sozlamalar → «Maxfiy kanal». Parolni qog'ozga yozib qo'ying.");
  })().finally(() => { making = null; }));

  // ---------- voqealar ----------
  let notes: string[] = [];
  /** Adminga ketgan ogohlantirish nusxasi. Kirish kodi va havolasi bor xabar kanalga tushmaydi */
  const note = (t: string) => { if (ready() && !/kodingiz|t\.me\/\+/.test(t)) notes = [...notes, t.slice(0, 900)].slice(-100); };
  function events() {
    const now = clock(), top = max('SELECT MAX(id) m FROM ledger'), lines: string[] = [];
    let led = svc.setting('jr_led', top); if (led > top) led = top; // baza nusxadan tiklangan
    const rows = svc.all<any>('SELECT * FROM ledger WHERE id>? ORDER BY id LIMIT 40', led), usr = svc.setting('jr_usr', now);
    const us = svc.all<any>('SELECT id FROM users WHERE created_at>? AND created_at<? ORDER BY created_at LIMIT 200', usr, now);
    if (us.length) lines.push(us.length > 5 ? `👋 ${us.length} ta yangi mijoz` : us.map(u => '👋 Yangi mijoz: ' + who(u.id)).join('\n'));
    for (const r of rows) if (r.amount) lines.push(`${r.amount > 0 ? '🟢 +' : '🔴 −'}${som(r.amount)} so'm · ${who(r.user_id)}\n${String(r.note || r.kind).slice(0, 120)}`);
    return { lines, save: () => { put('jr_led', rows.at(-1)?.id ?? led); put('jr_usr', now - 1); } };
  }
  async function flush() {
    const e = events(), n = notes, all = [...e.lines, ...n]; notes = [];
    if (!all.length) return e.save();
    let t = ''; const parts: string[] = [];
    for (const l of all) { if (t.length + l.length > 3800) { parts.push(t); t = ''; } t += (t ? '\n\n' : '') + l; }
    parts.push(t);
    try { await out.text(chat(), parts[0]); } catch (x) { notes = [...n, ...notes].slice(-100); throw x; } // birinchisi ketmasa hammasi keyingi safar
    e.save(); for (const p of parts.slice(1)) await out.text(chat(), p);
  }

  // ---------- kun yakuni va nusxa ----------
  const day = () => new Date((clock() + TZ + 600) * 1000).toISOString().slice(0, 10); // 23:50 da (Toshkent) yangi kun
  function summary() {
    const from = clock() - 86_400, one = (sql: string, ...a: any[]) => Number(svc.get<any>(sql, ...a)?.n ?? 0);
    return `📊 Oxirgi 24 soat\n👋 Yangi mijoz: ${one('SELECT COUNT(*) n FROM users WHERE created_at>?', from)}\n💳 To'ldirildi: ${som(one("SELECT COALESCE(SUM(amount),0) n FROM topups WHERE status='approved' AND COALESCE(decided_at,created_at)>?", from))} so'm\n🔑 Yangi ijara: ${one("SELECT COUNT(*) n FROM rentals WHERE status!='cancelled' AND created_at>?", from)}\n🛒 Bajarilgan buyurtma: ${one("SELECT COUNT(*) n FROM orders WHERE status='done' AND COALESCE(decided_at,created_at)>?", from)}\n⏳ Kutayotgan buyurtma: ${one("SELECT COUNT(*) n FROM orders WHERE status='pending'")}\n\n👥 Jami mijoz: ${one('SELECT COUNT(*) n FROM users')}\n💰 Mijozlar balansida: ${som(one('SELECT COALESCE(SUM(balance),0) n FROM users WHERE balance>0'))} so'm`;
  }
  let sending = false;
  async function backup() {
    if (sending) throw new AppError('Nusxa hozir tayyorlanyapti', 409);
    if (!ready()) throw new AppError('Avval kanal ochilsin', 409);
    sending = true;
    try {
      const pass = svc.textSetting('jr_pass'), d = new Date((clock() + TZ) * 1000).toISOString().slice(0, 16).replace(/[T:]/g, '-');
      if (!pass) { await out.text(chat(), summary() + "\n\n⚠️ Baza nusxasi yuborilmadi: admin panelda parol qo'yilmagan."); put('jr_day', day()); return false; }
      const f = join(dir, `.nusxa-${randomBytes(6).toString('hex')}.db`);
      let data: Buffer; try { svc.run('VACUUM INTO ?', f); data = await seal(await readFile(f), pass); } finally { await unlink(f).catch(() => {}); }
      if (data.length > MAX_FILE) { tell("⚠️ Baza nusxasi 49 MB dan oshdi, bot kanalga yubora olmaydi. Dasturchiga ayting."); await out.text(chat(), summary()); put('jr_day', day()); return false; }
      await out.file(chat(), `ijaragaol-${d}.db.gz.enc`, data, `${summary()}\n\n💾 Baza nusxasi (parol bilan yopilgan). Ochish: deploy/tiklash.sh`);
      put('jr_day', day()); put('jr_ok', clock()); return true;
    } finally { sending = false; }
  }

  let busy = false;
  async function tick() {
    if (busy || !on() || !owner) return; busy = true;
    try {
      const t = clock();
      if ((!chat() || svc.setting('jr_bot', 0) !== 1 || svc.setting('jr_adm', 0) !== 1) && hub.online()) {
        // Ochilmagan bo'lsa 10 daqiqada bir (kuniga 6 marta), egasi havoladan kirishini kutayotganda 2 daqiqada bir (1 soat), keyin kuniga 1 marta
        const n = svc.setting('jr_try', 0), wait = t - svc.setting('jr_try_at', 0), gap = !ready() ? (n < 6 ? 600 : 86_400) : t - svc.setting('jr_link_at', 0) < 3600 ? 120 : 86_400;
        if (wait >= gap) { put('jr_try_at', t); put('jr_try', wait > 86_000 ? 1 : n + 1); await make().catch(fail); }
      }
      if (!ready()) return;
      try { await flush(); if (svc.textSetting('jr_day') !== day() && t - svc.setting('jr_bk_at', 0) >= 600) { put('jr_bk_at', t); await backup(); } if (svc.textSetting('jr_err')) put('jr_err', ''); }
      catch (e) { fail(e); if (/chat not found|kicked|not a member|need administrator|CHAT_ADMIN|CHANNEL_PRIVATE|not enough rights/i.test(String((e as Error)?.message))) { put('jr_bot', 0); put('jr_try', 0); } }
    } finally { busy = false; }
  }
  async function set(b: { pass?: string; on?: boolean }) {
    if (b.on !== undefined) put('jr_on', b.on ? 1 : 0);
    if (b.pass !== undefined) {
      if (b.pass.length < 10 || b.pass.length > 100 || !/^[\x21-\x7e]+$/.test(b.pass)) throw new AppError("Parol 10-100 ta belgi: lotin harfi, raqam va belgilar, bo'sh joysiz");
      put('jr_pass', b.pass); if (ready()) await backup();
    }
    return info();
  }
  const info = () => ({ on: on(), made: chat() !== 0, bot: svc.setting('jr_bot', 0) === 1, admin: svc.setting('jr_adm', 0) === 1, pass: !!svc.textSetting('jr_pass'), last: svc.setting('jr_ok', 0), err: svc.textSetting('jr_err'), online: hub.online(), title: TITLE });
  return { make, note, tick, backup, set, info };
}
export type Journal = ReturnType<typeof makeJournal>;
