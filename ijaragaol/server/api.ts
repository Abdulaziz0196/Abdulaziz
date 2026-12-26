import type { Smspool } from './smspool.ts';
import { makeBundle } from './bundle.ts';
import type { AdSell } from './adsell.ts';
import type { DrawSvc } from './draw.ts';
import type { Penalty } from './penalty.ts';
import { makeReceipts, type Seen } from './receipt.ts';
import type { FragWatch } from './fragwatch.ts';
import { makeMargin } from './margin.ts';
import { inLang } from './ru.ts';
import { makeVpn } from './vpn.ts';
import type { Journal } from './journal.ts';
import Fastify, { type FastifyReply, type FastifyRequest } from 'fastify';
import fastifyStatic from '@fastify/static';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { randomBytes, randomInt, timingSafeEqual } from 'node:crypto';
import { execFile } from 'node:child_process';
import { unlinkSync } from 'node:fs';
import { config } from './config.ts';
import { som, type Support } from './ai.ts';
import { makePhone } from './phone.ts';
import { makeCalls, noteCall } from './calls.ts';
import { makeCold } from './cold.ts';
import { kbAdd, kbList } from './kb.ts';
import { setSlang, slang, words } from './slang.ts';
import { missedText } from './prices.ts';
import { makeGroups } from './groups.ts';
import { callCustomer, callOwner, makeOwner, registerAccount, type AccError, type Hub } from './account.ts';
import { validateInitData, signToken, verifyToken, type TgUser } from './auth.ts';
import { AppError, type Service } from './service.ts';
import { checkUser } from './segment.ts';
import type { Tonpay } from './tonpay.ts';
import type { TonSell } from './tonsell.ts';
import { Address } from '@ton/core';
import { providers } from './payments.ts';
import type { StarGifts } from './stargifts.ts';
import type { ProfileInfo } from './profile.ts';
import type { MarketPay } from './marketpay.ts';
import type { MarketSync } from './marketsync.ts';
import { type GamesDrop, GdError, gdDone, gdFail, gdDeliverKey } from './gamesdrop.ts';
import { channelsOf } from './members.ts';
import { makeMarketapp, costRate, lastTonRate, tonRate as tonRateFn, type RentKind } from './marketapp.ts';
import type { Ton } from './ton.ts';
import { smsIncoming } from './sms.ts';
import { makeAvtotolov, type Avtotolov } from './avtotolov.ts';
import { makeGameArt } from './gameart.ts';
import { createHash } from 'node:crypto';

declare module 'fastify' { interface FastifyRequest { uid: number } }

export function buildApi(svc: Service, webDir: string, uploadsDir?: string, isMember?: (userId: number, chat: string) => Promise<boolean>, ton?: Ton | null, sendMedia?: (userId: number, kind: string, file: string, caption: string) => Promise<void>, mk?: { pay: MarketPay; sync: MarketSync; watch?: FragWatch }, avt?: Avtotolov, sg?: StarGifts, alertAdmins?: (t: string) => void, gd?: GamesDrop, prepShare?: (userId: number, result: any) => Promise<string>, support?: Support, hub?: Hub, tonpay?: Tonpay, sendProfile?: (uid: number) => Promise<ProfileInfo>, sp?: Smspool, journal?: Journal, tonSell?: TonSell, adsell?: AdSell, draw?: DrawSvc, penalty?: Penalty) {
  const at = avt ?? makeAvtotolov(process.env, fetch, () => svc.textSetting('avtotolov_key'));
  const app = Fastify({ logger: false, bodyLimit: 64 * 1024, trustProxy: (_a: string, hop: number) => hop === 0 });

  app.setErrorHandler((err: any, _req, reply) => {
    if (err instanceof AppError) return reply.code(err.status).send({ error: err.message });
    if (err.validation || err.statusCode === 400 || err.statusCode === 413) return reply.code(400).send({ error: 'So\'rov noto\'g\'ri' });
    console.error(err);
    reply.code(500).send({ error: 'Server xatosi' });
  });

  // tiny per-IP rate limit for login attempts
  const attempts = new Map<string, { n: number; t: number }>();
  const limited = (ip: string) => {
    const a = attempts.get(ip), t = Date.now();
    if (!a || t - a.t > 15 * 60_000) { attempts.set(ip, { n: 1, t }); return false; }
    return ++a.n > 8;
  };
  setInterval(() => { const t = Date.now(); for (const [k, v] of attempts) if (t - v.t > 15 * 60_000) attempts.delete(k); for (const [k, v] of hits) if (t - v.t > 60_000) hits.delete(k); }, 5 * 60_000).unref();
  // Har bir foydalanuvchiga daqiqasiga 240 ta so'rov (botlar/spam/DoS dan himoya); og'ir yo'llar uchun kamroq
  const hits = new Map<string, { n: number; t: number }>();
  const tooMany = (key: string, max: number) => { const t = Date.now(), h = hits.get(key); if (!h || t - h.t > 60_000) { hits.set(key, { n: 1, t }); return false; } return ++h.n > max; };
  // Xavfsizlik sarlavhalari
  app.addHook('onSend', async (req, reply) => {
    reply.header('X-Content-Type-Options', 'nosniff').header('Referrer-Policy', 'same-origin');
    if (String(req.headers['x-forwarded-proto'] || '') === 'https') reply.header('Strict-Transport-Security', 'max-age=15552000');
  });

  // ---------- Mini App auth ----------
  const userAuth = async (req: FastifyRequest, reply: FastifyReply) => {
    let tg: TgUser | null = null;
    const init = req.headers['x-init-data'];
    if (typeof init === 'string' && init) tg = validateInitData(init, config.botToken);
    else if (config.devMode) tg = { id: Number(req.headers['x-dev-user'] || 1000), first_name: 'Demo', username: 'demo' };
    if (!tg) return reply.code(401).send({ error: 'Telegram orqali oching' });
    const u = svc.upsertUser(tg);
    if (u.banned) return reply.code(403).send({ error: 'Hisobingiz bloklangan' });
    req.uid = u.id;
    { const t = Math.floor(Date.now() / 1000); svc.run('UPDATE users SET app_seen=? WHERE id=? AND app_seen<?', t, u.id, t - 600); } // haqiqiy (ilovani ochgan) odam
    if (tooMany('u' + u.id, 240) || (/^\/api\/(loan\/appraise|chat|sub\/gift\/wait)/.test(req.url) && tooMany('h' + u.id + req.url.split('?')[0], 30))) return reply.code(429).send({ error: "Juda ko'p so'rov, biroz kuting" });
    if (config.adminIds.includes(u.id)) touchAdmin();
  };

  // Required channel subscription ("Kanalga obuna bo'ling"). Channels come from the admin setting, comma separated @names.
  const channels = () => channelsOf(svc);
  const chanWarn = new Map<string, number>();
  const warnChan = (c: string, e: any) => { if (Date.now() - (chanWarn.get(c) || 0) < 6 * 3600_000) return; chanWarn.set(c, Date.now()); alertAdmins?.(`⚠️ Majburiy kanal ${c} tekshirilmadi (${String(e?.description || e?.message || e).slice(0, 120)}). Bot kanalga ADMIN qilib qo'shilganini va nom to'g'ri ekanini tekshiring. Hozircha hamma o'tkazilyapti.`); };
  const memo = new Map<string, { ok: boolean; t: number }>();
  const missing = async (uid: number): Promise<string[]> => {
    if (!isMember || config.adminIds.includes(uid)) return [];
    const out: string[] = []; let sure = true;
    for (const c of channels()) {
      const k = uid + c, m = memo.get(k);
      let ok: boolean;
      if (m && Date.now() - m.t < (m.ok ? 120_000 : 3_000)) ok = m.ok;
      else { ok = await isMember(uid, c).catch((e: any) => { warnChan(c, e); sure = false; return true; }); memo.set(k, { ok, t: Date.now() }); }
      if (!ok) out.push(c);
    }
    if (sure || out.length) { const m = out.length ? 0 : 1, u = svc.user(uid) as any; if (u && (u.member !== m || !u.member_at || (m && u.member_left))) svc.setMember(uid, !!m); }
    return out;
  };
  const needSub = async (uid: number) => { if ((await missing(uid)).length) throw new AppError('Avval kanalga obuna bo\'ling', 403); };

  const int = (v: unknown, d = 0) => { const n = Math.floor(Number(v)); return Number.isFinite(n) ? n : d; };
  const withMeta = <T extends { meta: string }>(l: T) => ({ ...l, meta: safeJson(l.meta) });
  const safeJson = (s: string) => { try { return JSON.parse(s); } catch { return {}; } };

  // Renter pastes the Fragment "Copy Link" (tc://...) so our TON wallet connects to their Fragment session.
  const linking = new Set<number>();
  const connectRental = async (uid: number, id: number, link: string) => {
    if (!ton) throw new AppError('Avtomatik ulash hozircha yoqilmagan', 503);
    const r = svc.get<any>('SELECT r.*, l.meta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', id);
    if (!r || r.renter_id !== uid) throw new AppError('Ijara topilmadi', 404);
    if (!safeJson(r.meta).auto) throw new AppError('Bu e\'lon avtomatik ulanmaydi');
    if (r.status !== 'pending' && r.status !== 'active') throw new AppError('Ijara holati mos emas');
    const tm = Number(r.minutes) || Number(safeJson(r.meta).test_minutes) || 0;
    if (linking.has(id)) throw new AppError('Ulanmoqda, biroz kuting', 409);
    linking.add(id);
    try {
      await ton.connect(id, link, tm ? Math.max(1, Math.ceil(tm / 60) + 1) : Math.max(1, r.days * 24 + 24));
      if (r.status === 'pending') try { svc.confirmDelivered(id, 'admin'); } catch (e) { ton.disconnect(id); throw e; } // shu orada bekor qilingan
    } finally { linking.delete(id); }
    return { ok: true };
  };
  // ---------- «Admin qo'yib bersin»: mijoz raqamini qoldiradi, admin Fragment'ga uning o'zi bergan ruxsat (Confirm) bilan kiradi. Raqam ish tugashi bilan o'chiriladi ----------
  svc.run("CREATE TABLE IF NOT EXISTS place_help(rental_id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, phone TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'new', created_at INTEGER NOT NULL)");
  const helpRows = () => {
    svc.run("DELETE FROM place_help WHERE rental_id NOT IN (SELECT id FROM rentals WHERE status IN ('pending','active'))");
    return svc.all<any>('SELECT h.*, l.title, l.kind, l.meta, u.first_name, u.username FROM place_help h JOIN rentals r ON r.id=h.rental_id JOIN listings l ON l.id=r.listing_id JOIN users u ON u.id=h.user_id ORDER BY h.created_at');
  };

  // ---------- chat with admin (text, photo, voice, video) ----------
  let adminSeen = Number(svc.textSetting('admin_seen', '0')) * 1000, seenSaved = 0;
  const touchAdmin = () => {
    adminSeen = Date.now();
    if (adminSeen - seenSaved > 60_000) { seenSaved = adminSeen; svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'admin_seen', String(Math.floor(adminSeen / 1000))); }
  };
  const adminOnline = () => Date.now() - adminSeen < 120_000;
  const adminInfo = () => ({ online: adminOnline(), seen: Math.floor(adminSeen / 1000), name: svc.textSetting('admin_name') || 'Admin', avatar: svc.textSetting('admin_avatar') || null });
  const MEDIA: Record<string, { kind: 'image' | 'voice' | 'video'; ext: string; max: number }> = {
    'image/jpeg': { kind: 'image', ext: 'jpg', max: 3 << 20 }, 'image/png': { kind: 'image', ext: 'png', max: 3 << 20 }, 'image/webp': { kind: 'image', ext: 'webp', max: 3 << 20 },
    'audio/webm': { kind: 'voice', ext: 'webm', max: 3 << 20 }, 'audio/ogg': { kind: 'voice', ext: 'ogg', max: 3 << 20 }, 'audio/mp4': { kind: 'voice', ext: 'm4a', max: 3 << 20 },
    'audio/x-m4a': { kind: 'voice', ext: 'm4a', max: 3 << 20 }, 'audio/mpeg': { kind: 'voice', ext: 'mp3', max: 3 << 20 }, 'audio/aac': { kind: 'voice', ext: 'aac', max: 3 << 20 },
    'video/mp4': { kind: 'video', ext: 'mp4', max: 12 << 20 }, 'video/webm': { kind: 'video', ext: 'webm', max: 12 << 20 }, 'video/quicktime': { kind: 'video', ext: 'mov', max: 12 << 20 },
  };
  /** Validates an incoming chat payload and stores its media. Returns the row fields to insert. */
  const chatPayload = async (b: any): Promise<{ kind: string; body: string; media: string | null }> => {
    const body = String(b?.text ?? '').trim().slice(0, 1000);
    if (!b?.data) { if (!body) throw new AppError('Xabar bo\'sh'); return { kind: 'text', body, media: null }; }
    if (!uploadsDir) throw new AppError('Fayl yuklash o\'chirilgan');
    const mime = String(b.mime ?? '').split(';')[0].trim().toLowerCase(), m = MEDIA[mime], data = String(b.data);
    if (!m || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new AppError('Fayl turi qo\'llab-quvvatlanmaydi');
    const buf = Buffer.from(data, 'base64');
    if (buf.length < 100) throw new AppError('Fayl buzilgan');
    if (buf.length > m.max) throw new AppError(`Fayl juda katta (${m.max >> 20} MB gacha)`);
    if (m.kind === 'image') {
      const ok = (mime === 'image/jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (mime === 'image/png' && buf.subarray(1, 4).toString() === 'PNG') || (mime === 'image/webp' && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP');
      if (!ok) throw new AppError('Rasm buzilgan yoki formati mos emas');
    }
    mkdirSync(uploadsDir, { recursive: true });
    const name = randomBytes(12).toString('hex') + '.' + m.ext;
    writeFileSync(join(uploadsDir, name), buf);
    // Voice: iPhone cannot play WebM/OGG, so convert to AAC (.m4a) when ffmpeg is there; otherwise keep the original.
    if (m.kind === 'voice' && !['m4a', 'mp3'].includes(m.ext)) {
      const out = name.replace(/\.\w+$/, '.m4a');
      const ok = await new Promise<boolean>(res => execFile('ffmpeg', ['-y', '-loglevel', 'error', '-i', join(uploadsDir, name), '-vn', '-c:a', 'aac', '-b:a', '64k', join(uploadsDir, out)], { timeout: 20_000 }, err => res(!err)));
      if (ok) { try { unlinkSync(join(uploadsDir, name)); } catch { /* keep going */ } return { kind: m.kind, body, media: '/uploads/' + out }; }
    }
    return { kind: m.kind, body, media: '/uploads/' + name };
  };
  const KIND_NOTE: Record<string, string> = { image: '📷 Rasm', voice: '🎤 Ovozli xabar', video: '🎥 Video' };
  const preview = (p: { kind: string; body: string }) => (p.kind === 'text' ? p.body : (KIND_NOTE[p.kind] + (p.body ? ': ' + p.body : ''))).slice(0, 120);
  const addMsg = (uid: number, fromAdmin: boolean, p: { kind: string; body: string; media: string | null }) =>
    svc.run('INSERT INTO messages(user_id,from_admin,kind,body,media_url,read,created_at) VALUES(?,?,?,?,?,0,?)', uid, fromAdmin ? 1 : 0, p.kind, p.body, p.media, Math.floor(Date.now() / 1000));
  const vpn = makeVpn(svc, t => alertAdmins?.(t));
  setInterval(() => { try { vpn.tick(); } catch (e) { console.error('vpn', (e as Error).message); } }, 30_000).unref();
  // ---------- chekni AI tekshirishi ----------
  const receipts = makeReceipts(svc, (q, d, m) => support ? support.vl.see(q, d, m) : Promise.reject(new Error("AI yo'q")), t => alertAdmins?.(t));
  setInterval(() => { try { receipts.tick(); } catch (e) { console.error('chek', (e as Error).message); } }, 20_000).unref();
  /** Chek qabul qilish (ilova, chat va support akkaunt uchun bitta yo'l). Pulni bu yer qo'shmaydi: receipts.tick yoki admin */
  async function claimPay(uid: number, amount: number, mime: unknown, data: unknown, known?: Seen | null, rub = 0): Promise<number> {
    const day = Math.floor(Date.now() / 1000) - 86400;
    if (!(amount >= 5000) || amount > 50_000_000) throw new AppError("Summa 5 000 dan 50 000 000 so'mgacha bo'lishi kerak");
    if (!data || !/^image\//.test(String(mime))) throw new AppError("Chek rasmini qo'shing");
    const check = () => {
      if (svc.get("SELECT 1 x FROM topups WHERE user_id=? AND provider='chek' AND status='pending'", uid)) throw new AppError('Oldingi chekingiz hali tekshirilmoqda', 409);
      if (svc.get<{ n: number }>("SELECT COUNT(*) n FROM topups WHERE user_id=? AND provider='chek' AND created_at>?", uid, day)!.n >= 3) throw new AppError('Bir kunda 3 tagacha chek yuborish mumkin', 429);
    };
    check(); const p = await chatPayload({ mime, data }); check();
    const t = svc.requestTopup(uid, amount, 'chek');
    svc.run('UPDATE topups SET note=? WHERE id=?', `chek:${p.media}`, t.id);
    try { svc.hooks.claim?.({ ...t, rub }, join(uploadsDir!, p.media!.slice('/uploads/'.length))); } catch { /* admin panelda baribir turadi */ }
    const buf = Buffer.from(String(data), 'base64');
    void (known !== undefined ? Promise.resolve(known) : receipts.look(String(data), String(mime))).then(s => { receipts.keep(t.id, buf, s, rub); receipts.tick(); }).catch(e => console.error('chek', (e as Error).message));
    return t.id;
  }
  const looks = new Map<number, number[]>();
  /** Chatga tashlangan rasm: chek bo'lsa to'ldirishga yuboriladi, bo'lmasa AI rasmda nima borligini bilib javob beradi */
  async function payPhoto(uid: number, data: string, mime: string): Promise<{ seen: string; reply: string }> {
    const now = Date.now(), l = (looks.get(uid) ?? []).filter(t => now - t < 86400_000); if (l.length >= 15) return { seen: '', reply: '' };
    if (looks.size > 5000) looks.clear(); looks.set(uid, [...l, now]);
    const s = await receipts.look(data, mime); if (!s) return { seen: '', reply: '' };
    const say = (t: string) => ({ seen: s.text, reply: inLang(svc.user(uid)?.lang, t, svc.rubRate()) });
    if (!s.receipt) return { seen: s.text || 'tushunarsiz rasm', reply: '' };
    if (!s.ok) return say("Chekda to'lov yakunlangani ko'rinmayapti. To'lov o'tgach, tayyor chekni yuboring.");
    if (!s.amount && s.rub) try { await claimPay(uid, Math.round(s.rub * svc.rubRate()), mime, data, s, s.rub); return say("Chekni ko'rdim. Pul kartaga tushganini tekshiryapmiz, tushgan bo'lsa balansga qo'shiladi va bot xabar beradi."); } catch (e) { if (e instanceof AppError) return say(e.message + '.'); throw e; }
    if (!s.amount) return say("Chekni ko'rdim, lekin so'mdagi summa ko'rinmayapti. Ilovada + tugmasini bosib, chek va so'm summasini yuboring.");
    if (svc.get("SELECT 1 x FROM topups WHERE user_id=? AND amount=? AND status='approved' AND decided_at>?", uid, s.amount, Math.floor(now / 1000) - 86400)) return say(`${som(s.amount)} balansingizga allaqachon tushgan. Yana alohida to'lagan bo'lsangiz, «admin chaqir» deb yozing.`);
    try { await claimPay(uid, s.amount, mime, data, s); return say(`Chekni ko'rdim: ${som(s.amount)}. Pul kartaga tushganini tekshiryapman. Tushgan bo'lsa, balansga qo'shiladi va bot xabar beradi.`); }
    catch (e) { if (e instanceof AppError) return say(e.message + '.'); throw e; }
  }
  let casting = false;
  /** Ommaviy xabar: Telegram chegarasi uchun ketma-ket, bir vaqtda bitta */
  function cast(ids: number[], text: string, store: boolean): number {
    if (casting) throw new AppError('Oldingi xabar hali yuborilmoqda. Biroz kuting');
    casting = true;
    (async () => { try { for (const id of ids) { try { if (store) addMsg(id, true, { kind: 'text', body: text, media: null }); svc.notify(id, text); } catch { /* user blocked the bot */ } await new Promise(r => setTimeout(r, 60)); } } finally { casting = false; } })();
    return ids.length;
  }
  const threadMsgs = (uid: number) => svc.all('SELECT id,from_admin,ai,kind,body,media_url,created_at FROM messages WHERE user_id=? ORDER BY id DESC LIMIT 150', uid).reverse();

  const phone = support ? makePhone(svc, support) : null;
  const tellAdmins = (t: string) => { console.log(t); config.adminIds.forEach(a => svc.notify(a, t)); };
  const groups = hub ? makeGroups(svc, hub, tellAdmins) : null;
  if (hub && support && phone) {
  /** Buyruq natijasi: egaga support akkauntdan yoziladi va AI xotirasiga tushadi («nima bo'ldi?» desa biladi) */
  const later = (admin: number, t: string) => { owner.note(admin, t); hub.push('send', { uid: admin, text: t }).catch(() => svc.notify(admin, t)); };
  const ordered = new Map<number, { admin: number; from: number }>();
  const calls = makeCalls(svc, { call: (uid, t) => { phone.topic(uid, t); return callCustomer(hub, svc, uid); }, drop: uid => phone.drop(uid), online: () => hub.online(), later, known: uid => support.viaAcc(uid) });
  setInterval(() => { calls.tick().catch(e => console.error('navbatli telefon', (e as Error).message)); }, 10_000).unref();
  const ended = (uid: number) => {
    if (calls.ended(uid)) return;
    const o = ordered.get(uid); if (!o) return; ordered.delete(uid);
    const said = svc.all<any>("SELECT body FROM messages WHERE user_id=? AND from_admin=0 AND id>? AND body LIKE '📞%' ORDER BY id", uid, o.from).map(m => m.body.replace('📞', '').trim()).join(' / ').slice(0, 600);
    later(o.admin, `📞 ${svc.user(uid)?.first_name ?? uid} bilan gaplashdim.${said ? ` U shunday dedi: «${said}»` : " Gapingizni aytdim, u hech narsa demadi."}`);
  };
  const owner = makeOwner(svc, support, undefined,
    { cast: t => cast(svc.audience('all'), t, true), resync: () => { mk?.sync.sync().catch(() => {}); },
      groups: groups!, later, phone, calls, cold: makeCold(svc, support, hub, later),
      holder: async name => Number((await hub.push('holder', { username: name }) as { holder: number }).holder), self: () => Number(hub.info().id) || 0,
      gifts: async slugs => ((await hub.push('giftwhere', { slugs }, 45_000)) as { where?: Record<string, number> }).where ?? {},
      sendMedia: (uid, t, m, admin) => {
        support.add(uid, `🖼 ${m.kind}${t ? ': ' + t : ''}`, { admin: true, human: true });
        hub.push('media', { uid, username: svc.user(uid)?.username, from: admin, msg: m.id, text: t }).catch(e => later(admin, `❌ ${svc.user(uid)?.first_name ?? uid} ga ${m.kind} ketmadi: ${(e as Error).message}`));
      },
      call: (uid, t, admin) => { if (!hub.online()) throw new AppError('support akkaunt ulanmagan'); phone.topic(uid, t); noteCall(svc, uid, t); ordered.set(uid, { admin, from: svc.get<any>('SELECT COALESCE(MAX(id),0) m FROM messages').m }); callCustomer(hub, svc, uid).catch(e => { phone.drop(uid); ordered.delete(uid); svc.notify(uid, missedText(svc, uid, t)); later(admin, `📞 ${svc.user(uid)?.first_name ?? 'Mijoz'} (ID ${uid}) ga telefon bo'lmadi: ${(e as Error).message}. Unga botdan sababini va xizmatlar narxini yozib qo'ydim.`); }); } },
    // Buyruq bergan adminning o'ziga botdan takror yozilmaydi (javob support chatda bor); boshqa adminlar xabardor bo'ladi
    (t, admin, voice) => { console.log(t); config.adminIds.filter(a => a !== admin).forEach(a => svc.notify(a, t)); if (voice) later(admin, t); });
  registerAccount(app, svc, hub, support, owner, phone, t => alertAdmins?.(t), ended, { income: receipts.income, photo: payPhoto });
  setInterval(() => { groups!.flush(later).catch(e => console.error('guruh', (e as Error).message)); groups!.tick().catch(e => console.error('reklama', (e as Error).message)); }, 60_000).unref();
  setInterval(() => { groups!.sync().catch(() => {}); }, 600_000).unref();
  setTimeout(() => { groups!.sync().catch(() => {}); }, 45_000).unref();
  }
  app.register(async api => {
    api.addHook('preHandler', userAuth);


    // ---- Garov evaziga qarz ----
    let collCache: { t: number; rows: any[] } = { t: 0, rows: [] };
    const appraised = new Map<string, number>(); // baho faqat serverda hisoblangani: mijoz yuborgan raqamga ishonilmaydi
    api.post('/loan/appraise', async req => {
      const b = (req.body ?? {}) as { kind?: string; item?: string };
      const item = String(b.item || '').trim(); const kind = String(b.kind || 'gift');
      let appraisal = 0, matched = '', floorTon = 0;
      if (kind === 'gift' && item.length >= 2) {
        const ma = makeMarketapp(() => svc.textSetting('marketapp_token') || process.env.MARKETAPP_TOKEN || '');
        if (ma.enabled) {
          try {
            if (Date.now() - collCache.t > 600_000) collCache = { t: Date.now(), rows: await ma.collections() };
            const lk = item.match(/t\.me\/nft\/([A-Za-z0-9_]+?)-\d+/i); // https://t.me/nft/PlushPepe-1234
            const norm = (x: string) => x.toLowerCase().replace(/#\d+.*$/, '').replace(/[^a-z0-9]/g, '');
            const q = norm(lk ? lk[1] : item);
            const hit = collCache.rows.find(c => norm(String(c.name)) === q) ?? collCache.rows.find(c => q.length >= 3 && norm(String(c.name)).includes(q));
            let f = Number(hit?.extra_data?.floor); if (f >= 1e6) f = f / 1e9; // Marketapp floor nanoTON'da keladi
            if (hit && f > 0) { floorTon = f; matched = hit.name; appraisal = Math.round(f * (await tonRateFn())); }
          } catch { /* baho qo'lda */ }
        }
      }
      if (appraised.size > 5000) appraised.clear();
      appraised.set(`${req.uid}|${kind}|${item.toLowerCase()}`, appraisal);
      return { appraisal, matched, floorTon, offer: svc.loanOffer(appraisal), cfg: svc.loanCfg(), rules: svc.loanRules(), manual: appraisal === 0 };
    });
    api.post('/loan', async req => { const b = (req.body ?? {}) as any; return svc.loanRequest(req.uid, String(b.kind || 'gift'), String(b.item || ''), appraised.get(`${req.uid}|${String(b.kind || 'gift')}|${String(b.item || '').trim().toLowerCase()}`) ?? 0, Number(b.days) || 7, b.agree === true); });
    api.get('/loans', async req => ({ loans: svc.myLoans(req.uid), cfg: svc.loanCfg() }));
    api.post('/loan/:id/repay', async req => svc.loanRepay(req.uid, int((req.params as any).id)));
    api.post('/loan/:id/cancel', async req => svc.loanCancel(req.uid, int((req.params as any).id)));
    api.get('/me', async req => {
      const u = svc.user(req.uid)!;
      const mine = svc.rentalsOf(req.uid, 'renter');
      return { user: u, vpn: vpn.on(), bundle: svc.setting('bundle_on', 1) === 1, ads: !!adsell?.info(req.uid).on, game: !!penalty?.on(), rub: svc.rubRate(), fees: svc.fees(), activeRentals: mine.filter(r => ['pending', 'active', 'ended'].includes(r.status)).length, chatUnread: svc.get<{ n: number }>('SELECT COUNT(*) n FROM messages WHERE user_id=? AND from_admin=1 AND read=0', req.uid)!.n, stats: { listings: svc.get<{ n: number }>('SELECT COUNT(*) n FROM listings WHERE owner_id=?', req.uid)!.n, spent: svc.get<{ n: number }>("SELECT COALESCE(SUM(total),0) n FROM rentals WHERE renter_id=? AND status!='cancelled'", req.uid)!.n }, canWithdraw: svc.canWithdraw(req.uid), daily: svc.daily(req.uid), perk: svc.perkOf(req.uid), proStat: svc.proStat(req.uid), credit: svc.creditInfo(req.uid), sub: { ...svc.subInfo(req.uid), gifts: svc.subGifts(req.uid) }, hide: { sp: svc.setting('hide_sp', 0) === 1, pro: svc.setting('hide_pro', 0) === 1 }, ny: { on: svc.nyVisible(), gift: svc.nyVoucher(req.uid) }, isAdmin: config.adminIds.includes(req.uid), canList: config.adminIds.includes(req.uid) || (!!ton && svc.textSetting('p2p_on') === '1') };
    });

    api.post('/me/lang', async req => { const l = String((req.body as any)?.lang); if (!['uz', 'ru', 'en'].includes(l)) throw new AppError("So'rov noto'g'ri"); svc.run('UPDATE users SET lang=? WHERE id=?', l, req.uid); return { ok: true }; });
    api.post('/sub/buy', async req => svc.buySub(req.uid));
    api.post('/sub/gift', async req => svc.claimSubGift(req.uid, (req.body as any)?.kind === 'gift' ? 'gift' : 'username'));
    api.post('/sub/gift/wait', async req => svc.waitSubGift(req.uid, (req.body as any)?.kind === 'gift' ? 'gift' : 'username'));
    api.post('/sub/auto', async req => svc.setSubAuto(req.uid, !!(req.body as any)?.on));
    api.post('/checkin', async req => svc.checkin(req.uid));
    api.post('/coins/gift', async req => { await needSub(req.uid); return svc.claimVoucher(req.uid, (req.body as any)?.which === 'number' ? 'number' : 'gift'); });
    api.get('/coins/shop', async req => svc.coinShop(req.uid));
    api.post('/coins/rent', async req => { await needSub(req.uid); return svc.rentWithCoins(req.uid, int((req.body as any)?.listing)); });
    api.get('/gate', async req => { const m = await missing(req.uid); if (!m.length) svc.nyJoined(req.uid); return { ok: m.length === 0, channels: m.map(c => ({ name: c, url: 'https://t.me/' + c.slice(1) })) }; });

    api.get('/banners', async req => [...(draw?.banner(req.uid) ?? []), ...(adsell?.banners(req.uid) ?? []), ...svc.all('SELECT id,title,subtitle,image_url,color,link_kind FROM banners WHERE active=1 ORDER BY sort, id')]);
    const pg = () => { if (!penalty) throw new AppError('Topilmadi', 404); return penalty; };
    api.get('/game', async req => pg().info(req.uid));
    api.get('/game/state', async req => ({ m: pg().state(req.uid) }));
    api.post('/game/bot', async req => ({ m: pg().bot(req.uid, int((req.body as any)?.lvl)) }));
    api.post('/game/find', async req => ({ m: pg().find(req.uid) }));
    api.post('/game/stop', async req => pg().stop(req.uid));
    api.post('/game/invite', async req => pg().invite(req.uid));
    api.post('/game/accept', async req => ({ m: pg().accept(req.uid, String((req.body as any)?.code ?? '')) }));
    api.post('/game/move', async req => ({ m: pg().move(req.uid, (req.body ?? {}) as any) }));
    api.post('/game/leave', async req => pg().leave(req.uid));
    api.get('/draw', async req => draw?.info(req.uid) ?? null);
    api.post('/draw/claim', async req => { if (!draw) throw new AppError('Topilmadi', 404); return draw.claim(req.uid, int((req.body as any)?.id), (req.body as any)?.take === 'prize' ? 'prize' : 'bal'); });
    api.post('/draw/join', async req => { if (!draw) throw new AppError('Topilmadi', 404); return draw.join(req.uid, int((req.body as any)?.id)); });
    api.get('/adsell', async req => adsell ? adsell.info(req.uid) : { on: false, mine: [] });
    api.post('/adsell', { bodyLimit: 6 * 1024 * 1024 }, async req => {
      if (!adsell) throw new AppError('Xizmat hozir mavjud emas', 503);
      await needSub(req.uid);
      return adsell.order(req.uid, req.body ?? {}, async v => { const p = await chatPayload({ mime: v?.mime, data: v?.data }); if (p.kind !== 'image' || !p.media) throw new AppError('Rasm buzilgan yoki formati mos emas'); return p.media; });
    });
    api.post('/adsell/:id/click', async req => { const link = adsell?.click(int((req.params as any).id), req.uid); if (!link) throw new AppError('Topilmadi', 404); return { link }; });

    api.get('/listings/facets', async req => { const q = req.query as any, s = (v: unknown) => typeof v === 'string' ? v.slice(0, 60) : ''; return svc.facets(q.kind, { model: s(q.model), backdrop: s(q.backdrop), symbol: s(q.symbol) }); });
    api.get('/listings', async req => {
      const q = req.query as Record<string, string>, nyV = svc.nyVoucher(req.uid), nyCap = nyV ? svc.nyGiftCap() : 0;
      return svc.listListings({ kind: q.kind, src: q.src, search: q.search?.slice(0, 60), model: q.model?.slice(0, 60), backdrop: q.backdrop?.slice(0, 60), symbol: q.symbol?.slice(0, 60), sort: q.sort, minPrice: int(q.minPrice), maxPrice: int(q.maxPrice), limit: int(q.limit, 40), offset: int(q.offset) }).map(withMeta).map(l => ({ ...l, tier_cap: svc.capFor(l as any), pro: l.status === 'active' ? svc.proSave(req.uid, l as any) : null, ...svc.regionalListing(req.uid, l as any), ny_ok: nyV && svc.nyGiftOk(l as any, nyCap) }));
    });

    api.get('/quote', async req => {
      const q = req.query as Record<string, string>;
      const qq = svc.quote(req.uid, int(q.listing), int(q.days), q.short === '1');
      return { ...qq, later: qq.shortfall > 0 && q.short !== '1' ? svc.laterQuote(req.uid, int(q.listing), qq.days) : null };
    });

    api.post('/rent', async req => { await needSub(req.uid); return doRent(req.uid, req.body as any); });
    async function doRent(uid: number, b: { listing?: number; days?: number; short?: boolean; later?: boolean; total?: number }) {
      if (Number(b?.total) > 0 && svc.quote(uid, int(b?.listing), int(b?.days)).total > Number(b?.total)) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409);
      if (b?.later) { const r = svc.rentLater(uid, int(b?.listing), int(b?.days)); return r; }
      const l0 = svc.get<{ meta: string }>('SELECT meta FROM listings WHERE id=?', int(b?.listing));
      const isMa = !!safeJson(l0?.meta ?? '{}').marketapp;
      if (isMa && b?.short) throw new AppError('Bu e\'lon faqat kunlik ijaraga beriladi');
      const rental = svc.rent(uid, int(b?.listing), int(b?.days), !!b?.short);
      if (isMa) await maFulfil(rental, l0!.meta);
      return rental;
    }
    async function maFulfil(rental: { id: number; days: number }, meta: string) {
      const m = safeJson(meta).marketapp, rate = costRate(svc, await tonRateFn().catch(() => 0)) || Number(svc.textSetting('ton_cost_som')) || 0; // kurs olinmasa ham mijozning narsasi beriladi
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_cost_${rental.id}`, String(Math.round(Number(m.nano_per_day) * rental.days / 1e9 * rate)));
      if (mk) void mk.pay.fulfil(rental.id);
    }
    api.get('/ny', async req => svc.nyContest(req.uid));
    // Do'stga tayyor xabar: rasm + matn + tugma (Telegram shareMessage). Bo'lmasa ilova oddiy havola bilan ulashadi.
    api.post('/ny/share', async req => {
      const c = svc.nyCfg(), f = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ');
      const text = `🎄 <b>Yangi yilga ${f(c.cash.reduce((a, b) => a + b, 0))} so'm sovrin!</b>\n\nIjaragaOL'da konkurs boshlandi:\n\n🥇 <b>${f(c.cash[0])}</b> so'm\n🥈 <b>${f(c.cash[1])}</b> so'm\n🥉 <b>${f(c.cash[2])}</b> so'm${c.gifts > 0 ? `\n🎁 yana ${c.gifts} kishiga <b>NFT gift</b>, 30 kunga` : ''}\n\nIjara qiling, do'st chaqiring, ball yig'ing.\n⏳ 31-dekabrgacha ulguring!`;
      // Rasmdagi raqamlar qotirilgan: admin sovrinni o'zgartirgan bo'lsa noto'g'ri rasm yuborilmaydi
      const pic = [...c.cash, c.gifts].join() === '130000,70000,50000,10' && /^https:/.test(config.baseUrl);
      const link = svc.referralInfo(req.uid).link, base = { id: `ny${req.uid}`, reply_markup: { inline_keyboard: [[{ text: "🎁 Konkursga qo'shilish", url: link }]] } };
      let id = '';
      if (prepShare) try {
        id = await prepShare(req.uid, pic ? { ...base, type: 'photo', photo_url: config.baseUrl + '/ny-share.jpg', thumbnail_url: config.baseUrl + '/ny-share.jpg', photo_width: 1200, photo_height: 1200, caption: text, parse_mode: 'HTML' }
          : { ...base, type: 'article', title: 'Yangi yil konkursi', input_message_content: { message_text: text, parse_mode: 'HTML' } });
      } catch (e) { console.error('ny share', (e as Error)?.message); }
      return { id, link, text: text.replace(/<[^>]+>/g, '') };
    });
    api.post('/ny/claim', async req => {
      await needSub(req.uid);
      const id = int((req.body as any)?.listing), l = svc.get<{ meta: string }>('SELECT meta FROM listings WHERE id=?', id), rental = svc.claimNyGift(req.uid, id);
      if (l && safeJson(l.meta).marketapp) await maFulfil(rental, l.meta);
      return rental;
    });
    api.get('/new-items', async () => ({ at: svc.setting('ma_new_at', 0), n: svc.setting('ma_new_n', 0), txt: svc.textSetting('ma_new_txt') }));
    api.post('/rentals/:id/device', async req => { // telefon turi: admin ogohlantirishida ko'rinadi
      const id = int((req.params as any).id), dev = String((req.body as any)?.dev);
      if (!['ios', 'android'].includes(dev) || !svc.get('SELECT 1 FROM rentals WHERE id=? AND renter_id=?', id, req.uid)) throw new AppError('Topilmadi', 404);
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_dev_${id}`, dev);
      return { ok: true };
    });
    api.post('/rentals/:id/check', async req => { // username rostdan profiliga o'tdimi: Telegram'ning o'zidan so'raladi
      const r = svc.get<any>("SELECT r.id, r.renter_id, l.title FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=? AND r.renter_id=? AND r.status='active' AND l.kind='username'", int((req.params as any).id), req.uid);
      if (!r) throw new AppError('Topilmadi', 404);
      if (!hub?.online()) return { on: null };
      return { on: await checkUser(svc, r, async name => Number((await hub.push('holder', { username: name }) as { holder: number }).holder)) };
    });
    api.post('/rentals/:id/access', async req => {
      if (!mk) throw new AppError('Avtomatik berish yoqilmagan', 503);
      return mk.pay.access(req.uid, int((req.params as any).id), (req.body ?? {}) as any);
    });

    api.get('/chat', async req => {
      const messages = threadMsgs(req.uid);
      svc.run('UPDATE messages SET read=1 WHERE user_id=? AND from_admin=1 AND read=0', req.uid);
      return { messages, adminOnline: adminOnline(), admin: adminInfo(), ai: !!support?.enabled() };
    });
    api.post('/chat', { bodyLimit: 18 * 1024 * 1024 }, async req => {
      const recent = svc.get<{ n: number }>('SELECT COUNT(*) n FROM messages WHERE user_id=? AND from_admin=0 AND created_at>?', req.uid, Math.floor(Date.now() / 1000) - 60)!.n;
      if (recent >= 20) throw new AppError('Juda tez yozyapsiz, biroz kuting', 429);
      if ((req.body as any)?.data && svc.get<{ n: number }>('SELECT COUNT(*) n FROM messages WHERE user_id=? AND from_admin=0 AND media_url IS NOT NULL AND created_at>?', req.uid, Math.floor(Date.now() / 1000) - 86400)!.n >= 40) throw new AppError("Bugun juda ko'p fayl yubordingiz. Yozib yuboring yoki ertaga urinib ko'ring", 429); // disk to'ldirib qo'yilmasin
      const p = await chatPayload(req.body);
      addMsg(req.uid, false, p); support?.channel(req.uid, false);
      const picId = p.kind === 'image' ? svc.get<{ id: number }>('SELECT MAX(id) id FROM messages WHERE user_id=? AND from_admin=0', req.uid)!.id : 0;
      const toAdmins = () => {
        const u = svc.user(req.uid)!, who = `${u.first_name}${u.username ? ' @' + u.username : ''}`;
        for (const a of config.adminIds) {
          if (p.media && sendMedia && uploadsDir) sendMedia(a, p.kind, join(uploadsDir, p.media.slice('/uploads/'.length)), `💬 ${who}${p.body ? ': ' + p.body : ''}\nJavob: Admin panel → Chat`).catch(() => {});
          else svc.notify(a, `💬 ${who}: ${preview(p)}\nAdmin panel → Chat`);
        }
      };
      const file = p.kind === 'voice' && p.media && uploadsDir ? join(uploadsDir, p.media.slice('/uploads/'.length)) : '';
      if (!support?.enabled() || p.kind === 'video') toAdmins();
      else void (async () => { // javob fonda yoziladi, chat oynasi uni o'zi oladi
        if (picId) {
          const r = await payPhoto(req.uid, String((req.body as any).data), String((req.body as any).mime));
          if (r.seen) support.saw(picId, r.seen);
          if (r.reply && !support.humanNow(req.uid)) return void support.add(req.uid, r.reply, { admin: true });
          if (!r.seen) return toAdmins();
        }
        if (file) {
          const id = svc.get<{ id: number }>('SELECT MAX(id) id FROM messages WHERE user_id=? AND from_admin=0', req.uid)!.id;
          const t = await support.vl.transcribe(readFileSync(file), file.split('/').pop()!, file.endsWith('.webm') ? 'audio/webm' : file.endsWith('.ogg') ? 'audio/ogg' : file.endsWith('.mp3') ? 'audio/mpeg' : 'audio/mp4').catch(() => '');
          if (!t) return toAdmins();
          svc.run('UPDATE messages SET body=? WHERE id=?', t.slice(0, 1000), id);
        }
        if (!(await support.answer(req.uid))) toAdmins();
      })();
      return { messages: threadMsgs(req.uid), adminOnline: adminOnline(), admin: adminInfo(), ai: !!support?.enabled() };
    });

    api.post('/rentals/:id/help', async req => {
      const id = int((req.params as any).id), b = (req.body ?? {}) as any, r = svc.get<any>("SELECT r.id, l.title, l.kind, l.meta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=? AND r.renter_id=? AND r.status IN ('pending','active')", id, req.uid);
      if (!r || !['gift', 'username'].includes(r.kind) || !(safeJson(r.meta).marketapp || safeJson(r.meta).auto)) throw new AppError('Ijara topilmadi', 404);
      if (b.cancel) { svc.run('DELETE FROM place_help WHERE rental_id=?', id); return { help: null }; }
      let ph = String(b.phone ?? '').replace(/[\s()+-]/g, ''); if (/^\d{9}$/.test(ph)) ph = '998' + ph; if (!/^\d{10,15}$/.test(ph)) throw new AppError("Telefon raqam noto'g'ri. Masalan: +998 90 123 45 67");
      const old = svc.get<any>('SELECT 1 FROM place_help WHERE rental_id=?', id);
      svc.run("INSERT INTO place_help(rental_id,user_id,phone,created_at) VALUES(?,?,?,?) ON CONFLICT(rental_id) DO UPDATE SET phone=excluded.phone", id, req.uid, '+' + ph, Math.floor(Date.now() / 1000));
      const u = svc.user(req.uid)!; if (!old) for (const a of config.adminIds) svc.notify(a, `🙋 «Admin qo'yib bersin» so'rovi\n${r.title}, ijara #${id}\nKim: ${u.first_name}${u.username ? ' @' + u.username : ''} (ID ${req.uid})\nAdmin panel → Ijaralar`); // raqam xabarga yozilmaydi, faqat panelda
      return { help: 'new' };
    });
    api.get('/rentals', async req => {
      const mark = (rows: any[]) => rows.map(r => ({ ...r, displayed: svc.setting(`ma_disp_${r.id}`, 0) === 1 || svc.setting(`gift_on_${r.id}`, 0) === 1 || svc.setting(`un_on_${r.id}`, 0) === 1, help: svc.get<{ status: string }>('SELECT status FROM place_help WHERE rental_id=? AND user_id=?', r.id, req.uid)?.status ?? null }));
      return { asRenter: mark(svc.rentalsOf(req.uid, 'renter')), asOwner: svc.rentalsOf(req.uid, 'owner') };
    });
    api.post('/rentals/:id/auto', async req => { const r = svc.setAutoRenew(req.uid, int((req.params as any).id), !!(req.body as any)?.on); return { ok: true, auto_renew: (r as any).auto_renew, ext_days: (r as any).ext_days }; });
    api.post('/rentals/:id/connect', async req => connectRental(req.uid, int((req.params as any).id), String((req.body as any)?.link ?? '')));
    /** Odamlar e'loni: narsa bot hamyonida turadi, uni bot yoki admin topshiradi. Egasi o'zi bosib, mijoz pulini oldindan ololmasin */
    const ownerAct = (req: FastifyRequest, back: boolean) => {
      const id = int((req.params as any).id), r = svc.get<any>('SELECT r.ends_at, r.owner_id, l.meta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', id);
      if (r && r.owner_id === req.uid && !config.adminIds.includes(req.uid)) {
        if (!back && safeJson(r.meta).nft_address) throw new AppError("Bu narsani ijarachiga bot topshiradi", 409);
        if (back && r.ends_at && r.ends_at > Math.floor(Date.now() / 1000)) throw new AppError("Ijara muddati hali tugamagan", 409);
      }
      return id;
    };
    api.post('/rentals/:id/delivered', async req => svc.confirmDelivered(ownerAct(req, false), req.uid));
    api.post('/rentals/:id/returned', async req => svc.confirmReturned(ownerAct(req, true), req.uid));
    api.post('/rentals/:id/cancel', async req => {
      const id = int((req.params as any).id), r = svc.get<any>('SELECT r.renter_id, r.owner_id, l.meta FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', id);
      // Bot shu payt narsaga TON to'layotgan yoki ulayotgan bo'ladi: bekor qilinsa pul ham, narsa ham mijozda qolardi. Bo'lmasa pulni botning o'zi qaytaradi
      if (r && [r.renter_id, r.owner_id].includes(req.uid) && (safeJson(r.meta).marketapp || linking.has(id))) throw new AppError("Bot narsani tayyorlayapti. Chiqmasa, pul balansingizga o'zi qaytadi", 409);
      return svc.cancelRental(id, req.uid);
    });

    api.get('/my/listings', async req => svc.all("SELECT * FROM listings WHERE owner_id=? AND meta NOT LIKE '%\"marketapp\"%' ORDER BY id DESC LIMIT 300", req.uid).map((l: any) => withMeta(l)));
    // Users may list their own items only when the admin has switched "p2p_on" on (default: admins only).
    const canList = (uid: number) => config.adminIds.includes(uid) || (!!ton && svc.textSetting('p2p_on') === '1');
    // Admins add listings by hand; everybody else lists an NFT they have already sent to the bot wallet (see /my/listings/nft).
    api.post('/my/listings', async req => { if (!config.adminIds.includes(req.uid)) throw new AppError("E'lon qo'shish uchun narsani bot hamyoniga yuboring", 403); return svc.saveListing(req.uid, req.body as any); });
    api.get('/my/price-hint', async req => svc.priceHint(String((req.query as any).kind || 'username'), req.uid));
    api.get('/my/deposit', async req => { if (!ton || !canList(req.uid)) throw new AppError("Hozircha e'lon qo'shib bo'lmaydi", 403); return { address: ton.address }; });
    api.post('/my/listings/nft', async req => {
      if (!ton || !canList(req.uid)) throw new AppError("Hozircha e'lon qo'shib bo'lmaydi", 403);
      const b = (req.body ?? {}) as { nft?: string; kind?: string; title?: string; price_per_day?: number; subtitle?: string; deposit?: number };
      const nft = String(b.nft ?? '').trim();
      const info = await ton.nftInfo(nft);
      if (!ton.sameAddress(info.owner)) throw new AppError("Bu NFT hali bot hamyonida emas. Avval uni ko'rsatilgan manzilga yuboring, 1–2 daqiqadan so'ng qayta tekshiring", 409);
      const key = Address.parse(nft).toRawString();
      const dup = svc.all<{ meta: string }>("SELECT meta FROM listings WHERE status!='hidden' OR meta LIKE '%\"nft_address\"%'").some(l => safeJson(l.meta).nft_address === key && !safeJson(l.meta).withdrawn);
      if (dup) throw new AppError("Bu NFT allaqachon e'lon qilingan", 409);
      const kind = String(b.kind ?? 'username');
      const dep = Math.round(Number(b.deposit));
      const boss = config.adminIds.includes(req.uid);
      if (!boss && svc.get<{ n: number }>("SELECT COUNT(*) n FROM listings WHERE owner_id=? AND meta LIKE '%\"review\":true%'", req.uid)!.n >= 3) throw new AppError("Sizda tekshirilayotgan 3 ta e'lon bor. Tasdiqlangach yana qo'shasiz", 429);
      const meta = { ...(boss ? {} : { review: true }), nft_address: key, deposited_by: req.uid, ...(kind === 'username' ? { auto: true } : {}), ...(dep > 0 && dep <= 50_000_000 ? { deposit: dep } : {}) };
      const l = svc.saveListing(req.uid, { kind: kind as any, title: String(b.title || info.name || '').trim(), subtitle: String(b.subtitle ?? ''), price_per_day: Number(b.price_per_day), min_days: 1, max_days: 30, meta: JSON.stringify(meta) } as any);
      if (boss) return l;
      // NFT hamyonda turgani uni kim yuborganini isbotlamaydi: admin tasdiqlamaguncha yashirin
      svc.run("UPDATE listings SET status='hidden' WHERE id=?", l.id);
      try { svc.hooks.listing?.({ ...l, nft: Address.parse(nft).toString() }); } catch { /* ignore */ }
      return { ...l, status: 'hidden', review: true };
    });
    // The owner takes his item back: only while it is not rented. The bot sends the NFT to his TON address.
    api.post('/my/listings/:id/withdraw', async req => {
      if (!ton) throw new AppError('TON yoqilmagan', 503);
      const id = int((req.params as any).id), to = String((req.body as any)?.to ?? '').trim();
      const l = svc.get<any>('SELECT * FROM listings WHERE id=?', id);
      const m = l ? safeJson(l.meta) : {};
      if (!l || l.owner_id !== req.uid || m.deposited_by !== req.uid || !m.nft_address || m.withdrawn) throw new AppError('Topilmadi', 404);
      if (m.review) throw new AppError("E'lon hali tekshirilmoqda", 409);
      if (l.status === 'rented' || svc.get("SELECT 1 FROM rentals WHERE listing_id=? AND status IN ('pending','active','ended')", id)) throw new AppError("Ijarada turgan narsani olib bo'lmaydi. Ijara tugashini kuting");
      try { Address.parse(to); } catch { throw new AppError("TON manzili noto'g'ri"); }
      svc.run("UPDATE listings SET status='hidden', meta=? WHERE id=?", JSON.stringify({ ...m, withdrawn: true }), id);
      try { await ton.transferNft(m.nft_address, to); }
      catch (e) { svc.run('UPDATE listings SET status=?, meta=? WHERE id=?', l.status, l.meta, id); throw e; }
      for (const a of config.adminIds) svc.notify(a, `📤 «${l.title}» egasiga (ID ${req.uid}) qaytarildi.`);
      return { ok: true };
    });
    api.patch('/my/listings/:id', async req => {
      const cur = svc.get<any>('SELECT meta FROM listings WHERE id=?', int((req.params as any).id));
      if (cur && safeJson(cur.meta).withdrawn) throw new AppError("Bu e'lon bekor qilingan", 400);
      if (cur && safeJson(cur.meta).review) throw new AppError("E'lon hali tekshirilmoqda", 409);
      const b = (req.body ?? {}) as any;
      if (config.adminIds.includes(req.uid)) return svc.saveListing(req.uid, b, int((req.params as any).id));
      // Tasdiqlangan e'lonning nomi va rasmi o'zgarmaydi (boshqa narsaga o'xshatib qo'yilmasin); admin yashirganini egasi yoqa olmaydi
      if (cur && b.status === 'active' && safeJson(cur.meta).admin_off) throw new AppError("Bu e'lonni admin yashirgan. Chatda yozing", 403);
      return svc.saveListing(req.uid, { status: b.status, price_per_day: b.price_per_day } as any, int((req.params as any).id));
    });

    api.get('/top', async req => svc.top((req.query as any).period === 'month' ? 'month' : 'week', req.uid));
    const promoFails = new Map<number, { n: number; t: number }>();
    api.post('/promo', async req => {
      const f = promoFails.get(req.uid); const t = Date.now();
      if (f && t - f.t < 3600_000 && f.n >= 8) throw new AppError('Juda ko\'p xato urinish. Bir soatdan keyin urinib ko\'ring', 429);
      try {
        const r = svc.redeemPromo(req.uid, String((req.body as any)?.code ?? ''));
        promoFails.delete(req.uid);
        return r;
      } catch (e) {
        const cur = f && t - f.t < 3600_000 ? f : { n: 0, t };
        promoFails.set(req.uid, { n: cur.n + 1, t: cur.t });
        throw e;
      }
    });
    api.get('/contest', async req => svc.contest(req.uid, undefined, (req.query as any).period === 'month' ? 'month' : 'week'));
    api.get('/referral', async req => svc.referralInfo(req.uid));
    api.get('/ledger', async req => svc.ledger(req.uid));

    api.get('/withdrawals', async req => ({ min: svc.minWithdraw(), can: svc.withdrawable(req.uid), list: svc.all('SELECT id,amount,card,status,created_at FROM withdrawals WHERE user_id=? ORDER BY id DESC LIMIT 20', req.uid) }));
    api.post('/withdraw', async req => {
      const b = req.body as { amount?: number; card?: string; holder?: string };
      return svc.requestWithdraw(req.uid, int(b?.amount), String(b?.card ?? ''), String(b?.holder ?? ''));
    });

    api.get('/topup/ton', async () => tonpay ? tonpay.info() : { on: false });
    api.get('/topup/ton/:id', async req => { if (!tonpay) throw new AppError('Topilmadi', 404); return tonpay.status(req.uid, int((req.params as any).id)); });
    api.post('/topup/ton', async req => { if (!tonpay) throw new AppError("TON bilan to'lov hozir o'chiq", 503); await needSub(req.uid); return tonpay.create(req.uid, Number((req.body as any)?.ton)); });
    /** Chet eldan o'tkazma: bank summani o'z kursida aylantiradi, avto-tekshiruv uni tanimaydi. Mijoz chek yuboradi, admin kartani ko'rib tasdiqlaydi */
    api.post('/topup/claim', { bodyLimit: 6 << 20 }, async req => { const b = (req.body ?? {}) as any; await needSub(req.uid); const rub = Math.max(0, int(b.rub)); return { ok: true, id: await claimPay(req.uid, rub ? Math.round(rub * svc.rubRate()) : int(b.amount), b.mime, b.data, undefined, rub) }; });
    api.post('/topup/:id/cancel', async req => {
      const id = int((req.params as any).id);
      const t = svc.get<any>("SELECT * FROM topups WHERE id=? AND user_id=? AND status='pending'", id, req.uid);
      if (!t) throw new AppError("So'rov topilmadi", 404);
      if (t.provider === 'avtotolov') { if (await at.drop(svc, t, 'bekor (foydalanuvchi)')) return { ok: true, paid: true }; }
      else svc.run("UPDATE topups SET status='rejected', note='bekor (foydalanuvchi)', decided_at=? WHERE id=? AND status='pending'", Math.floor(Date.now() / 1000), id);
      return { ok: true };
    });
    api.get('/stargifts', async req => { if (!sg) return []; const sub = svc.perkOf(req.uid) === 'sub'; return (await sg.list()).map(g => ({ id: g.id, stars: g.stars, emoji: g.emoji, remaining: g.remaining, price: svc.regional(req.uid, sg.price(g.stars, sub)), pro: sub ? 0 : svc.regional(req.uid, sg.price(g.stars, true)), full: sub ? svc.regional(req.uid, sg.price(g.stars, false)) : 0, img: !!g.thumb })); });
    const GIFT_UNK = "Sovg'a yo'lda bo'lishi mumkin, admin tekshiryapti. Kelmasa pul qaytariladi.";
    /** Akkaunt javob bermay qoldi: sovg'a ketgan bo'lishi mumkin. Qayta yuborish ham, pul qaytarish ham admin tekshirguncha yopiq. */
    const giftUnknown = (id: number, e: unknown) => {
      if (!(e as AccError)?.unknown) return false;
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `sgunk_${id}`, '1');
      alertAdmins?.(`⚠️ Sovg'a (buyurtma #${id}): support akkauntdan aniq javob kelmadi, KETGAN bo'lishi mumkin. Akkauntdagi yozishmani tekshiring, keyin admin panelda «Berdim» yoki «Qaytarish» bosing.`);
      return true;
    };
    /** Yuborishdan OLDIN belgi qo'yiladi: javob kelguncha qayta yuborish ham, pul qaytarish ham yopiq (server o'chib qolsa ham) */
    const giftSend = async (uid: number, orderId: number, gid: string) => {
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `sgunk_${orderId}`, '1');
      try { await sg!.send(uid, gid); } catch (e) { if (!(e as AccError)?.unknown) svc.run('DELETE FROM settings WHERE key=?', `sgunk_${orderId}`); throw e; }
      svc.run('DELETE FROM settings WHERE key=?', `sgunk_${orderId}`); // await'siz: darhol decideOrder keladi
    };
    api.post('/stargift/buy', async req => {
      if (!sg) throw new AppError('Sovg\'alar hozir mavjud emas', 503);
      await needSub(req.uid);
      const id = String((req.body as any)?.gift_id ?? '');
      const g = (await sg.list()).find(x => x.id === id);
      if (!g) throw new AppError('Bu sovg\'a hozir mavjud emas', 404);
      if (svc.setting('star_som_auto', 0) && svc.setting('star_som_at', 0) && Date.now() / 1000 - svc.setting('star_som_at', 0) > 1800) throw new AppError("TON kursi olinmadi, birozdan keyin urinib ko'ring", 503);
      const giftPrice = svc.regional(req.uid, sg.price(g.stars, svc.perkOf(req.uid) === 'sub'));
      const giftCost = g.stars * Math.max(1, svc.setting('star_som_auto', 0) || svc.setting('star_som', 200));
      if (Number((req.body as any)?.price) > 0 && giftPrice > Number((req.body as any).price)) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409);
      const o = svc.createDirectOrder(req.uid, `Telegram sovg'a ${g.emoji} (${g.stars}⭐)`, giftPrice, '@' + (svc.user(req.uid)?.username || req.uid));
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `sgid_${o.id}`, id);
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ocost_${o.id}`, String(Math.round(giftCost)));
      svc.proMiss(`o${o.id}`, req.uid, svc.regional(req.uid, sg.price(g.stars, false)) - svc.regional(req.uid, sg.price(g.stars, true)));
      try { await giftSend(req.uid, o.id, id); svc.decideOrder(o.id, true); return { ok: true, id: o.id }; }
      catch (e) {
        // Pulni darhol qaytarmaymiz: buyurtma «kutilmoqda» qoladi, mijoz sozlamani tuzatib qayta urinadi yoki o'zi qaytarib oladi
        const msg = String((e as Error).message || e);
        if (giftUnknown(o.id, e)) return { ok: false, pending: true, id: o.id, reason: GIFT_UNK };
        alertAdmins?.(`⚠️ Sovg'a yuborilmadi (buyurtma #${o.id}, ID ${req.uid}): ${msg.slice(0, 200)}\nBuyurtma kutilmoqda: mijoz qayta urinadi yoki pulni qaytarib oladi. Qo'lda yuborsangiz «Berdim» bosing.`);
        const privacy = /DISALLOWED_STARGIFTS|PEER_ID_INVALID|chat not found|bot was blocked/i.test(msg);
        return { ok: false, pending: true, id: o.id, reason: privacy ? "Telegram sovg'ani qabul qilmadi. Telegram → Sozlamalar → Maxfiylik → Sovg'alar bo'limida sovg'alarni qabul qilishni yoqing, botga /start bosing va «Qayta yuborish» ni bosing." : "Hozir sovg'ani yubora olmadik. Birozdan keyin «Qayta yuborish» ni bosing." };
      }
    });
    const myGiftOrder = (uid: number, id: unknown) => { const o = svc.get<any>("SELECT * FROM orders WHERE id=? AND user_id=? AND status='pending' AND title LIKE 'Telegram sovg%'", Number(id), uid); if (!o) throw new AppError('Buyurtma topilmadi yoki allaqachon hal qilingan', 404); if (svc.textSetting(`sgunk_${o.id}`)) throw new AppError(GIFT_UNK, 409); return o; };
    api.post('/stargift/retry', async req => {
      if (!sg) throw new AppError('Sovg\'alar hozir mavjud emas', 503);
      const o = myGiftOrder(req.uid, (req.body as any)?.id);
      const gid = svc.textSetting(`sgid_${o.id}`); if (!gid) throw new AppError('Sovg\'a topilmadi', 404);
      try { await giftSend(req.uid, o.id, gid); svc.decideOrder(o.id, true); return { ok: true, id: o.id }; }
      catch (e) { if (giftUnknown(o.id, e)) return { ok: false, pending: true, id: o.id, reason: GIFT_UNK }; return { ok: false, pending: true, id: o.id, reason: /DISALLOWED_STARGIFTS/i.test(String((e as Error).message)) ? "Sovg'alar hali ham yopiq. Telegram → Sozlamalar → Maxfiylik → Sovg'alar da yoqing." : "Yuborib bo'lmadi, birozdan keyin yana urinib ko'ring." }; }
    });
    api.post('/stargift/cancel', async req => { const o = myGiftOrder(req.uid, (req.body as any)?.id); svc.decideOrder(o.id, false); return { ok: true }; });
    // ---------- Stars / Premium: Marketapp Fragment API orqali avtomatik ----------
    const fragOn = () => !!mk && !!(svc.textSetting('marketapp_token') || process.env.MARKETAPP_TOKEN);
    const fragKind = (v: unknown): 'stars' | 'premium' => { if (v !== 'stars' && v !== 'premium') throw new AppError("Noto'g'ri tur"); return v; };
    const fragN = (kind: 'stars' | 'premium', v: unknown) => {
      const n = Math.round(Number(v));
      if (kind === 'stars' ? !(n >= 50 && n <= 100000) : ![3, 6, 12].includes(n)) throw new AppError(kind === 'stars' ? "Stars miqdori 50 dan 100 000 gacha bo'lsin" : 'Premium 3, 6 yoki 12 oy');
      return n;
    };
    /** Pro aksiyasi: 50 Stars belgilangan narxda (stars50_pro), haftasiga stars50_week marta. Farq Pro'ning oddiy gift ustamasidan qoplanadi (gift_help).
     *  Tannarx bundan stars50_loss so'mdan ortiq qimmatlashsa, aksiya o'zi to'xtaydi */
    /** Mijozga ko'rinadigan narx (rus tilidagilarga ru_pct ustama bilan) */
    const fragFor = async (uid: number, kind: 'stars' | 'premium', n: number, sub: boolean) => svc.regional(uid, await mk!.pay.fragSom(kind, n, sub));
    const pro50 = (uid: number, n: number, normal: number, cost: number, show = false): number => {
      const base = svc.setting('stars50_pro', 9700), p = svc.regional(uid, base); if (n !== 50 || !(p > 0) || p >= normal || cost - base > svc.setting('stars50_loss', 1500)) return normal;
      if (!show && (svc.perkOf(uid) !== 'sub' || svc.get<{ n: number }>("SELECT COUNT(*) n FROM orders WHERE user_id=? AND meta='pro50' AND status<>'refunded' AND created_at>?", uid, Math.floor(Date.now() / 1000) - 7 * 86400)!.n >= svc.setting('stars50_week', 1))) return normal;
      return p;
    };
    const starsFor = async (uid: number, n: number, show = false) => { const sb = show || svc.perkOf(uid) === 'sub', normal = await fragFor(uid, 'stars', n, sb); return n === 50 && sb ? pro50(uid, n, normal, await mk!.pay.fragCost('stars', n), show) : normal; };
    api.get('/fragment/catalog', async req => {
      if (!fragOn()) return { enabled: false };
      const sb = svc.perkOf(req.uid) === 'sub';
      const packs = [50, 100, 250, 500, 1000, 2500];
      const [st, pr] = await Promise.all([Promise.allSettled(packs.map(n => starsFor(req.uid, n))), Promise.allSettled([3, 6, 12].map(n => fragFor(req.uid, 'premium', n, sb)))]);
      // Obunachiga oddiy narx (chizib ko'rsatiladi), obunasizga Pro narxi (qancha tejashi ko'rsatiladi)
      const noPro = svc.setting('hide_pro', 0) === 1, [stf, prf] = sb ? await Promise.all([Promise.allSettled(packs.map(n => fragFor(req.uid, 'stars', n, false))), Promise.allSettled([3, 6, 12].map(n => fragFor(req.uid, 'premium', n, false)))]) : noPro ? [[], []] : await Promise.all([Promise.allSettled(packs.map(n => starsFor(req.uid, n, true))), Promise.allSettled([3, 6, 12].map(n => fragFor(req.uid, 'premium', n, true)))]);
      const pf = (x: any, price: number) => sb ? { full: x?.value as number } : { pro: x?.value > 0 && x.value < price ? x.value as number : 0 };
      const stars = packs.map((n, i) => ({ n, price: (st[i] as any).value as number, ...pf(stf[i], (st[i] as any).value) })).filter((_, i) => st[i].status === 'fulfilled');
      const premium = [3, 6, 12].map((m, i) => ({ months: m, price: (pr[i] as any).value as number, ...pf(prf[i], (pr[i] as any).value) })).filter((_, i) => pr[i].status === 'fulfilled');
      const p50 = sb || !stars.some(x => x.n === 50) || svc.setting('hide_pro', 0) === 1 ? 0 : await starsFor(req.uid, 50, true).catch(() => 0);
      return { enabled: stars.length + premium.length > 0, stars, premium, pro50: p50, week: svc.setting('stars50_week', 1), promo: sb && stars.some(x => x.n === 50 && x.price === svc.regional(req.uid, svc.setting('stars50_pro', 9700))) };
    });
    api.get('/fragment/price', async req => { const q = req.query as any, kind = fragKind(q.kind); const n = fragN(kind, q.n); const sub = svc.perkOf(req.uid) === 'sub', price = kind === 'stars' ? await starsFor(req.uid, n) : await fragFor(req.uid, kind, n, sub), other = svc.setting('hide_pro', 0) === 1 ? 0 : sub ? await fragFor(req.uid, kind, n, false) : kind === 'stars' ? await starsFor(req.uid, n, true) : await fragFor(req.uid, kind, n, true); return { price, pro: !sub && other < price ? other : 0, full: sub && other > price ? other : 0 }; });
    api.get('/fragment/recipient', async req => { const q = req.query as any, u = String(q.u ?? ''); if (!fragOn() || !/^@?[A-Za-z0-9_]{4,32}$/.test(u)) return null; return mk!.pay.fragRecipient(fragKind(q.kind), u); });
    api.post('/fragment/order', async req => { await needSub(req.uid); return doFrag(req.uid, req.body ?? {}); });
    async function doFrag(uid: number, b: any) {
      if (!fragOn()) throw new AppError('Xizmat hozir mavjud emas', 503);
      const kind = fragKind(b.kind), n = fragN(kind, b.n), target = String(b.target ?? '').trim();
      if (!/^@?[A-Za-z0-9_]{4,32}$/.test(target)) throw new AppError('Telegram username kiriting (masalan @ism)');
      const who = await mk!.pay.fragRecipient(kind, target);
      if (!who) throw new AppError("Bu username Telegram'da topilmadi");
      if (who.premium) throw new AppError("Bu foydalanuvchida Premium allaqachon bor");
      const normal = await fragFor(uid, kind, n, svc.perkOf(uid) === 'sub'), now50 = kind === 'stars' && n === 50 ? await mk!.pay.fragCost(kind, n, true) : 0;
      const price = now50 ? pro50(uid, n, normal, now50) : normal, promo = price < normal; // shu yerdan buyurtma yaratilguncha await yo'q: limitni ikki marta ishlatib bo'lmaydi
      if (Number(b.price) > 0 && price > Number(b.price)) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409);
      const title = kind === 'stars' ? `${n} Stars` : `Premium ${n} oy`;
      const o = svc.createDirectOrder(uid, title, price, '@' + target.replace(/^@/, ''));
      if (promo) svc.run("UPDATE orders SET meta='pro50' WHERE id=?", o.id);
      if (svc.perkOf(uid) === 'sub') await fragFor(uid, kind, n, false).then(v => svc.proMiss(`o${o.id}`, uid, v - price), () => {});
      else await (kind === 'stars' ? starsFor(uid, n, true) : fragFor(uid, kind, n, true)).then(v => svc.proMiss(`o${o.id}`, uid, price - v), () => {});
      const manual = (why: string) => { try { svc.hooks.order?.(o); } catch { /* ignore */ } alertAdmins?.(why); return { ok: true, status: 'pending', order: o.id }; };
      if (mk!.pay.dry()) return manual(`🧪 SINOV: buyurtma #${o.id} (${title} → ${o.target}) avtomatik bajarilmadi: hamyon seed'i yo'q yoki dry-run yoqilgan. Qo'lda bering.`);
      try {
        // Narx o'zgargan bo'lsa zarar ko'rmaslik uchun: eng yangi tannarx mijoz to'lagan puldan oshsa — bajarmaymiz, pul qaytadi
        const cost = await mk!.pay.fragCost(kind, n, true);
        if (promo ? cost - o.price > svc.setting('stars50_loss', 1500) : cost > o.price) throw new AppError(`Narx o'zgardi (tannarx ${Math.round(cost)} so'm)`);
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ocost_${o.id}`, String(Math.round(cost)));
        const w = mk!.watch;
        await mk!.pay.fragBuy(kind, target, n, w && ((d, nano) => w.begin(o.id, d, nano)));
        if (w) { w.sent(o.id); return { ok: true, status: 'sent', order: o.id }; } // zanjirda ko'ringach «bajarildi» bo'ladi
        svc.decideOrder(o.id, true);
        return { ok: true, status: 'done', order: o.id };
      } catch (e: any) {
        const msg = String(e?.message || e).slice(0, 200);
        if (e?.sent && mk!.watch) { mk!.watch.sent(o.id); return { ok: true, status: 'sent', order: o.id }; } // ketgan-ketmaganini zanjir aytadi
        mk!.watch?.drop(o.id);
        if (e?.sent) return manual(`⚠️ Buyurtma #${o.id} (${title} → ${o.target}): tranzaksiya yuborilishida xato (${msg}). Pul KETGAN bo'lishi mumkin: Marketapp tarixini tekshiring, keyin buyurtmani tasdiqlang yoki qaytaring.`);
        svc.decideOrder(o.id, false);
        alertAdmins?.(`⚠️ Buyurtma #${o.id} (${title} → ${o.target}) bajarilmadi: ${msg}\nMijozga pul qaytarildi.`);
        throw new AppError("Hozir bajarib bo'lmadi, pul qaytarildi. Birozdan keyin urinib ko'ring", 503);
      }
    }
    // Avtomatik narx bor joyda qo'lda yozilgan (eskirgan) Stars/Premium narxi ko'rinmaydi ham, sotilmaydi ham
    const stale = (p: any) => fragOn() && (p?.kind === 'stars' || (p?.kind === 'premium' && [3, 6, 12].includes(Number(/\d+/.exec(String(p.title))?.[0]))));
    api.get('/products', async () => svc.products().filter(p => !stale(p)));
    // ---------- Telegram akkaunt uchun raqamlar (SMSPool) ----------
    api.get('/ton', async req => tonSell ? tonSell.info(req.uid) : { on: false });
    api.get('/ton/:id', async req => { if (!tonSell) throw new AppError('Topilmadi', 404); return tonSell.one(req.uid, int((req.params as any).id)); });
    api.post('/ton', async req => { if (!tonSell) throw new AppError('Xizmat hozir mavjud emas', 503); await needSub(req.uid); return tonSell.order(req.uid, (req.body ?? {}) as any); });
    api.get('/numbers', async req => sp ? sp.info(req.uid, (req.query as any)?.app ? int((req.query as any).app) : undefined) : { on: false, items: [], mine: [], limit: 0, left: 0 });
    api.get('/numbers/apps', async req => sp ? sp.apps(String((req.query as any)?.q ?? '')) : { total: 0, items: [], any: null });
    api.get('/numbers/:id', async req => { if (!sp) throw new AppError('Topilmadi', 404); return sp.status(req.uid, int((req.params as any).id)); });
    api.post('/numbers/buy', async req => { if (!sp) throw new AppError("Raqam sotish o'chirilgan", 503); const b = (req.body ?? {}) as any; return sp.buy(req.uid, int(b.cid), int(b.price), b.app ? int(b.app) : undefined); });
    api.post('/numbers/:id/cancel', async req => { if (!sp) throw new AppError('Topilmadi', 404); return sp.stop(req.uid, int((req.params as any).id)); });
    api.get('/donat/again', async req => svc.donatAgain(req.uid));
    api.get('/donat', async req => svc.donatCatalog(false, req.uid));
    const srvCache = new Map<number, { at: number; v: Record<string, string> }>();
    api.get('/donat/servers', async req => {
      const p = svc.get<any>('SELECT offer_id FROM donat_packs WHERE id=? AND active=1', int((req.query as any).pack));
      if (!p?.offer_id || !gd?.enabled()) return {};
      const c = srvCache.get(p.offer_id); if (c && Date.now() - c.at < 600_000) return c.v;
      try { const v = await gd.servers(p.offer_id); srvCache.set(p.offer_id, { at: Date.now(), v: v && typeof v === 'object' ? v : {} }); return srvCache.get(p.offer_id)!.v; } catch { return {}; }
    });
    api.post('/donat/order', async req => doDonat(req.uid, req.body ?? {}));
    async function doDonat(me: number, b: any) {
      const packId = int(b.pack), uid = String(b.uid || '').trim(), server = String(b.server || '').trim();
      const p = svc.get<any>('SELECT * FROM donat_packs WHERE id=? AND active=1', packId);
      if (!p?.offer_id || !gd?.enabled()) return svc.donatOrder(me, packId, uid, server, true, int(b.price));   // admin topshiradigan paket
      // 1) o'yin ID'sini oldindan tekshiramiz (xato bo'lsa pul yechilmaydi)
      if (p.needs_user !== 0) try { const c = await gd.check(p.offer_id, uid, server); if (!c.ok) throw new AppError("O'yin ID topilmadi yoki noto'g'ri. Tekshirib qayta kiriting"); } catch (e) { if (e instanceof AppError) throw e; /* tekshirib bo'lmadi: yakuniy tekshiruv buyurtmada */ }
      const o = svc.donatOrder(me, packId, uid, server, false), tx = `ijara-${o.id}`;
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `gdo_${o.id}`, tx);
      const refund = (why: string) => { try { svc.decideOrder(o.id, false); } catch { /* allaqachon */ } svc.run('DELETE FROM settings WHERE key=?', `gdo_${o.id}`); alertAdmins?.(`⚠️ Donat #${o.id} (${o.title} → ${o.target}) bajarilmadi: ${why}\nMijozga pul qaytarildi.`); };
      const manual = (why: string) => { try { svc.hooks.order?.(o); } catch { /* ignore */ } alertAdmins?.(why); return { ok: true, status: 'pending', order: o.id }; };
      try {
        const q = await gd.findOne(p.offer_id);
        if (!q.inStock) { svc.donatCost(p.offer_id, q.price, q.currency, false); refund('omborda yo\'q'); throw new AppError("Bu paket hozir mavjud emas, pul qaytarildi", 409); }
        svc.donatCost(p.offer_id, q.price, q.currency, true);
        if (svc.donatCostSom(q.price, q.currency) > o.price) { refund(`narx o'zgardi (tannarx ${svc.donatCostSom(q.price, q.currency)} so'm)`); throw new AppError("Narx o'zgardi, pul qaytarildi. Qayta urinib ko'ring", 409); }
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ocost_${o.id}`, String(Math.round(svc.donatCostSom(q.price, q.currency))));
        const bal = await gd.balance().catch(() => null);
        if (bal && !bal.isPostpaid && bal.currency?.code === q.currency && bal.balance < q.price) return manual(`⚠️ GamesDrop balansi yetmaydi (${bal.balance} ${q.currency}). Donat #${o.id} (${o.title} → ${o.target}) qo'lda kutmoqda. Balansni to'ldiring, keyin «Berdim» bosing.`);
        const r = await gd.createOrder({ offerId: p.offer_id, price: q.price, transactionId: tx, productOfferId: q.productOfferId, gameUserId: p.needs_user === 0 ? undefined : uid, gameServerId: server || undefined });
        if (gdDone(r.status)) { gdDeliverKey(svc, o.id, r.key); svc.decideOrder(o.id, true); svc.run('DELETE FROM settings WHERE key=?', `gdo_${o.id}`); return { ok: true, status: 'done', order: o.id }; }
        if (gdFail(r.status)) { refund(`GamesDrop: ${r.status}`); throw new AppError("Hozir bajarib bo'lmadi, pul qaytarildi. Birozdan keyin urinib ko'ring", 503); }
        return { ok: true, status: 'pending', order: o.id }; // SUBMITTED/PROCESSING: orqa fonda tekshiriladi
      } catch (e: any) {
        if (e instanceof AppError) throw e;
        if (e instanceof GdError && e.unknown) return manual(`⚠️ Donat #${o.id} (${o.title} → ${o.target}): GamesDrop javobi noaniq (${e.message}). Pul KETGAN bo'lishi mumkin. Bot o'zi holatni tekshiradi; 30 daqiqada hal bo'lmasa qo'lda ko'ring.`);
        refund(String(e?.message || e).slice(0, 160));
        throw new AppError("Hozir bajarib bo'lmadi, pul qaytarildi. Birozdan keyin urinib ko'ring", 503);
      }
    }
    api.get('/lookup', async req => {
      const u = String((req.query as any)?.u ?? '').replace(/^@/, '').trim().toLowerCase();
      if (u.length < 4) return null;
      const r = svc.all('SELECT first_name, username, photo_url FROM users WHERE lower(username)=? LIMIT 1', u)[0] as any;
      return r ? { name: r.first_name, username: r.username, photo_url: r.photo_url } : null;
    });
    api.get('/vpn', async req => vpn.catalog(req.uid));
    api.post('/vpn/buy', async req => { const b = (req.body ?? {}) as any; await needSub(req.uid); return vpn.buy(req.uid, String(b.plan ?? ''), int(b.price), int(b.renew)); });
    const bundle = makeBundle(svc, { run: { rent: doRent, frag: doFrag, donat: doDonat, vpn: (uid, b) => vpn.buy(uid, String(b.plan), int(b.price)) }, vpnPlans: uid => { const c = vpn.catalog(uid); return c.on ? c.plans : []; }, pay: mk?.pay, fragOn,
      fragPrice: (uid, kind, n) => { n = fragN(kind, n); return kind === 'stars' ? starsFor(uid, n) : fragFor(uid, kind, n, svc.perkOf(uid) === 'sub'); }, alert: alertAdmins,
      checkId: async (p, id, server) => { if (!p.offer_id || !gd?.enabled() || p.needs_user === 0) return; let c; try { c = await gd.check(p.offer_id, id, server); } catch { return; } if (!c.ok) throw new AppError("O'yin ID topilmadi yoki noto'g'ri. Tekshirib qayta kiriting"); } });
    api.post('/bundle/quote', async req => bundle.quote(req.uid, (req.body as any)?.items));
    api.post('/bundle', async req => { await needSub(req.uid); const b = (req.body ?? {}) as any; return bundle.buy(req.uid, b.items, int(b.total)); });
    api.get('/my/orders', async req => svc.all('SELECT * FROM orders WHERE user_id=? ORDER BY id DESC LIMIT 30', req.uid));
    api.post('/order', async req => { await needSub(req.uid); const b = req.body as any; if (stale(svc.products().find(p => p.id === int(b?.product_id)))) throw new AppError("Narx o'zgardi. Oynani yopib, qayta oching", 409); return svc.createOrder(req.uid, int(b?.product_id), String(b?.target ?? '')); });
    api.get('/topup/open', async req => {
      if (!at.enabled()) return null;
      const nowS = Math.floor(Date.now() / 1000);
      const o = svc.get<any>("SELECT * FROM topups WHERE user_id=? AND provider='avtotolov' AND status='pending' AND created_at>? ORDER BY id DESC LIMIT 1", req.uid, nowS - 330);
      const m = o && /card:([^;]*)/.exec(o.note || '');
      if (!o || !m || !m[1]) return null;
      return { ...o, tail: 0, payUrl: null, expires_at: Number(/exp:(\d+)/.exec(o.note || '')?.[1]) || null, card: { number: m[1], holder: '' }, reused: true };
    });
    api.post('/topup', async req => {
      const b = req.body as { amount?: number };
      await needSub(req.uid);
      if (at.enabled()) {
        const want = int(b?.amount), nowS = Math.floor(Date.now() / 1000);
        // Foydalanuvchida bitta ochiq to'lov bo'ladi: bir xil summa bo'lsa o'shani qaytaramiz, boshqa summa bo'lsa eskisi bekor qilinadi.
        const open = svc.all<any>("SELECT * FROM topups WHERE user_id=? AND provider='avtotolov' AND status='pending' AND created_at>? ORDER BY id DESC", req.uid, nowS - 330);
        const parse = (n: string) => ({ inv: /inv:([^;\s]+)/.exec(n)?.[1], card: /card:([^;]*)/.exec(n)?.[1] || '', exp: Number(/exp:(\d+)/.exec(n)?.[1]) || null, base: Number(/base:(\d+)/.exec(n)?.[1]) || 0 });
        for (const o of open) {
          const m = parse(o.note || '');
          if (m.card) return { ...o, amount: o.amount, tail: 0, payUrl: null, expires_at: m.exp, card: { number: m.card, holder: '' }, reused: true, other: m.base !== want ? m.base : undefined };
          await at.drop(svc, o, "bekor (yangi so'rov)");
        }
        const t = svc.requestTopup(req.uid, want, 'avtotolov');
        try {
          const inv = await at.create(t.amount, String(t.id));
          svc.run('UPDATE topups SET amount=?, note=? WHERE id=?', inv.amount, `inv:${inv.id};card:${inv.card};exp:${inv.expires_at ?? ''};base:${want}`, t.id);
          return { ...t, amount: inv.amount, tail: 0, payUrl: null, expires_at: inv.expires_at, card: { number: inv.card, holder: '' } };
        } catch (e) {
          svc.run("UPDATE topups SET status='rejected', note='xato', decided_at=? WHERE id=?", nowS, t.id);
          throw e;
        }
      }
      if (!process.env.MANUAL_TOPUP) throw new AppError('Avto-to\'lov hozir sozlanmagan. Keyinroq urinib ko\'ring', 503);
      const t = svc.requestTopup(req.uid, int(b?.amount));
      const p = providers[t.provider];
      const payUrl = p ? (await p.createInvoice(t.id, t.amount, req.uid)).payUrl : null;
      const card = { number: svc.textSetting('card_number'), holder: svc.textSetting('card_holder') };
      return { ...t, payUrl, card: card.number ? card : null };
    });
  }, { prefix: '/api' });

  // ---------- Admin ----------
  const eq = (a: string, b: string) => { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && timingSafeEqual(x, y); };

  // Avto-to'lov tizimi webhooki: X-Signature = HMAC-SHA256(xom tana, KALIT)
  app.register(async s => {
    s.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => { (req as any).rawBody = body; try { done(null, JSON.parse(String(body))); } catch (e) { done(e as Error); } });
    s.post('/api/pay/avtotolov', async (req, reply) => {
      const raw = String((req as any).rawBody ?? '');
      if (!at.verify(raw, String(req.headers['x-signature'] ?? ''))) return reply.code(403).send({ error: 'imzo noto\'g\'ri' });
      const b: any = req.body ?? {};
      if (!at.isPaid(b.event ?? b.status)) return { ok: true, ignored: true };
      const ok = at.settle(svc, Number(b.order_id), Number(b.amount));
      if (!ok) { // pul to'langan, lekin qo'shilmadi: jim o'tib ketmasin
        const id = Number(b.order_id), t = svc.get<any>("SELECT user_id,status FROM topups WHERE id=? AND provider='avtotolov'", id);
        if (t?.status !== 'approved') alertAdmins?.(`⚠️ Avto-to'lov ${Number(b.amount) || '?'} so'mni tasdiqladi, lekin balansga qo'shilmadi: ${t ? `To'ldirish #${id} (ID ${t.user_id}) rad etilgan yoki boshqa yo'l bilan qo'shilgan` : `bizda #${String(b.order_id ?? '').slice(0, 20)} so'rovi yo'q`}. Kartani ko'rib, kerak bo'lsa balansga o'zingiz qo'shing.`);
      }
      return { ok: true, credited: ok };
    });
  });
  // Avto-to'lov: telefondan kelgan bank SMS'i shu manzilga yuboriladi (iPhone «Shortcuts» / Android «SMS forwarder»)
  const smsKey = () => { let k = svc.textSetting('sms_secret'); if (!k) { k = randomBytes(16).toString('hex'); svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'sms_secret', k); } return k; };
  app.addContentTypeParser('text/plain', { parseAs: 'string' }, (_r, body, done) => done(null, { text: body }));
  const art = makeGameArt();
  app.get('/r/:id/:uid/:sig', async (req, reply) => { const p = req.params as any, to = adsell?.visit(int(p.id), int(p.uid), String(p.sig)); return to ? reply.header('cache-control', 'no-store').redirect(to, 302) : reply.code(404).send({ error: 'Topilmadi' }); });
  app.get('/api/game-art/:slug', async (req, reply) => {
    const slug = String((req.params as any).slug); if (!art.has(slug)) return reply.code(404).send();
    const r = await art.get(slug);
    if (!r) return reply.header('Cache-Control', 'no-store').redirect(`/svc/game/${slug}.svg`);
    return reply.header('Cache-Control', 'public, max-age=604800').type(r.type).send(r.buf);
  });
  app.get('/api/stargift-img/:id', async (req, reply) => {
    const r = sg ? await sg.img(String((req.params as any).id).slice(0, 40)).catch(() => null) : null;
    if (!r) return reply.code(404).send();
    return reply.header('Cache-Control', 'public, max-age=86400').type(r.type).send(r.buf);
  });
  // VPN bot shu yerga yozadi: qaysi karta to'lovini o'zi olgani yoki «tirikman» ({ping:true})
  app.post('/api/card-used', async (req, reply) => {
    if (vpn.key().length < 24 || !eq(String(req.headers['x-api-key'] ?? ''), vpn.key())) return reply.code(401).send({ ok: false, error: "kalit noto'g'ri" });
    const b: any = req.body ?? {}; if (b.ping) { receipts.seenNow(); return { ok: true }; }
    const id = String(b.id ?? '').slice(0, 80), amount = Number(b.amount), at = Number(b.at);
    if (!id || !Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(at)) return reply.code(400).send({ ok: false, error: 'id, amount (butun so\'m) va at (unix sekund) kerak' });
    receipts.used('vpn:' + id, amount, at); return { ok: true };
  });
  app.post('/api/sms/:key', async (req, reply) => {
    if (!eq(String((req.params as any).key), smsKey())) return reply.code(404).send({ error: 'Topilmadi' });
    const b: any = req.body ?? {};
    const text = String(b.text ?? b.message ?? b.body ?? '').slice(0, 2000);
    if (!text.trim()) return { ok: false, reason: 'empty' };
    const h = createHash('sha256').update(text).digest('hex').slice(0, 24);
    const was = svc.setting(`sms_seen_${h}`, 0), ago = Date.now() / 1000 - was;
    if (was && ago < 86400) { if (ago > 600 && smsIncoming(text) !== null) svc.cashiers().forEach(a => svc.notify(a, `💳 Aynan bir xil bank SMS'i qayta keldi, pul qo'shilmadi. Yangi to'lov bo'lsa, qo'lda tasdiqlang.`)); return { ok: true, duplicate: true }; }
    svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `sms_seen_${h}`, String(Math.floor(Date.now() / 1000)));
    const amount = smsIncoming(text);
    if (amount === null) return { ok: true, matched: false, reason: 'not-incoming' };
    const t = svc.get<{ id: number }>("SELECT id FROM topups WHERE status='pending' AND provider='manual' AND amount=? AND created_at>=? ORDER BY id DESC LIMIT 1", amount, Math.floor(Date.now() / 1000) - 3600);
    if (!t) { svc.cashiers().forEach(a => svc.notify(a, `💳 SMS keldi: ${amount} so'm, lekin mos to'ldirish so'rovi topilmadi. Qo'lda tekshiring.`)); return { ok: true, matched: false, amount }; }
    svc.decideTopup(t.id, true);
    return { ok: true, matched: true, topup: t.id, amount };
  });

  let loginCode: { code: string; exp: number; left: number } | null = null;
  /** Token parolga bog'langan: parol almashsa, eski kirishlar o'zi o'chadi */
  const passMark = () => createHash('sha256').update(config.sessionSecret + '|' + config.adminPassword).digest('hex').slice(0, 16);
  app.post('/api/admin/login', async (req, reply) => {
    if (limited(req.ip)) return reply.code(429).send({ error: 'Ko\'p urinish. Keyinroq urinib ko\'ring' });
    const pw = String((req.body as any)?.password ?? '');
    if (!config.adminPassword || !eq(pw, config.adminPassword)) return reply.code(401).send({ error: 'Parol noto\'g\'ri' });
    // Parol o'zi yetmaydi: egasining Telegram'iga kelgan bir martalik kod ham kerak
    if (alertAdmins && !config.devMode && config.adminIds.length && process.env.ADMIN_2FA !== '0') {
      const code = String((req.body as any)?.code ?? '').trim();
      if (!code) {
        if (!loginCode || loginCode.left <= 0 || loginCode.exp < Date.now() + 60_000) loginCode = { code: String(randomInt(100000, 1000000)), exp: Date.now() + 5 * 60_000, left: 5 };
        for (const a of config.adminIds) svc.notify(a, `🔐 Admin panelga kirish kodi: ${loginCode.code}\n5 daqiqa ishlaydi. Siz kirmayotgan bo'lsangiz, parolingizni kimdir biladi: uni darhol almashtiring va kodni hech kimga bermang.`);
        return { need: 'code' };
      }
      if (!loginCode || loginCode.exp < Date.now() || loginCode.left-- <= 0 || !eq(code, loginCode.code)) return reply.code(401).send({ error: "Kod noto'g'ri yoki eskirgan" });
      loginCode = null;
      for (const a of config.adminIds) svc.notify(a, `✅ Admin panelga yangi qurilmadan kirildi. Siz bo'lmasangiz, parolni darhol almashtiring.`);
    }
    return { token: signToken({ admin: true, pv: passMark() }, config.sessionSecret, 30 * 24 * 3600) };
  });

  app.register(async adm => {
    adm.addHook('preHandler', async (req, reply) => {
      const tok = String(req.headers.authorization || '').replace(/^Bearer /, '');
      const t = verifyToken(tok, config.sessionSecret);
      if (!t?.admin || t.pv !== passMark()) return reply.code(401).send({ error: 'Kirish kerak' });
      touchAdmin();
    });
    const q = (req: FastifyRequest) => req.query as Record<string, string>;

    adm.get('/chat', async () => svc.all(`SELECT u.id, u.first_name, u.username, u.photo_url, m.kind, m.body, m.from_admin, m.ai, m.created_at, EXISTS(SELECT 1 FROM settings s WHERE s.key='acall_'||u.id) AS calling,
        (SELECT COUNT(*) FROM messages x WHERE x.user_id=u.id AND x.from_admin=0 AND x.read=0) AS unread
      FROM users u JOIN messages m ON m.id=(SELECT MAX(id) FROM messages WHERE user_id=u.id) ORDER BY m.id DESC LIMIT 100`));
    adm.get('/chat/:uid', async req => {
      const uid = int((req.params as any).uid);
      const messages = threadMsgs(uid);
      svc.run('UPDATE messages SET read=1 WHERE user_id=? AND from_admin=0 AND read=0', uid);
      return { messages, adminOnline: true };
    });
    adm.post('/chat/:uid', { bodyLimit: 18 * 1024 * 1024 }, async req => {
      const uid = int((req.params as any).uid);
      if (!svc.user(uid)) throw new AppError('Foydalanuvchi topilmadi', 404);
      const p = await chatPayload(req.body);
      addMsg(uid, true, p);
      support?.adminReplied(uid);
      if (p.media && sendMedia && uploadsDir) sendMedia(uid, p.kind, join(uploadsDir, p.media.slice('/uploads/'.length)), `💬 Admin${p.body ? ': ' + p.body : ''}\nJavob: ilova → Chat`).catch(() => {});
      else if (support) support.deliver(uid, p.body); else svc.notify(uid, `💬 Admin javob berdi: ${preview(p)}\nIlovani oching → Chat`);
      return { messages: threadMsgs(uid), adminOnline: true };
    });
    adm.get('/stats', async () => ({ ...svc.stats(), unreadChat: svc.get<{ n: number }>('SELECT COUNT(DISTINCT user_id) n FROM messages WHERE from_admin=0 AND read=0')!.n }));
    adm.get('/users', async req => {
      const s = `%${String(q(req).search || '').trim().replace(/^@/, '')}%`;
      const sort = String(q(req).sort || 'new'), order = sort === 'active' ? 'u.last_seen DESC' : sort === 'spent' ? 'spent DESC' : sort === 'balance' ? 'u.balance DESC' : sort === 'debt' ? 'u.balance ASC' : 'u.created_at DESC';
      return svc.all(`SELECT u.*, (u.sub_until>${Math.floor(Date.now() / 1000)}) AS pro, (SELECT COUNT(*) FROM rentals r WHERE r.renter_id=u.id AND r.status!='cancelled') + (SELECT COUNT(*) FROM orders o WHERE o.user_id=u.id AND o.status IN ('done','pending')) AS cnt, (SELECT COALESCE(SUM(total),0) FROM rentals r WHERE r.renter_id=u.id AND r.status!='cancelled') + (SELECT COALESCE(SUM(price),0) FROM orders o WHERE o.user_id=u.id AND o.status IN ('done','pending')) AS spent FROM users u WHERE u.first_name LIKE ? OR u.username LIKE ? OR CAST(u.id AS TEXT) LIKE ? ORDER BY ${order} LIMIT 300`, s, s, s);
    });
    adm.get('/user-stats', async () => svc.userStats());
    adm.post('/users/:id/gift', async req => {
      const b = req.body as { type?: string; amount?: number };
      return svc.giveGift(int((req.params as any).id), String(b?.type ?? ''), int(b?.amount));
    });
    adm.get('/sales', async req => svc.sales(Math.min(3650, Math.max(0, Number(q(req).days) || 0))));
    adm.get('/avtotolov', async () => { const k = svc.textSetting('avtotolov_key'); return { enabled: at.enabled(), tail: (k || process.env.AVTOTOLOV_KEY || '').slice(-4), fromPanel: !!k }; });
    adm.post('/avtotolov/key', async req => {
      const k = String((req.body as any)?.key ?? '').trim();
      if (k && !/^[\w.-]{16,128}$/.test(k)) throw new AppError('Kalit noto\'g\'ri ko\'rinadi (16–128 belgi, probel yo\'q)');
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'avtotolov_key', k);
      return { ok: true };
    });
    // ---- AI yordamchi ----
    adm.get('/ai', async () => {
      const [at0, ...err] = svc.textSetting('ai_err').split('|');
      const day = Math.floor((Date.now() / 1000 + 5 * 3600) / 86400), [d, c] = svc.textSetting('aiuse_all').split('|').map(Number);
      return { hasKey: !!support?.vl.enabled(), tail: support?.vl.tail() ?? '', on: svc.setting('ai_on', 1), voice: svc.setting('ai_voice', 1), voiceId: svc.textSetting('ai_voice_id'), extra: svc.textSetting('ai_extra'), slang: slang(svc).join(', '), kb: kbList(svc), watch: svc.setting('ai_watch', 1), act: svc.setting('ai_act', 1), cust: svc.setting('ua_cust', 1), chek: svc.setting('chek_auto', 1), chekMax: svc.setting('chek_auto_max', 300_000), cardAt: receipts.last(), chekOther: svc.setting('chek_other', 1), chekSafe: receipts.safe(), lat: svc.textSetting('ai_lat'), llmUrl: svc.textSetting('llm_url'), llmModel: svc.textSetting('llm_model'), llmTail: svc.textSetting('llm_key').slice(-4), acc: hub?.info() ?? { online: false }, accGift: svc.setting('ua_gift', 1), accRing: svc.setting('ua_ring', 1), mem: svc.all('SELECT id,text FROM ai_mem ORDER BY id'), groups: groups?.list() ?? [], adPosts: groups?.posts() ?? [], adText: svc.textSetting('ad_text'), adGap: svc.setting('ad_gap', 60), canChat: !!support?.vl.canChat(), today: d === day ? c : 0, err: Number(at0) > Date.now() / 1000 - 86400 ? err.join('|') : '' };
    });
    adm.get('/ai/voices', async () => support ? support.vl.voices('uz').catch((e: Error) => { throw new AppError(e.message, 502); }) : []);
    adm.post('/ai', async req => {
      const b = (req.body ?? {}) as any, put = (k: string, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
      if (b.key !== undefined) { const k = String(b.key).trim(); if (k && !/^[\w.-]{16,200}$/.test(k)) throw new AppError("Kalit noto'g'ri ko'rinadi"); put('vl_key', k); put('ai_err', ''); }
      if (b.llmUrl !== undefined) {
        const u = String(b.llmUrl).trim(), k = String(b.llmKey ?? '').trim(), m = String(b.llmModel ?? '').trim();
        if (u) {
          if (!/^https:\/\/[^\s]+$/.test(u) || !m) throw new AppError('Manzil https:// bilan boshlansin va model nomi yozilsin');
          const key = k || (u === svc.textSetting('llm_url') ? svc.textSetting('llm_key') : ''); if (!key) throw new AppError('API kalitni kiriting');
          // Saqlashdan oldin haqiqatan ishlashini tekshiramiz
          try { await support!.vl.other({ url: u, key, model: m }, [{ role: 'system', content: 'Qisqa javob ber.' }, { role: 'user', content: 'Salom' }]); } catch (e) { throw new AppError('Bu AI ishlamadi: ' + (e as Error).message, 502); }
          put('llm_key', key);
        } else put('llm_key', '');
        put('llm_url', u); put('llm_model', m);
      }
      if (b.slang !== undefined) { const r = setSlang(svc, words(String(b.slang).slice(0, 30_000))); if (r.bad.length) throw new AppError(`Qolganlari saqlandi. Bular qo'shilmadi (og'ir haqorat): ${r.bad.join(', ')}`); }
      if (b.kbDel !== undefined) svc.run('DELETE FROM ai_kb WHERE id=?', int(b.kbDel));
      if (b.kbQ !== undefined) { const q = String(b.kbQ).trim().slice(0, 200), a = String(b.kbA ?? '').trim().slice(0, 800); if (q.length < 2 || a.length < 2) throw new AppError('Savol va javobni yozing'); try { kbAdd(svc, q, a); } catch (e) { throw new AppError((e as Error).message); } }
      if (b.memDel !== undefined) svc.run('DELETE FROM ai_mem WHERE id=?', int(b.memDel));
      if (b.group !== undefined) groups?.setAds(Number(b.group), !!b.ads);
      if (b.adPostsClear) groups?.setPosts([]);
      if (b.adText !== undefined) put('ad_text', String(b.adText).trim().slice(0, 2000));
      if (b.adGap !== undefined) put('ad_gap', String(Math.min(1440, Math.max(5, int(b.adGap) || 60))));
      if (b.act !== undefined) put('ai_act', b.act ? '1' : '0');
      if (b.watch !== undefined) put('ai_watch', b.watch ? '1' : '0');
      if (b.accGift !== undefined) put('ua_gift', b.accGift ? '1' : '0');
      if (b.cust !== undefined) put('ua_cust', b.cust ? '1' : '0');
      if (b.chekOther !== undefined) put('chek_other', b.chekOther ? '1' : '0');
      if (b.chek !== undefined) put('chek_auto', b.chek ? '1' : '0');
      if (b.chekMax !== undefined) put('chek_auto_max', String(Math.max(0, Math.min(5_000_000, int(b.chekMax)))));
      if (b.accRing !== undefined) put('ua_ring', b.accRing ? '1' : '0');
      if (b.on !== undefined) put('ai_on', b.on ? '1' : '0');
      if (b.voice !== undefined) put('ai_voice', b.voice ? '1' : '0');
      if (b.voiceId !== undefined) put('ai_voice_id', String(b.voiceId).replace(/[^\w-]/g, '').slice(0, 80));
      if (b.extra !== undefined) put('ai_extra', String(b.extra).slice(0, 4000));
      return { ok: true };
    });
    adm.post('/ai/models', async req => {
      const b = (req.body ?? {}) as any, u = String(b.llmUrl ?? '').trim(), typed = String(b.llmKey ?? '').trim();
      // Saqlangan kalit faqat o'zi saqlangan manzilga yuboriladi
      const k = typed || (u === svc.textSetting('llm_url') ? svc.textSetting('llm_key') : '');
      if (!/^https:\/\/[^\s]+$/.test(u) || !k) throw new AppError('Avval manzil va kalitni yozing');
      try { return { models: await support!.vl.models(u, k) }; } catch (e) { throw new AppError((e as Error).message, 502); }
    });
    adm.post('/ai/call', async () => { if (!hub?.online()) throw new AppError('Support akkaunt ulanmagan'); try { await callOwner(hub, config.adminIds[0]); return { ok: true }; } catch (e) { throw new AppError("Qo'ng'iroq bo'lmadi: " + (e as Error).message, 502); } });
    adm.post('/ai/test', async req => {
      if (!support?.vl.canChat()) throw new AppError('Avval API kalitni saqlang');
      try { return { text: await support.test(String((req.body as any)?.q || 'Salom, gift qanday olaman?').slice(0, 500)) }; } catch (e) { throw new AppError((e as Error).message, 502); }
    });
    adm.get('/sms-info', async () => ({ path: `/api/sms/${smsKey()}` }));
    adm.get('/analytics', async () => svc.analytics());
    /** Username'i yo'q odam: bot adminga bosiladigan ismini yuboradi, bosilsa Telegram profili ochiladi */
    adm.post('/users/:id/profile', async req => {
      const id = int((req.params as any).id), u = svc.user(id); if (!u) throw new AppError('Foydalanuvchi topilmadi', 404);
      if (!sendProfile) throw new AppError('Bot ulanmagan', 503);
      try { return await sendProfile(id); } catch { throw new AppError("Bot xabar yubora olmadi. Botda /start bosganingizni tekshiring", 502); }
    });
    adm.get('/users/:id', async req => svc.userCard(int((req.params as any).id)));
    // Reset statistics & payments: needs a one-time code that is sent to the admins in Telegram (shown in the reply only in DEV).
    // Keeps users, listings, banners, settings and the TON wallet; zeroes balances and wipes rentals, ledger and top-ups.
    let resetCode: { code: string; exp: number; left: number } | null = null;
    adm.post('/reset/request', async () => {
      const code = String(randomInt(100000, 1000000));
      resetCode = { code, exp: Date.now() + 5 * 60_000, left: 5 };
      for (const id of config.adminIds) svc.notify(id, `🔐 Statistika va to'lovlarni 0 ga tushirish kodi: ${code}\n5 daqiqa amal qiladi. Siz so'ramagan bo'lsangiz, e'tibor bermang.`);
      return { sent: config.adminIds.length, ...(config.devMode ? { code } : {}) };
    });
    adm.post('/reset/confirm', async req => {
      const code = String((req.body as any)?.code ?? '').trim();
      if (!resetCode || resetCode.exp < Date.now() || resetCode.left-- <= 0 || code !== resetCode.code) throw new AppError('Kod noto\'g\'ri yoki eskirgan');
      resetCode = null;
      try { const f = join(dirname(config.dbFile), `backup-before-reset-${Date.now()}.db`); svc.run('VACUUM INTO ?', f); } catch (e) { throw new AppError('Zaxira nusxa olinmadi, tozalash bekor qilindi'); }
      svc.reset((req.body as any)?.keepBalances === true, (req.body as any)?.keepActive !== false);
      return { ok: true };
    });

    // Broadcast through the bot: sequential (Telegram rate limits), one at a time; "test" sends to the admins only.
    adm.post('/broadcast', async req => {
      const b = req.body as { text?: string; audience?: string; test?: boolean };
      const text = String(b?.text ?? '').trim();
      if (text.length < 2 || text.length > 3500) throw new AppError("Matn 2–3500 belgi bo'lishi kerak");
      const aud = b?.audience === 'renters' || b?.audience === 'owners' ? b.audience : 'all';
      const ids = b?.test ? [...config.adminIds] : svc.audience(aud);
      cast(ids, text, !b?.test);
      return { queued: ids.length };
    });
    adm.post('/users/:id/balance', async req => {
      const b = req.body as { amount?: number; note?: string };
      return svc.adjustBalance(int((req.params as any).id), int(b?.amount), String(b?.note ?? '').slice(0, 100));
    });
    adm.post('/users/:id/ban', async req => {
      const id = int((req.params as any).id);
      svc.run('UPDATE users SET banned=? WHERE id=?', (req.body as any)?.banned ? 1 : 0, id);
      return svc.user(id);
    });

    adm.get('/listings', async () => svc.all('SELECT l.*, u.first_name AS owner_name FROM listings l JOIN users u ON u.id=l.owner_id ORDER BY (l.meta LIKE \'%"marketapp"%\'), l.id DESC LIMIT 1500'));
    const imgOk = (v: unknown) => v === null || v === '' || (typeof v === 'string' && v.length < 500 && (/^\/uploads\/[a-f0-9]+\.(jpg|png|webp)$/.test(v) || /^https:\/\/[^\s"'<>]+$/.test(v)));
    // meta (fill colour / NFT link) is built server-side from validated fields
    const applyMeta = (meta: Record<string, any>, b: any) => {
      if (b?.color !== undefined) { if (/^#[0-9a-fA-F]{6}$/.test(b.color)) meta.color = b.color; else delete meta.color; }
      if (b?.nft_url !== undefined) { if (b.nft_url && !/^https:\/\/[^\s"'<>]{1,300}$/.test(b.nft_url)) throw new AppError('NFT havolasi noto\'g\'ri'); if (b.nft_url) meta.nft_url = b.nft_url; else delete meta.nft_url; }
      if (b?.test_minutes !== undefined) { const n = Math.floor(Number(b.test_minutes)); if (n >= 1 && n <= 1440) meta.test_minutes = n; else delete meta.test_minutes; }
      if (b?.auto !== undefined) { if (b.auto) meta.auto = true; else delete meta.auto; }
      if (b?.deposit !== undefined) { const n = Math.round(Number(b.deposit)); if (n > 0 && n <= 50_000_000) meta.deposit = n; else delete meta.deposit; }
      for (const k of ['model', 'backdrop', 'symbol'] as const) { if (b?.[k] !== undefined) { const v = String(b[k]).trim().slice(0, 40); if (v) meta[k] = v; else delete meta[k]; } }
      return meta;
    };
    adm.post('/listings', async req => {
      const b = req.body as any;
      const owner = int(b?.owner_id) || config.adminIds[0];
      if (owner && !svc.user(owner) && config.adminIds.includes(owner)) svc.upsertUser({ id: owner, first_name: 'Admin' });
      if (!owner || !svc.user(owner)) throw new AppError('Egasi (Telegram id) topilmadi: u botga kamida bir marta kirgan bo\'lishi kerak');
      if (b?.image_url !== undefined && !imgOk(b.image_url)) throw new AppError('Rasm havolasi noto\'g\'ri');
      return svc.saveListing(owner, { ...b, image_url: b?.image_url || null, meta: JSON.stringify(applyMeta({}, b)) });
    });
    adm.post('/listings/:id/hide', async req => {
      const id = int((req.params as any).id), hide = (req.body as any)?.hidden !== false;
      const l = svc.get<any>('SELECT status, meta FROM listings WHERE id=?', id);
      if (!l) throw new AppError('Topilmadi', 404);
      if (l.status === 'rented') throw new AppError('Ijarada turgan e\'lonni yashirib bo\'lmaydi');
      const m = safeJson(l.meta);
      if (!hide && m.withdrawn) throw new AppError("Bu narsa egasiga qaytarilgan yoki rad etilgan, bozorga chiqarib bo'lmaydi", 409);
      if (!hide && m.review) throw new AppError("Avval e'lonni tasdiqlang (bot xabaridagi tugma)", 409);
      if (!hide && m.marketapp?.gone) throw new AppError("Bu narsa Marketapp'da hozir yo'q. Qaytsa, o'zi chiqadi", 409);
      if (hide) m.admin_off = 1; else delete m.admin_off;
      svc.run('UPDATE listings SET status=?, meta=? WHERE id=?', hide ? 'hidden' : 'active', JSON.stringify(m), id);
      return { ok: true };
    });


    // ---- image upload (client sends a downscaled data URL)
    adm.post('/upload', { bodyLimit: 6 * 1024 * 1024 }, async req => {
      if (!uploadsDir) throw new AppError('Yuklash o\'chirilgan');
      const m = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String((req.body as any)?.data ?? ''));
      if (!m) throw new AppError('Rasm formati noto\'g\'ri (JPG, PNG yoki WEBP)');
      const buf = Buffer.from(m[2], 'base64');
      if (buf.length < 100 || buf.length > 4 * 1024 * 1024) throw new AppError('Rasm hajmi 4 MB dan oshmasin');
      const ok = (m[1] === 'jpeg' && buf[0] === 0xff && buf[1] === 0xd8) || (m[1] === 'png' && buf.subarray(1, 4).toString() === 'PNG') || (m[1] === 'webp' && buf.subarray(0, 4).toString() === 'RIFF' && buf.subarray(8, 12).toString() === 'WEBP');
      if (!ok) throw new AppError('Rasm buzilgan yoki formati mos emas');
      mkdirSync(uploadsDir, { recursive: true });
      const name = randomBytes(12).toString('hex') + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]);
      writeFileSync(join(uploadsDir, name), buf);
      return { url: '/uploads/' + name };
    });

    // ---- banners
    const COLORS = ['blue', 'violet', 'pink', 'gold', 'green'], LINKS = ['', 'all', 'username', 'number', 'gift', 'other'];
    const bannerData = (b: any) => {
      const title = String(b?.title ?? '').trim().slice(0, 60), subtitle = String(b?.subtitle ?? '').trim().slice(0, 100);
      const color = COLORS.includes(b?.color) ? b.color : 'blue', link = LINKS.includes(b?.link_kind) ? b.link_kind : '';
      if (b?.image_url !== undefined && !imgOk(b.image_url)) throw new AppError('Rasm havolasi noto\'g\'ri');
      const image = b?.image_url ? String(b.image_url) : null;
      if (!title && !image) throw new AppError('Sarlavha yoki rasm kerak');
      return { title, subtitle, color, link, image, active: b?.active === false || b?.active === 0 ? 0 : 1 };
    };
    adm.get('/banners', async () => svc.all('SELECT * FROM banners ORDER BY sort, id'));
    adm.post('/banners', async req => {
      const d = bannerData(req.body);
      if ((svc.get<{ c: number }>('SELECT COUNT(*) c FROM banners')?.c ?? 0) >= 4) throw new AppError('Eng ko\'pi bilan 4 ta banner');
      const next = (svc.get<{ m: number | null }>('SELECT MAX(sort) AS m FROM banners')?.m ?? 0) + 1;
      const r = svc.run('INSERT INTO banners(title,subtitle,image_url,color,link_kind,sort,active,created_at) VALUES(?,?,?,?,?,?,?,?)', d.title, d.subtitle, d.image, d.color, d.link, next, d.active, Math.floor(Date.now() / 1000));
      return svc.get('SELECT * FROM banners WHERE id=?', Number(r.lastInsertRowid));
    });
    adm.post('/banners/:id', async req => {
      const id = int((req.params as any).id);
      if (!svc.get('SELECT id FROM banners WHERE id=?', id)) throw new AppError('Topilmadi', 404);
      const d = bannerData(req.body);
      svc.run('UPDATE banners SET title=?,subtitle=?,image_url=?,color=?,link_kind=?,active=? WHERE id=?', d.title, d.subtitle, d.image, d.color, d.link, d.active, id);
      return svc.get('SELECT * FROM banners WHERE id=?', id);
    });
    adm.post('/banners/:id/move', async req => {
      const id = int((req.params as any).id), dir = (req.body as any)?.dir === 'up' ? -1 : 1;
      const rows = svc.all<{ id: number }>('SELECT id FROM banners ORDER BY sort, id'), i = rows.findIndex(r => r.id === id), j = i + dir;
      if (i < 0 || j < 0 || j >= rows.length) return { ok: true };
      [rows[i], rows[j]] = [rows[j], rows[i]];
      rows.forEach((r, k) => svc.run('UPDATE banners SET sort=? WHERE id=?', k + 1, r.id));
      return { ok: true };
    });
    adm.post('/banners/:id/delete', async req => { svc.run('DELETE FROM banners WHERE id=?', int((req.params as any).id)); return { ok: true }; });

    // ---- listings: edit / delete / bulk
    adm.post('/listings/:id', async req => {
      const id = int((req.params as any).id), b = req.body as any;
      const l = svc.get<any>('SELECT * FROM listings WHERE id=?', id);
      if (!l) throw new AppError('Topilmadi', 404);
      if (b?.image_url !== undefined && !imgOk(b.image_url)) throw new AppError('Rasm havolasi noto\'g\'ri');
      const meta = applyMeta(safeJson(l.meta), b);
      if (meta.discount && !meta.marketapp && Number(b?.price_per_day) >= 1 && Math.round(Number(b.price_per_day)) !== l.price_per_day) { delete meta.discount; delete meta.base; } // yangi narx yozildi: eski chegirma tugaydi
      svc.saveListing(l.owner_id, { ...b, min_days: b?.min_days ?? l.min_days, max_days: b?.max_days ?? l.max_days, image_url: b?.image_url === '' ? null : b?.image_url, status: undefined }, id);
      if (b?.image_url === '') svc.run('UPDATE listings SET image_url=NULL WHERE id=?', id);
      svc.run('UPDATE listings SET meta=? WHERE id=?', JSON.stringify(meta), id);
      return svc.get('SELECT * FROM listings WHERE id=?', id);
    });
    adm.post('/listings/:id/delete', async req => {
      const id = int((req.params as any).id);
      if (svc.get('SELECT id FROM rentals WHERE listing_id=? LIMIT 1', id)) throw new AppError('Ijara tarixi bor: o\'chirish o\'rniga yashiring');
      svc.run('DELETE FROM listings WHERE id=?', id);
      return { ok: true };
    });
    adm.post('/listings/bulk', async req => {
      const b = req.body as any, owner = int(b?.owner_id) || config.adminIds[0];
      if (owner && !svc.user(owner) && config.adminIds.includes(owner)) svc.upsertUser({ id: owner, first_name: 'Admin' });
      if (!owner || !svc.user(owner)) throw new AppError('Egasi topilmadi: u botga kamida bir marta kirgan bo\'lishi kerak');
      const out = { added: 0, errors: [] as string[] };
      for (const raw of String(b?.lines ?? '').split('\n').slice(0, 300)) {
        const line = raw.trim(); if (!line) continue;
        const m = /^(.+?)[\s|,;:=-]+([\d\s.]+)$/.exec(line), price = m ? Number(m[2].replace(/[\s.]/g, '')) : NaN;
        if (!m || !(price >= 1)) { out.errors.push(`${line} — narx topilmadi`); continue; }
        try { svc.saveListing(owner, { kind: b?.kind, title: m[1].trim(), price_per_day: price, min_days: int(b?.min_days, 1), max_days: int(b?.max_days, 30), subtitle: String(b?.subtitle ?? '') }); out.added++; }
        catch (e: any) { out.errors.push(`${line} — ${e.message}`); }
      }
      return out;
    });

    adm.post('/rentals/restore', async req => svc.restoreRentals(String((req.body as any)?.text ?? '')));
    adm.get('/rentals', async req => {
      const st = q(req).status;
      return svc.all(`SELECT r.*, l.title, l.kind lkind, l.meta lmeta, a.first_name AS renter_name, o.first_name AS owner_name FROM rentals r
        JOIN listings l ON l.id=r.listing_id JOIN users a ON a.id=r.renter_id JOIN users o ON o.id=r.owner_id
        ${st ? 'WHERE r.status=?' : ''} ORDER BY r.id DESC LIMIT 300`, ...(st ? [st] : []));
    });
    adm.post('/rentals/:id/delivered', async req => svc.confirmDelivered(int((req.params as any).id), 'admin'));
    adm.post('/rentals/:id/returned', async req => svc.confirmReturned(int((req.params as any).id), 'admin'));
    adm.post('/rentals/:id/forfeit-deposit', async req => svc.forfeitDeposit(int((req.params as any).id), 'admin'));
    adm.post('/rentals/:id/cancel', async req => svc.cancelRental(int((req.params as any).id), 'admin', '(admin)'));
    // Marketapp gift/username/raqam ulanishini mijoz o'rniga admin qo'lda qayta tekshiradi/qo'zg'atadi (diagnostika uchun).
    adm.post('/rentals/:id/ma-access', async req => {
      if (!mk) throw new AppError('Avtomatik berish yoqilmagan', 503);
      const id = int((req.params as any).id);
      const r = svc.get<{ renter_id: number }>('SELECT renter_id FROM rentals WHERE id=?', id);
      if (!r) throw new AppError('Ijara topilmadi', 404);
      try { return await mk.pay.access(r.renter_id, id, { display: true }); }
      catch (e: any) { return { ok: false, reason: String(e?.message || e).slice(0, 200) }; }
    });

    adm.get('/topups', async req => {
      const st = q(req).status;
      const rows = svc.all<any>(`SELECT t.*, u.first_name, u.username FROM topups t JOIN users u ON u.id=t.user_id ${st ? 'WHERE t.status=?' : ''} ORDER BY t.id DESC LIMIT 300`, ...(st ? [st] : []));
      // Admin (yoki AI) qo'lda qo'shgan pul ham shu ro'yxatda ko'rinadi
      const own = st && st !== 'approved' ? [] : svc.all<any>("SELECT 'A'||l.id id, l.user_id, l.amount, 'admin' provider, 'approved' status, l.note, l.created_at, u.first_name, u.username FROM ledger l JOIN users u ON u.id=l.user_id WHERE l.kind='admin_adjust' AND l.amount>0 ORDER BY l.id DESC LIMIT 100");
      return [...rows, ...own].sort((a, b) => b.created_at - a.created_at).slice(0, 300);
    });
    const tonRate = () => tonRateFn();
    adm.get('/gift-calc', async req => {
      const b = q(req); const rate = await tonRate();
      const ton = Math.max(0, Number(b.ton) || 0), day = Math.max(0, int(b.day)), occ = Math.min(100, Math.max(1, int(b.occ, 50)));
      const cost = Math.round(ton * rate), per = svc.split(day).owner, perDay = Math.round(per * occ / 100);
      return { rate: Math.round(rate), cost, ownerPerRent: per, perDayAvg: perDay, breakEvenDays: perDay > 0 && cost > 0 ? Math.ceil(cost / perDay) : null, monthly: perDay * 30 };
    });
    const tokenOf = () => svc.textSetting('marketapp_token') || process.env.MARKETAPP_TOKEN || '';
    const marketapp = makeMarketapp(tokenOf);
    adm.get('/marketapp', async req => {
      const b = q(req); const kind = (['gifts', 'usernames', 'numbers'].includes(b.kind) ? b.kind : 'gifts') as RentKind;
      if (!marketapp.enabled) return { enabled: false, items: [], cursor: null, rate: 0 };
      const [page, rate] = await Promise.all([marketapp.list(kind, { cursor: b.cursor || undefined, limit: 30, sort_by: b.sort_by || undefined }), tonRate()]);
      const items = page.items.map(i => {
        const ton = Number(i.price_per_day) / 1e9;
        return { nft_address: i.nft_address, name: i.nft_name, ton_per_day: ton, som_per_day: Math.round(ton * rate), min_days: Math.ceil(i.min_duration / 86400), max_days: Math.floor(i.max_duration / 86400), attrs: (i.attributes || []).slice(0, 4).map(a => `${a.trait_type ?? ''}: ${a.value ?? ''}`) };
      }).sort((a, b) => a.ton_per_day - b.ton_per_day);
      return { enabled: true, items, cursor: page.cursor, rate: Math.round(rate) };
    });
    adm.post('/listings/:id/hot', async req => {
      const id = int((req.params as any).id), l = svc.get<{ meta: string }>('SELECT meta FROM listings WHERE id=?', id);
      if (!l) throw new AppError('Topilmadi', 404);
      const m = safeJson(l.meta); if (m.hot) delete m.hot; else m.hot = 1;
      svc.run('UPDATE listings SET meta=? WHERE id=?', JSON.stringify(m), id);
      return { hot: !!m.hot };
    });
    adm.post('/listings/:id/discount', async req => svc.setDiscount(int((req.params as any).id), Math.round(Number((req.body as any)?.pct))));
    adm.post('/marketapp/token', async req => {
      const t = String((req.body as any)?.token ?? '').trim();
      if (t && !/^[\w.-]{16,200}$/.test(t)) throw new AppError("Token noto'g'ri ko'rinadi");
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'marketapp_token', t);
      return { ok: true };
    });
    // Diagnostika: Marketapp'ning xom javoblari (ijaralar va Telegram ulanish holati)
    adm.get('/marketapp/debug', async req => {
      if (!mk) throw new AppError('Marketapp yoqilmagan', 503);
      const cid = String(q(req).customer_id || '').replace(/\D/g, '');
      const out: any = {};
      try { out.my_rented = await mk.pay.raw('/v1/rent/my-rented/'); } catch (e: any) { out.my_rented_error = e.message; }
      if (cid) { try { out.tg_status = await mk.pay.raw(`/v1/rent/tg/status/?customer_id=${cid}`); } catch (e: any) { out.tg_status_error = e.message; } }
      return out;
    });
    adm.post('/marketapp/sync', async () => { if (!mk) throw new AppError('Marketapp yoqilmagan', 503); return mk.sync.sync(); });
    adm.get('/fragment/overview', async () => {
      if (!mk || !tokenOf()) return { enabled: false };
      const mu = { stars: mk.pay.fragPct('stars'), premium: mk.pay.fragPct('premium') };
      const rows = await Promise.all([['stars', 50], ['stars', 100], ['stars', 500], ['stars', 1000], ['premium', 3], ['premium', 6], ['premium', 12]].map(async ([k, n]) => {
        try { const cost = await mk.pay.fragCost(k as any, n as number, true), price = await mk.pay.fragSom(k as any, n as number); return { label: k === 'stars' ? `${n} Stars` : `Premium ${n} oy`, cost: Math.round(cost), price, profit: Math.round(price - cost) }; } catch { return null; }
      }));
      return { enabled: true, markup: mu, items: rows.filter(Boolean), dry: mk.pay.dry() };
    });
    adm.get('/botstars', async () => ({ balance: sg ? await sg.balance() : null, enabled: !!sg?.enabled() }));
    adm.post('/botstars/invoice', async req => {
      const n = Math.round(Number((req.body as any)?.stars)), to = config.adminIds[0];
      if (!sg?.enabled() || !to) throw new AppError('Bot yoki admin ID sozlanmagan', 503);
      if (!(n >= 1 && n <= 100000)) throw new AppError("Stars soni noto'g'ri");
      try { await sg.invoice(to, n); } catch (e: any) { throw new AppError(`Invoys yuborilmadi: ${String(e?.message || e).slice(0, 120)}. Avval botga /start bosing`, 502); }
      return { ok: true };
    });
    adm.get('/marketapp/status', async () => ({ wallet: mk ? await mk.pay.address() : null, enabled: !!mk && marketapp.enabled, tokenTail: tokenOf().slice(-4), tokenFromPanel: !!svc.textSetting('marketapp_token'), dryRun: mk?.pay.dry() ?? true, markup: svc.setting('marketapp_markup', 25), notifyUsers: svc.setting('marketapp_notify_users', 0) === 1, lastAdded: { at: svc.setting('ma_new_at', 0), n: svc.setting('ma_new_n', 0) }, listed: svc.get<{ n: number }>("SELECT COUNT(*) n FROM listings WHERE status='active' AND meta LIKE '%\"marketapp\"%'")!.n }));
    adm.get('/promos', async () => svc.all('SELECT * FROM promo_codes ORDER BY id DESC LIMIT 300'));
    adm.post('/promos', async req => {
      const b = (req.body ?? {}) as any;
      return svc.createPromo({ code: b.code, amount: int(b.amount), max_uses: int(b.max_uses), per_user: int(b.per_user, 1), user_id: int(b.user_id) || null, expires_at: int(b.expires_at) || null, note: b.note });
    });
    adm.post('/promos/:id/toggle', async req => { svc.run('UPDATE promo_codes SET active=1-active WHERE id=?', int((req.params as any).id)); return { ok: true }; });
    adm.get('/withdrawals', async req => {
      const st = q(req).status;
      return svc.all(`SELECT w.*, u.first_name, u.username FROM withdrawals w JOIN users u ON u.id=w.user_id ${st ? 'WHERE w.status=?' : ''} ORDER BY w.id DESC LIMIT 300`, ...(st ? [st] : []));
    });
    adm.post('/withdrawals/:id/paid', async req => svc.decideWithdraw(int((req.params as any).id), true));
    adm.post('/withdrawals/:id/reject', async req => svc.decideWithdraw(int((req.params as any).id), false));
    adm.post('/topups/:id/approve', async req => svc.decideTopup(int((req.params as any).id), true, int((req.body as any)?.got, 0)));
    adm.post('/topups/:id/reject', async req => svc.decideTopup(int((req.params as any).id), false));

    // ---- TON wallet (automatic connect)
    adm.get('/ton', async () => {
      if (!ton) return { enabled: false };
      await ton.ready;
      return {
        enabled: true, address: ton.address, balance: await ton.balance(), sessions: ton.active(), boxes: ton.boxes(), unameAuto: svc.setting('uname_auto', 1) === 1,
        autosign: svc.textSetting('ton_autosign') === '1', whitelist: svc.textSetting('ton_whitelist').split(/[\s,]+/).filter(Boolean),
        log: svc.all("SELECT t.*, l.title listing_title, r.renter_id, u.first_name renter_name, u.username renter_username FROM ton_log t LEFT JOIN rentals r ON r.id=t.rental_id LEFT JOIN listings l ON l.id=r.listing_id LEFT JOIN users u ON u.id=r.renter_id ORDER BY t.id DESC LIMIT 60"),
      };
    });
    // Backup words: re-enter the admin password; never logged.
    adm.post('/ton/words', async req => {
      if (!ton) throw new AppError('TON yoqilmagan', 503);
      if (limited(req.ip)) throw new AppError('Ko\'p urinish. Keyinroq urinib ko\'ring', 429);
      if (!config.adminPassword || !eq(String((req.body as any)?.password ?? ''), config.adminPassword)) throw new AppError('Parol noto\'g\'ri', 401);
      return { words: await ton.words() };
    });
    // New wallet: only when the old one is verifiably empty and the admin confirmed there are no NFTs in it.
    adm.post('/ton/reset', async req => {
      if (!ton) throw new AppError('TON yoqilmagan', 503);
      if (limited(req.ip)) throw new AppError('Ko\'p urinish. Keyinroq urinib ko\'ring', 429);
      const b = req.body as { password?: string; confirmEmpty?: boolean };
      if (!config.adminPassword || !eq(String(b?.password ?? ''), config.adminPassword)) throw new AppError('Parol noto\'g\'ri', 401);
      if (!b.confirmEmpty) throw new AppError('Hamyonda username/NFT yo\'qligini tasdiqlang');
      if (ton.boxes().length) throw new AppError("Himoya qutilarida username bor. Avval ularni «Username/NFT chiqarish» bilan oling");
      const bal = await ton.balance();
      if (bal === null) throw new AppError('Balansni tekshirib bo\'lmadi. Keyinroq urinib ko\'ring');
      if (bal > 0.05) throw new AppError(`Hamyonda ${bal} TON bor. Avval uni chiqarib oling`);
      if (ton.active() > 0) throw new AppError('Faol ulanishlar bor');
      await ton.reset();
      return { address: ton.address };
    });
    // Withdraw the whole TON balance to an address (TON only; NFTs are moved from a wallet app).
    adm.post('/ton/withdraw', async req => {
      if (!ton) throw new AppError('TON yoqilmagan', 503);
      if (limited(req.ip)) throw new AppError('Ko\'p urinish. Keyinroq urinib ko\'ring', 429);
      const b = req.body as { password?: string; to?: string };
      if (!config.adminPassword || !eq(String(b?.password ?? ''), config.adminPassword)) throw new AppError('Parol noto\'g\'ri', 401);
      if (ton.active() > 0) throw new AppError('Faol ulanishlar bor');
      await ton.withdrawAll(String(b?.to ?? '').trim());
      return { ok: true };
    });
    adm.post('/ton/nft', async req => {
      if (!ton) throw new AppError('TON yoqilmagan', 503);
      if (limited(req.ip)) throw new AppError('Ko\'p urinish. Keyinroq urinib ko\'ring', 429);
      const b = req.body as { password?: string; nft?: string; to?: string };
      if (!config.adminPassword || !eq(String(b?.password ?? ''), config.adminPassword)) throw new AppError('Parol noto\'g\'ri', 401);
      if (ton.active() > 0) throw new AppError('Faol ulanishlar bor');
      await ton.transferNft(String(b?.nft ?? '').trim(), String(b?.to ?? '').trim());
      return { ok: true };
    });
    adm.post('/ton/log/clear', async () => { if (!ton) throw new AppError('TON yoqilmagan', 503); ton.clearLog(); return { ok: true }; });
    adm.post('/ton/settings', async req => {
      const b = req.body as { autosign?: boolean; unameAuto?: boolean; allow?: string; remove?: string };
      const cur = svc.textSetting('ton_whitelist').split(/[\s,]+/).filter(Boolean);
      const norm = (a: string) => { try { return Address.parse(a).toString(); } catch { throw new AppError('Manzil noto\'g\'ri'); } };
      let wl = cur;
      if (b.allow) { const a = norm(b.allow); if (!wl.includes(a)) wl = [...wl, a]; }
      if (b.remove) wl = wl.filter(x => x !== b.remove);
      const put = (k: string, v: string) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
      put('ton_whitelist', wl.join(','));
      if (b.autosign !== undefined) put('ton_autosign', b.autosign ? '1' : '0');
      if (b.unameAuto !== undefined) put('uname_auto', b.unameAuto ? '1' : '0');
      return { ok: true };
    });

    const TEXT_KEYS = ['card_number', 'card_holder', 'cashier_ids', 'required_channels', 'p2p_on', 'admin_name', 'admin_avatar', 'streak_gift_link', 'streak_number_title'];
    const allSettings = () => ({ ...svc.fees(), gameOn: svc.setting('game_on', 1), adOn: svc.setting('ad_on', 1), adBotSom: svc.setting('ad_bot_som', 50), adBannerSom: svc.setting('ad_banner_som', 15000), bundleOn: svc.setting('bundle_on', 1), bundle2: svc.setting('bundle_2', 20), bundle3: svc.setting('bundle_3', 30), bundle4: svc.setting('bundle_4', 40), rubSom: svc.setting('rub_som', 110), tonBuyAdd: svc.setting('ton_buy_add', 0), tonNow: Math.round(lastTonRate()), tonUsed: Math.round(costRate(svc, lastTonRate())), tonPay: svc.setting('ton_pay', 1), tonPayPct: svc.setting('ton_pay_pct', 2), ...(() => { const c = svc.nyCfg(); return { nyOn: c.on ? 1 : 0, nyP1: c.cash[0], nyP2: c.cash[1], nyP3: c.cash[2], nyGifts: c.gifts, nyMin1: c.mins[0], nyMin2: c.mins[1], nyMin3: c.mins[2], nyJoin: c.join, nyJoinMax: c.joinMax, nyMinGift: c.minGift, nyGiftMax: c.giftMax, nyStarsPct: c.starsPct, nyFriend: c.friend, nyFriendMin: c.friendMin }; })(), prizePool: svc.prizeCfg().pool, prizeWinners: svc.prizeCfg().winners, prizeMin: svc.prizeCfg().min, prizePoolMonth: svc.prizeCfg('month').pool, prizeWinnersMonth: svc.prizeCfg('month').winners, prizeMinMonth: svc.prizeCfg('month').min, marketappFee: svc.setting('marketapp_fee', 0), subPrice: svc.setting('sub_price', 15000), subPromoPrice: svc.setting('sub_promo_price', 0), subPromoUntil: svc.setting('sub_promo_until', 0), laterOn: svc.setting('later_on', 1), laterPct: svc.setting('later_pct', 10), laterMinRentals: svc.setting('later_min_rentals', 2), laterStep: svc.setting('later_step', 5000), laterMax: svc.setting('later_max', 30000), laterGraceDays: svc.setting('later_grace_days', 14), hideSp: svc.setting('hide_sp', 0), hidePro: svc.setting('hide_pro', 0), loanOn: svc.setting('loan_on', 1), loanLtv: svc.setting('loan_ltv', 40), loanPct7: svc.setting('loan_pct_7', 10), loanPct14: svc.setting('loan_pct_14', 20), loanPct21: svc.setting('loan_pct_21', 25), loanPct31: svc.setting('loan_pct_31', 30), loanLatePct: svc.setting('loan_late_pct', 10), loanLateDays: svc.setting('loan_late_days', 2), loanForfeitDays: svc.setting('loan_forfeit_days', 5), loanMax: svc.setting('loan_max', 500000), loanMin: svc.setting('loan_min', 20000), subGiftUsernameId: svc.setting('subgift_username', 0), subGiftGiftId: svc.setting('subgift_gift', 0), marketappGasMton: svc.setting('marketapp_gas_mton', 100), starSom: svc.setting('star_som', 200), stars50Pro: svc.setting('stars50_pro', 9700), stars50Week: svc.setting('stars50_week', 1), giftHelp: svc.setting('gift_help', 5), ruPctGift: svc.setting('ru_pct_gift', 200), ruPct: svc.setting('ru_pct', 10), fragMarkup: svc.setting('frag_markup', 15), fragMarkupStars: svc.setting('frag_markup_stars', -1), fragProStars: svc.setting('frag_pro_stars', -1), fragMarkupPremium: svc.setting('frag_markup_premium', -1), marketappMarkupGifts: svc.setting('marketapp_markup_gifts', -1), marketappMarkupUsernames: svc.setting('marketapp_markup_usernames', -1), marketappMarkupNumbers: svc.setting('marketapp_markup_numbers', -1), coinSom: svc.setting('coin_som', 100), streakGiftCoins: svc.setting('streak_gift_coins', 15), giftMarkup: svc.setting('gift_markup', 25), marketappMarkup: svc.setting('marketapp_markup', 25), subMarkupRent: svc.setting('sub_markup_rent', 20), subMarkupPct: svc.setting('sub_markup_pct', 5), marketappNotifyUsers: svc.setting('marketapp_notify_users', 0), marketappNotifyAdmin: svc.setting('marketapp_notify_admin', 0), ...Object.fromEntries(TEXT_KEYS.map(k => [k, svc.textSetting(k)])) });

    // ---- «Keyin to'laysiz» bo'limi ----
    adm.get('/later', async () => ({
      debtors: svc.all<any>('SELECT id, first_name, username, balance FROM users WHERE balance<0 ORDER BY balance LIMIT 300').map(u => ({ ...u, limit: svc.creditLimit(u.id), overdue: svc.debtOverdue(u.id) })),
      loans: svc.all<any>('SELECT l.*, u.first_name, u.username FROM loans l JOIN users u ON u.id=l.user_id ORDER BY (l.status IN (\'requested\',\'active\',\'repaid\')) DESC, l.id DESC LIMIT 200').map(l => ({ ...l, total: svc.loanDue(l) })),
    }));
    adm.post('/loans/:id/decide', async req => { const b = (req.body ?? {}) as any; return svc.loanDecide(int((req.params as any).id), !!b.approve, b.amount === undefined || b.amount === '' ? undefined : Number(b.amount), String(b.note || '')); });
    adm.post('/loans/:id/close', async req => svc.loanClose(int((req.params as any).id), (req.body as any)?.how === 'forfeit' ? 'forfeit' : 'returned'));
    adm.post('/users/:id/credit', async req => { const v = Number((req.body as any)?.limit); const id = int((req.params as any).id); svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `credit_${id}`, String(v >= 0 ? Math.round(v) : -1)); return { ok: true }; });
    adm.get('/place-help', async () => helpRows().map(({ meta: _m, ...h }) => h));
    adm.post('/place-help/:id', async req => {
      const id = int((req.params as any).id), b = (req.body ?? {}) as any, h = helpRows().find(x => x.rental_id === id); if (!h) throw new AppError('Topilmadi', 404);
      if (b.act === 'start') { svc.run("UPDATE place_help SET status='work' WHERE rental_id=?", id); svc.notify(h.user_id, `🙋 Admin hozir «${h.title}» ni profilingizga qo'yyapti.\nTelegram'ning o'zidan «Fragment» nomli kirish so'rovi keladi: «Confirm» ni bosing.\n⚠️ Kod so'ralmaydi. Kodni hech kimga bermang.`); }
      else if (b.act === 'link') { if (safeJson(h.meta).marketapp) { if (!mk) throw new AppError('Avtomatik berish yoqilmagan', 503); await mk.pay.access(h.user_id, id, { link: String(b.link ?? '') } as any); } else await connectRental(h.user_id, id, String(b.link ?? '')); }
      else if (b.act === 'done' || b.act === 'no') { svc.run('DELETE FROM place_help WHERE rental_id=?', id); svc.notify(h.user_id, b.act === 'done' ? `✅ «${h.title}» profilingizga qo'yildi. Ko'rinmasa, Telegram'ni yopib qayta oching.` : `«${h.title}» ni qo'yib bo'lmadi. Ilovadagi Chat bo'limiga yozing, birga hal qilamiz.`); }
      else throw new AppError("So'rov noto'g'ri");
      return { ok: true };
    });
    adm.get('/draws', async () => ({ list: draw?.adminList() ?? [], channel: channels()[0] ?? '' }));
    adm.post('/draws', async req => { if (!draw) throw new AppError('Topilmadi', 404); return draw.create(req.body); });
    adm.post('/draws/:id', async req => { if (!draw) throw new AppError('Topilmadi', 404); const b = req.body as any; return draw.act(int((req.params as any).id), String(b?.act ?? ''), int(b?.uid)); });
    adm.get('/adsell', async () => adsell?.adminList() ?? []);
    adm.post('/adsell/:id', async req => { if (!adsell) throw new AppError('Topilmadi', 404); return adsell.decide(int((req.params as any).id), !!(req.body as any)?.ok); });
    adm.get('/ads', async () => svc.adChannels());
    adm.post('/ads', async req => { const b = (req.body ?? {}) as any; return svc.adSave(String(b.src || ''), String(b.title || ''), Number(b.cost) || 0, !!b.fresh, b.pct === undefined || b.pct === '' ? -1 : Number(b.pct)); });
    adm.post('/ads/pay', async req => svc.adPay(String((req.body as any)?.src || ''), Number((req.body as any)?.amount)));
    adm.post('/ads/delete', async req => svc.adDelete(String((req.body as any)?.src || '')));
    adm.get('/settings', async () => allSettings());
    adm.get('/margin', async () => makeMargin(svc, mk?.pay, sg)());
    adm.get('/journal', async () => { if (!journal) throw new AppError('Mavjud emas', 404); return journal.info(); });
    adm.post('/journal', async req => {
      if (!journal) throw new AppError('Mavjud emas', 404); const b = (req.body ?? {}) as any;
      if (b.make) await journal.make(); if (b.backup) await journal.backup();
      return journal.set({ on: b.on === undefined ? undefined : !!b.on, pass: b.pass === undefined ? undefined : String(b.pass) });
    });
    adm.get('/vpn', async () => vpn.admin());
    adm.post('/vpn', async req => { vpn.save(req.body ?? {}); return vpn.admin(); });
    adm.post('/vpn/key', async () => ({ key: vpn.newKey() }));
    adm.post('/vpn/test', async () => vpn.test());
    adm.get('/smspool', async () => { if (!sp) throw new AppError('Mavjud emas', 404); return sp.admin(); });
    adm.post('/smspool/key', async req => { if (!sp) throw new AppError('Mavjud emas', 404); return sp.setKey(String((req.body as any)?.key ?? '').trim()); });
    adm.get('/gd/status', async () => {
      const r: any = { enabled: !!gd?.enabled(), tokenTail: (svc.textSetting('gd_token') || process.env.GAMESDROP_TOKEN || '').slice(-4), first: svc.setting('donat_first_pct', 10), firstMax: svc.setting('donat_first_max', 3000), rates: { USD: svc.setting('rate_USD', 0), EUR: svc.setting('rate_EUR', 0), RUB: svc.setting('rate_RUB', 0), KZT: svc.setting('rate_KZT', 0) }, markup: svc.setting('donat_markup', 8), bank: Object.fromEntries(['USD', 'EUR', 'RUB', 'KZT'].map(c => [c, Math.round((Number(svc.textSetting('auto_' + c)) || 0) * 100) / 100])) };
      if (gd?.enabled()) { try { r.balance = await gd.balance(); } catch (e: any) { r.error = String(e?.message || e).slice(0, 120); } }
      return r;
    });
    adm.post('/gd/token', async req => {
      const t = String((req.body as any)?.token ?? '').trim();
      if (t && !/^[\w.\-]{16,300}$/.test(t)) throw new AppError("Token noto'g'ri ko'rinadi");
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'gd_token', t);
      return { ok: true };
    });
    adm.get('/gd/search', async req => { if (!gd?.enabled()) throw new AppError('Avval GamesDrop tokenini kiriting', 400); try { return await gd.search(String((req.query as any).q || '').slice(0, 60)); } catch (e: any) { throw new AppError('GamesDrop: ' + String(e?.message || e).slice(0, 140), 502); } });
    adm.post('/gd/add', async req => { const b = (req.body ?? {}) as any; let nu = true; try { nu = !!(await gd?.findOne(int(b.offerId)))?.needsUser; } catch { /* tekshirib bo'lmadi: ID so'raladi */ nu = true; } return svc.donatAddAuto({ game: String(b.game), offerId: int(b.offerId), title: String(b.title || ''), cost: Number(b.cost), cur: String(b.cur || 'USD'), needsServer: !!b.needsServer, needsUser: nu }); });
    adm.get('/donat', async () => svc.donatCatalog(true));
    adm.post('/donat', async req => svc.donatSave((req.body ?? {}) as any));
    adm.post('/donat/delete', async req => svc.donatDelete(int((req.body as any)?.id)));
    adm.get('/products', async () => svc.products(true));
    adm.post('/products', async req => svc.saveProduct((req.body ?? {}) as any));
    adm.get('/orders', async () => svc.all('SELECT o.*, u.first_name, u.username' + (mk?.watch ? ', f.state AS chain, f.hash AS chain_tx' : '') + ' FROM orders o LEFT JOIN users u ON u.id=o.user_id' + (mk?.watch ? ' LEFT JOIN frag_tx f ON f.order_id=o.id' : '') + ' ORDER BY (o.status=\'pending\') DESC, o.id DESC LIMIT 200'));
    adm.get('/ton-sell', async () => tonSell ? tonSell.admin() : null);
    adm.post('/orders/:id/undo', async req => { if (!mk?.watch) throw new AppError('Mavjud emas', 503); return mk.watch.undo(int((req.params as any).id)); });
    adm.post('/orders/:id/resend', async req => { if (!mk?.watch || mk.pay.dry()) throw new AppError('Hamyon ulanmagan', 503); return mk.watch.resend(int((req.params as any).id), mk.pay.fragBuy); });
    adm.post('/orders/:id/decide', async req => svc.decideOrder(int((req.params as any).id), !!(req.body as any)?.ok));
    // Mijozga sovg'a yuborilmasa: admin shu sovg'ani o'z Telegram ID'siga sinab yuborib ko'radi — muammo botdami (balans/yopiq)
    // yoki o'sha mijozning o'zidami (maxfiylik sozlamasi) ekanini ajratish uchun. Buyurtmaning holatini o'zgartirmaydi.
    adm.post('/orders/:id/test-send', async req => {
      if (!sg) throw new AppError("Sovg'alar o'chirilgan", 503);
      const id = int((req.params as any).id), uid = int((req.body as any)?.uid);
      if (!uid) throw new AppError("Telegram ID kiriting", 400);
      const gid = svc.textSetting(`sgid_${id}`); if (!gid) throw new AppError("Bu buyurtma sovg'a emas yoki sovg'a ID'si topilmadi", 404);
      try { await sg.send(uid, gid); return { ok: true }; }
      catch (e: any) { return { ok: false, reason: String(e?.message || e).slice(0, 200) }; }
    });
    adm.post('/settings', async req => {
      const b = req.body as Record<string, number>;
      const map: Record<string, string> = { gameOn: 'game_on', adOn: 'ad_on', adBotSom: 'ad_bot_som', adBannerSom: 'ad_banner_som', bundleOn: 'bundle_on', bundle2: 'bundle_2', bundle3: 'bundle_3', bundle4: 'bundle_4', tsOn: 'ton_sell', tsAdd: 'ton_sell_add', tsMax: 'ton_sell_max', tsDay: 'ton_sell_day', tsKeep: 'ton_sell_keep', spOn: 'sp_on', spPct: 'sp_pct', spPctPro: 'sp_pct_pro', spDay: 'sp_day', spDeal: 'sp_deal', spDealAll: 'sp_deal_all', spDealMax: 'sp_deal_max', tonBuyAdd: 'ton_buy_add', stars50Pro: 'stars50_pro', stars50Week: 'stars50_week', giftHelp: 'gift_help', rubSom: 'rub_som', ruPct: 'ru_pct', ruPctGift: 'ru_pct_gift', tonPay: 'ton_pay', tonPayPct: 'ton_pay_pct', donatMarkup: 'donat_markup', donatFirstPct: 'donat_first_pct', donatFirstMax: 'donat_first_max', rateUSD: 'rate_USD', rateEUR: 'rate_EUR', rateRUB: 'rate_RUB', rateKZT: 'rate_KZT', hideSp: 'hide_sp', hidePro: 'hide_pro', serviceFee: 'service_fee', commissionPct: 'owner_commission_pct', nyOn: 'ny_on', nyP1: 'ny_p1', nyP2: 'ny_p2', nyP3: 'ny_p3', nyGifts: 'ny_gifts', nyMin1: 'ny_min1', nyMin2: 'ny_min2', nyMin3: 'ny_min3', nyJoin: 'ny_join', nyJoinMax: 'ny_join_max', nyMinGift: 'ny_min_gift', nyGiftMax: 'ny_gift_max', nyStarsPct: 'ny_stars_pct', nyFriend: 'ny_friend', nyFriendMin: 'ny_friend_min', p2pPct: 'p2p_pct', p2pPctPro: 'p2p_pct_pro', referralPct: 'referral_pct', referralMax: 'referral_max', vatPct: 'vat_pct', shortMinutes: 'short_minutes', shortPrice: 'short_price', prizePool: 'prize_pool', prizeWinners: 'prize_winners', prizeMin: 'prize_min', prizePoolMonth: 'prize_pool_month', prizeWinnersMonth: 'prize_winners_month', prizeMinMonth: 'prize_min_month', marketappFee: 'marketapp_fee', subPrice: 'sub_price', subPromoPrice: 'sub_promo_price', subPromoUntil: 'sub_promo_until', laterOn: 'later_on', laterPct: 'later_pct', laterMinRentals: 'later_min_rentals', laterStep: 'later_step', laterMax: 'later_max', laterGraceDays: 'later_grace_days', loanOn: 'loan_on', loanLtv: 'loan_ltv', loanPct7: 'loan_pct_7', loanPct14: 'loan_pct_14', loanPct21: 'loan_pct_21', loanPct31: 'loan_pct_31', loanLatePct: 'loan_late_pct', loanLateDays: 'loan_late_days', loanForfeitDays: 'loan_forfeit_days', loanMax: 'loan_max', loanMin: 'loan_min', subGiftUsernameId: 'subgift_username', subGiftGiftId: 'subgift_gift', marketappGasMton: 'marketapp_gas_mton', starSom: 'star_som', fragMarkup: 'frag_markup', fragMarkupStars: 'frag_markup_stars', fragProStars: 'frag_pro_stars', fragMarkupPremium: 'frag_markup_premium', marketappMarkupGifts: 'marketapp_markup_gifts', marketappMarkupUsernames: 'marketapp_markup_usernames', marketappMarkupNumbers: 'marketapp_markup_numbers', coinSom: 'coin_som', streakGiftCoins: 'streak_gift_coins', giftMarkup: 'gift_markup', marketappMarkup: 'marketapp_markup', subMarkupRent: 'sub_markup_rent', subMarkupPct: 'sub_markup_pct', marketappNotifyUsers: 'marketapp_notify_users', marketappNotifyAdmin: 'marketapp_notify_admin' };
      for (const [k, key] of Object.entries(map)) {
        if (b[k] === undefined) continue;
        const opt = /^(fragMarkup(Stars|Premium)|fragProStars|marketappMarkup(Gifts|Usernames|Numbers))$/.test(k); // bo'sh/manfiy = umumiy foiz ishlatiladi
        const v = opt && (String(b[k]) === '' || Number(b[k]) < 0) ? -1 : Math.round(Number(b[k]));
        if (k === 'rubSom' && v !== 0 && (v < 30 || v > 1000)) throw new AppError("1 rubl necha so'm bo'lib tushishini yozing, masalan 110");
        if (k === 'tonBuyAdd' && v > 20_000) throw new AppError("Kursdan necha so'm qimmat olishingizni yozing (farqini), masalan 1500");
        if (k === 'tsAdd' && (v < 500 || v > 100_000)) throw new AppError("1 TON ustiga 500 dan 100 000 so'mgacha yozing, kam bo'lsa zarar bo'ladi");
        if (/^ts(Max|Day|Keep)$/.test(k) && v > 1000) throw new AppError('TON chegarasi 1000 dan oshmasin');
        if (/^bundle\d/.test(k) && v > 60) throw new AppError("To'plam chegirmasi foydaning 60 foizidan oshmasin");
        if (/^ruPct/.test(k) && v > 300) throw new AppError("Rus tilidagilarga foiz ko'pi bilan 300 (narx 4 barobar)");
        if (!(v >= 0 || (opt && v === -1)) || ((/^(commissionPct|p2pPct|p2pPctPro|vatPct)$/.test(k)) && v > 100) || (k === 'tonPayPct' && v > 50)) throw new AppError(`${k} noto'g'ri`);
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, String(v));
      }
      for (const k of TEXT_KEYS) {
        const v = (b as any)[k];
        if (v === undefined) continue;
        const t = k === 'p2p_on' ? (v === true || v === '1' || v === 1 ? '1' : '0') : String(v).trim().slice(0, 300);
        if (k === 'card_number' && t && !/^[0-9 ]{12,25}$/.test(t)) throw new AppError('Karta raqami noto\'g\'ri');
        if (k === 'admin_avatar' && t && !imgOk(t)) throw new AppError('Rasm havolasi noto\'g\'ri');
        if (k === 'required_channels' && t && !/^[@A-Za-z0-9_,\s]+$/.test(t)) throw new AppError('Kanal nomlari noto\'g\'ri');
        svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, t);
      }
      if ((b.marketappMarkup !== undefined || b.marketappGasMton !== undefined || b.marketappMarkupGifts !== undefined || b.marketappMarkupUsernames !== undefined || b.marketappMarkupNumbers !== undefined || b.marketappFee !== undefined) && mk) mk.sync.sync().catch(() => {}); // foiz o'zgardi: barcha e'lonlar narxi darhol qayta hisoblanadi
      return allSettings();
    });
  }, { prefix: '/api/admin' });

  // ---------- uploaded images ----------
  if (uploadsDir) {
    mkdirSync(uploadsDir, { recursive: true });
    app.register(fastifyStatic, { root: uploadsDir, prefix: '/uploads/', decorateReply: false, index: false, maxAge: '30d', immutable: true });
  }

  // ---------- static Mini App + admin (SPA) ----------
  if (existsSync(webDir)) {
    app.register(fastifyStatic, { root: webDir, wildcard: false, index: false });
    const index = (_r: FastifyRequest, reply: FastifyReply) => reply.header('cache-control', 'no-store').sendFile('index.html');
    app.get('/', index);
    app.get('/admin', index);
    app.get('/admin/', index);
    app.setNotFoundHandler((req, reply) => req.url.startsWith('/api/') ? reply.code(404).send({ error: 'Topilmadi' }) : reply.code(404).send('Not found'));
  }
  return app;
}
