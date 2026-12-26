import { tonRate, tonRateAge, costRate } from './marketapp.ts';
import { makeMembers } from './members.ts';
import { makeRates, rateWatch } from './rates.ts';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { mkdirSync, existsSync, readdirSync, unlinkSync } from 'node:fs';
import { config } from './config.ts';
import { openDb } from './db.ts';
import { makeService } from './service.ts';
import { buildApi } from './api.ts';
import { placed, refreshGifts } from './segment.ts';
import { makeAvtotolov } from './avtotolov.ts';
import { makeProfileSender } from './profile.ts';
import { makeStarGifts } from './stargifts.ts';
import { makeGamesDrop, gdPoll, gdRefresh } from './gamesdrop.ts';
import { makeDrawAlert, makeDrawIo, makeAdAlert, makeAdSender, makeBot, makeNotifier, makeMediaSender, makeTopupAlert, makeOrderAlert, makeListingAlert, makeClaimAlert, makeRing, makeVoiceSender } from './bot.ts';
import { callOwner, giftSender, makeHub } from './account.ts';
import { watch, makeSupport, makeVoicelab, type Support } from './ai.ts';
import { makeTon } from './ton.ts';
import { makeReclaim } from './reclaim.ts';
import { Fragment, telegramLogin } from './fragment.ts';
import { makeMarketapp } from './marketapp.ts';
import { makeMarketSync } from './marketsync.ts';
import { Address } from '@ton/ton';
import { makeSaleTell } from './saletell.ts';
import { makeFragWatch } from './fragwatch.ts';
import { makeMarketPay } from './marketpay.ts';
import { makeSmspool } from './smspool.ts';
import { makePrices } from './prices.ts';
import { makeTonpay } from './tonpay.ts';
import { makeTonSell } from './tonsell.ts';
import { makeAdSell } from './adsell.ts';
import { makeDraw } from './draw.ts';
import { makePenalty } from './penalty.ts';
import { makeJournal, type Journal } from './journal.ts';
import { InputFile } from 'grammy';
import { inLang } from './ru.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const db = openDb(config.dbFile);

if (config.devMode && config.botToken) { console.error('XAVFLI: DEV_MODE=1 haqiqiy BOT_TOKEN bilan birga bo\'lmaydi (har kim istalgan foydalanuvchi/admin bo\'lib kira oladi). .env dan DEV_MODE ni olib tashlang.'); process.exit(1); }
if (!config.devMode && (config.sessionSecret === 'dev-secret-change-me' || config.sessionSecret.length < 16)) { console.error('XAVFLI: SESSION_SECRET o\'rnatilmagan yoki juda qisqa (kamida 16 belgi). Admin kirish tokenini soxtalashtirish mumkin.'); process.exit(1); }
if (config.adminPassword && config.adminPassword.length < 8) console.warn('OGOHLANTIRISH: ADMIN_PASSWORD 8 belgidan qisqa — kuchliroq parol qo\'ying.');
if (!config.botToken && !config.devMode) { console.error('BOT_TOKEN kerak (yoki lokal sinov uchun DEV_MODE=1)'); process.exit(1); }
if (!config.devMode && (!config.adminPassword || config.sessionSecret === 'dev-secret-change-me')) console.warn('⚠ ADMIN_PASSWORD va SESSION_SECRET ni sozlang, aks holda admin panel yopiq/ishonchsiz.');

let notify: (u: number, t: string) => void = () => {};
const svc = makeService(db, (u, t) => notify(u, t));
let support: Support | null = null;
const hub = makeHub();
const realBot = config.botToken ? makeBot(svc, root, () => support) : null;
let journal: Journal | null = null; // maxfiy kanal
{ const send = makeNotifier(realBot); notify = (u, t) => { send(u, inLang(svc.user(u)?.lang, t, svc.rubRate())); if (u === config.adminIds[0] && !/^(🔐|🛒 Sotildi)/u.test(t)) journal?.note(t); }; }
const botRing = makeRing(realBot);
support = makeSupport(svc, makeVoicelab(() => svc.textSetting('vl_key'), fetch, undefined, () => { const url = svc.textSetting('llm_url'); return url ? { url, key: svc.textSetting('llm_key'), model: svc.textSetting('llm_model') } : null; }), { text: (u, t) => notify(u, t), voice: makeVoiceSender(realBot), fun: (uid, x) => { hub.push('fun', { uid, username: svc.user(uid)?.username ?? '', ...x }).catch(e => console.error('stiker', (e as Error).message)); }, acc: (uid, text, wav) => hub.push('send', { uid, text, wav: wav?.toString('base64') ?? null }).then(() => true, e => { console.error('akkaunt', (e as Error).message); return false; }),
  ring: (uid, text, n) => { botRing(uid, text); if (hub.online() && svc.setting('ua_ring', 1) === 1 && [1, 4, 8].includes(n) && config.adminIds[0]) callOwner(hub, config.adminIds[0], uid).catch(e => console.error('telefon', (e as Error).message)); } });
setInterval(() => { try { support!.tick(); } catch (e) { console.error('chaqiruv', e); } }, 60_000).unref();
setInterval(() => { try { watch(svc, t => config.adminIds.forEach(a => notify(a, t))); } catch (e) { console.error('kuzatuvchi', e); } }, 10 * 60_000).unref();
svc.hooks.topup = makeTopupAlert(realBot, svc);
svc.hooks.order = makeOrderAlert(realBot, svc);
svc.hooks.claim = makeClaimAlert(realBot, svc);
svc.hooks.listing = makeListingAlert(realBot, config.adminIds);

const dataDir = dirname(config.dbFile);
const ton = process.env.TON_ENABLED === '1' ? makeTon(svc, dataDir, t => config.adminIds.forEach(a => notify(a, t))) : null;
if (ton) ton.ready.then(() => console.log('TON hamyon:', ton.address)).catch(e => console.error('TON xato', e));

if (realBot) {
  const b = realBot;
  journal = makeJournal(svc, hub, { bot: async () => (await b.api.getMe()).username || config.botUsername, text: (c, t) => b.api.sendMessage(c, t, { link_preview_options: { is_disabled: true } }), file: (c, name, data, caption) => b.api.sendDocument(c, new InputFile(data, name), { caption: caption.slice(0, 1000) }) }, config.adminIds[0] ?? 0, dataDir, t => makeNotifier(b)(config.adminIds[0], t));
  setInterval(() => { journal!.tick().catch(e => console.error('kanal', (e as Error).message)); }, 60_000).unref();
}

const tokenOf = () => svc.textSetting('marketapp_token') || process.env.MARKETAPP_TOKEN || '';
const ma = makeMarketapp(tokenOf);
// Bir martalik: mukofot sozlamalari (haftalik 50 000 / 3 g'olib / min 70 000; oylik 100 000 / 3 g'olib / min 150 000)
if (!svc.get('SELECT 1 FROM settings WHERE key=?', 'prize_v2')) {
  for (const [k, v] of Object.entries({ prize_pool: 50000, prize_winners: 3, prize_min: 70000, prize_pool_month: 100000, prize_winners_month: 3, prize_min_month: 150000, prize_v2: 1 })) svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
}
const mk = { sync: makeMarketSync(svc, ma, (u, t) => notify(u, t)), pay: makeMarketPay(svc, ma, (u, t) => notify(u, t), config.adminIds, process.env, fetch, tokenOf, realBot ? (u, t, url) => realBot!.api.sendMessage(u, inLang(svc.user(u)?.lang, t, svc.rubRate()), { reply_markup: { inline_keyboard: [[{ text: svc.user(u)?.lang === 'ru' ? '✅ Подтвердить' : '✅ Tasdiqlash', url }]] } }) : undefined) };
const fragWatch = makeFragWatch(svc, () => mk.pay.address(), a => { try { return Address.parse(a).toRawString(); } catch { return a; } }, t => config.adminIds.forEach(a => notify(a, t)));
Object.assign(mk, { watch: fragWatch });
const saleTell = makeSaleTell(svc, t => config.adminIds.forEach(a => notify(a, t)));
setInterval(() => { try { saleTell.tick(); } catch (e) { console.error('savdo xabari', (e as Error).message); } }, 10_000).unref();
setInterval(() => { fragWatch.tick().catch(e => console.error('stars tekshiruvi', (e as Error).message)); }, 3_000).unref();
mk.pay.onRateShift(() => { mk.sync.sync().catch(() => {}); }); // kurs keskin o'zgarsa narxlar darhol yangilanadi
const tonpay = makeTonpay(svc, () => mk.pay.address(), t => config.adminIds.forEach(a => notify(a, t)));
const tonSell = makeTonSell(svc, mk.pay, fragWatch, t => config.adminIds.forEach(a => notify(a, t)));
setInterval(() => { tonpay.tick().catch(e => console.error('ton to\'lov', (e as Error).message)); }, 15_000).unref();
const uploads = join(dataDir, 'uploads'), adsell = makeAdSell(svc, makeAdSender(realBot, uploads) ?? (config.devMode ? async () => true : null), { admin: makeAdAlert(realBot, uploads), tell: t => config.adminIds.forEach(a => notify(a, t)) });
svc.hooks.adDecide = adsell.decide;
setInterval(() => { try { adsell.tick(); } catch (e) { console.error('reklama', (e as Error).message); } }, 20_000).unref();
const at = makeAvtotolov(process.env, fetch, () => svc.textSetting('avtotolov_key'));
const gd = makeGamesDrop(() => svc.textSetting('gd_token'));
svc.donatSeed(); svc.ruSplit();
const sp = makeSmspool(svc, t => config.adminIds.forEach(a => notify(a, t)));
setInterval(() => { sp.tick().catch(e => console.error('smspool', (e as Error).message)); }, 5_000).unref();
setTimeout(() => { sp.watch().catch(() => {}); }, 10_000).unref(); setInterval(() => { sp.watch().catch(() => {}); }, 10 * 60_000).unref();
setInterval(() => { sp.deals().catch(e => console.error('arzon raqam', (e as Error).message)); }, 3 * 60_000).unref();
const stars = makeStarGifts(realBot, config.botToken, svc);
const isMember = realBot ? async (uid: number, chat: string) => { const m = await realBot.api.getChatMember(chat, uid); return !['left', 'kicked'].includes(m.status) && !(m.status === 'restricted' && (m as any).is_member === false); } : undefined;
if (isMember) { const memTick = makeMembers(svc, isMember); setInterval(() => { memTick().catch(e => console.error('a\'zolar', (e as Error).message)); }, 10_000).unref(); }
const draw = makeDraw(svc, makeDrawIo(realBot, uploads, join(root, 'web', 'public', 'draw.jpg'), isMember), { picked: makeDrawAlert(realBot) });
svc.hooks.drawVisit = draw.visit;
const penalty = makePenalty(svc); svc.hooks.gameHost = penalty.host;
setInterval(() => { try { penalty.tick(); } catch (e) { console.error('penalti', (e as Error).message); } }, 5000).unref();
setInterval(() => { draw.tick().catch(e => console.error('konkurs', (e as Error).message)); }, 30_000).unref();
const app = buildApi(svc, join(root, 'web', 'dist'), join(dirname(config.dbFile), 'uploads'),
  isMember, ton, makeMediaSender(realBot), mk, at, { ...stars, send: giftSender(svc, hub, stars.send, t => config.adminIds.forEach(a => notify(a, t))) }, t => config.adminIds.forEach(a => notify(a, t)), gd,
  realBot ? async (uid, result) => (await realBot.api.savePreparedInlineMessage(uid, result, { allow_user_chats: true, allow_group_chats: true, allow_channel_chats: true })).id : undefined, support, hub, tonpay, realBot ? makeProfileSender(realBot, svc, config.adminIds) : undefined, sp, journal ?? undefined, tonSell, adsell, draw, penalty);
// Kurslar: TON har daqiqada, dollar/yevro/rubl/tenge Markaziy bankdan (u kuniga bir marta o'zgaradi, 10 daqiqada tekshiriladi)
const stale = rateWatch(t => config.adminIds.forEach(a => notify(a, t))), started = Date.now();
svc.run("INSERT OR IGNORE INTO settings(key,value) VALUES('ton_buy_add','1500')"); // ega TON'ni kursdan 1 500 so'm qimmatga oladi (Sozlamalarda o'zgaradi)
// Ega so'ragan narxlar (bir marta yoziladi, keyin Sozlamalarda o'zgartirsa tegilmaydi): TON sotish tannarx + 1 500, Stars Pro 2%, Pro'siz 7%
if (!svc.setting('narx_2512', 0)) for (const [k, v] of [['ton_sell_add', '1500'], ['frag_pro_stars', '2'], ['frag_markup_stars', '7'], ['narx_2512', '1']]) svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, v);
const tonTick = () => tonRate().catch(() => 0).then(() => { stale('TON kursi', Math.min(tonRateAge(), Date.now() - started)); });
void tonTick(); setInterval(tonTick, 30_000).unref(); // kesh 1 daqiqa
const bank = makeRates(svc), bankTick = () => bank().catch(e => { console.error('bank kursi', (e as Error).message); });
void bankTick(); setInterval(bankTick, 10 * 60_000).unref();
const gdAlert = (t: string) => config.adminIds.forEach(a => notify(a, t));
setInterval(() => { gdPoll(svc, gd, gdAlert).catch(() => {}); }, 20_000).unref();
setInterval(() => { gdRefresh(svc, gd).catch(() => {}); }, 15 * 60_000).unref();
setTimeout(() => { at.poll(svc).catch(() => {}); }, 3_000).unref(); setInterval(() => { at.poll(svc).catch(() => {}); }, 15_000);
// 1 Stars tannarxi (oddiy sovg'alar narxi uchun) Marketapp narxidan har daqiqada yangilanadi — kurs o'zgarsa zarar bo'lmasin
setInterval(async () => {
  if (!ma.enabled) return;
  try { const per = (await mk.pay.fragCost('stars', 500, true)) / 500; if (per > 0) svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'star_som_auto', String(Math.ceil(per))), svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'star_som_at', String(Math.floor(Date.now() / 1000))); } catch { /* keyingi daqiqada */ }
  const at = svc.setting('star_som_at', 0); if (at) stale('Stars narxi', Math.min(Date.now() - at * 1000, Date.now() - started));
}, 60_000).unref();
// Marketapp ijarasidagi gaz xarajati (TON) so'mga: kurs o'zgarsa har daqiqada yangilanadi, ijara narxiga qo'shiladi
setInterval(async () => {
  if (!ma.enabled) return;
  try { const r = costRate(svc, await tonRate()); const g = svc.setting('marketapp_gas_mton', 100) / 1000; /* narxga to'liq gaz qo'shiladi: qaytadigan qismi eganing foydasi */ if (r > 0) svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', 'marketapp_gas_som', String(Math.ceil(g * r / 100) * 100)); } catch { /* keyingi daqiqada */ }
}, 60_000).unref();
// AI mijozga aniq narx aytishi uchun narxlar jadvali
const priceTick = () => makePrices(svc, ma.enabled ? mk.pay : null, stars)().catch(e => { console.error('narxlar jadvali', (e as Error).message); });
setTimeout(priceTick, 15_000).unref(); setInterval(priceTick, 5 * 60_000).unref();
const fragment = new Fragment();
const reclaim = makeReclaim(svc, hub, ton ? async (listingId, name, still, rentalId) => {
  const sign = await ton.proofFor(listingId, rentalId); if (!sign) return false;
  await fragment.unassign(name, sign, id => telegramLogin(id, async (url, client) => (await hub.push('fraglogin', { url, client })).url), still, hub.info().id); return true;
} : null, (u, t) => notify(u, t), t => config.adminIds.forEach(a => notify(a, t)), undefined, undefined, config.adminIds);
setInterval(() => { reclaim.tick().catch(e => console.error('username qaytarish', (e as Error).message)); }, 60_000).unref();
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`IjaragaOl http://localhost:${config.port}${config.devMode ? '  (DEV_MODE)' : ''}`);

// Username himoyasi: har ijaraga alohida hamyon (quti), bo'shlari oldindan tayyorlanadi
if (ton) { let busy = false; const go = () => { if (busy) return; busy = true; ton.guard().catch(e => console.error('ton guard', e)).finally(() => { busy = false; }); }; setTimeout(go, 20_000).unref(); setInterval(go, 60_000).unref(); }

// Marketapp katalogi: har 1 daqiqada yangilanadi (token bo'lsa).
{ const go = () => (ma.enabled ? mk.sync.sync() : Promise.resolve({ added: {}, updated: 0, hidden: 0, skipped: [] })).then(r => { if (Object.keys(r.added).length || r.updated || r.hidden) console.log('marketsync', JSON.stringify(r)); }).catch(e => console.error('marketsync', e)); setTimeout(go, 15_000).unref(); setInterval(go, 60_000).unref(); }

// Ijara tugashi bilan: Fragment ulanishi darhol uziladi (ton.disconnect), avtomatik (username) ijaralarni
// hisob-kitob qilib qaytadan bozorga chiqarishni esa svc.sweep() o'zi ichida bajaradi.
let checking = false;
setInterval(() => {
  try {
    svc.sweep().endedIds.forEach(id => {
      ton?.disconnect(id);
      const r = svc.get<{ title: string; kind: string }>('SELECT l.title, l.kind FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', id);
      if (ton && r?.kind === 'username') config.adminIds.forEach(a => notify(a, `⏰ Ijara #${id} tugadi: ${r.title}\nUsername yangi himoya qutisiga ko'chiriladi, keyin eski ijarachining profilidan yechiladi. Natijasini yozaman.`));
    });
    // Marketapp gifti 15 daqiqada profilga qo'yilmasa — adminga xabar
    const nowS = Math.floor(Date.now() / 1000);
    const late = svc.all<{ id: number; title: string; renter_id: number; kind: string }>("SELECT r.id, l.title, l.kind, r.renter_id FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.status='active' AND l.kind='gift' AND l.meta LIKE '%\"marketapp\"%' AND r.starts_at IS NOT NULL AND r.starts_at<?", nowS - 900).filter(r => placed(svc, r) !== true && svc.setting(`ma_warn_${r.id}`, 0) !== 1);
    // Avval Telegram'dan so'raladi: ilovadan tashqari qo'yganlar uchun behuda ogohlantirish kelmasin
    if (late.length && !checking) { checking = true; void refreshGifts(svc, async slugs => ((await hub.push('giftwhere', { slugs }, 45_000)) as any).where ?? {}, Number(hub.info().id) || 0).catch(() => {}).then(() => { for (const r of late) {
      if (placed(svc, r) === true) continue;
      svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `ma_warn_${r.id}`, '1');
      config.adminIds.forEach(a => notify(a, `⚠️ Ijara #${r.id}: ${r.title}\nFoydalanuvchi (${r.renter_id}) giftni 15 daqiqada profiliga qo'ymadi${placed(svc, r) === null ? " (aniq tekshira olmadim)" : ''}.\n📱 Telefoni: ${({ ios: 'iPhone', android: 'Android' } as Record<string, string>)[svc.textSetting(`ma_dev_${r.id}`)] ?? "tanlamagan (ulash oynasini ochmagan)"}\nChatni tekshiring.`));
    } }).catch(e => console.error('profil holati', e)).finally(() => { checking = false; }); }
  } catch (e) { console.error('sweep', e); }
}, 60_000).unref();

// Avto uzaytirish: tugashiga ≤10 daqiqa qolgan ijaralar uchun balansdan yechiladi; balans yetmasa ijara odatdagidek tugaydi va narsa olinadi
let renewing = false;
setInterval(async () => {
  if (renewing) return; renewing = true;
  try {
    const nowS = Math.floor(Date.now() / 1000);
    // 24 soat oldin: balans yetmasa ogohlantirish (bir marta)
    for (const r of svc.renewalsDue(nowS, 86400)) {
      if (svc.setting(`renew_warn_${r.id}`, 0) === 1) continue;
      try { const q = svc.renewQuote(r.id); if (q.shortfall > 0) { svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', `renew_warn_${r.id}`, '1'); notify(r.renter_id, `⚠️ Ijara #${r.id} tez orada tugaydi. Avto uzaytirish uchun balansda ${q.total} so'm kerak (hozir ${q.balance}). Balansni to'ldiring, aks holda ijara tugab, narsa olinadi.`); } } catch { /* e'lon yo'q va h.k. */ }
    }
    for (const r of svc.renewalsDue(nowS, 600)) {
      try {
        const q = svc.renewQuote(r.id);
        if (q.shortfall > 0) { svc.run('UPDATE rentals SET auto_renew=0 WHERE id=?', r.id); notify(r.renter_id, `❌ Ijara #${r.id}: balans yetmadi (kerak ${q.total} so'm), avto uzaytirish o'chirildi. Ijara muddati tugagach narsa olinadi.`); continue; }
        // Avval pul yechiladi, keyin TON ketadi: kutish paytida mijoz balansini sarflab, tekin uzaytirib ololmaydi
        const done = svc.applyRenewal(r.id); let ext = false;
        try { ext = await mk.pay.extend(r.id, done.days, done.rent); }
        catch (e: any) {
          if (!e?.sent) { svc.undoRenewal(r.id, done); throw e; }
          config.adminIds.forEach(a => notify(a, `🚨 Ijara #${r.id}: uzaytirish uchun TON KETGAN bo'lishi mumkin (${String(e?.message || e).slice(0, 150)}). Mijozdan pul olindi. Hamyonni tekshiring: ketmagan bo'lsa, Marketapp'da qo'lda uzaytiring.`)); ext = true;
        }
        if (!ext) { svc.undoRenewal(r.id, done); svc.run('UPDATE rentals SET auto_renew=0 WHERE id=?', r.id); notify(r.renter_id, `ℹ️ Ijara #${r.id}: avto uzaytirish hozir bajarilmadi. Admin bilan bog'laning.`); continue; }
        notify(r.renter_id, done.say);
      } catch (e: any) {
        svc.run('UPDATE rentals SET auto_renew=0 WHERE id=?', r.id);
        notify(r.renter_id, `❌ Ijara #${r.id}: avto uzaytirib bo'lmadi. Muddat tugagach narsa olinadi.`);
        config.adminIds.forEach(a => notify(a, `⚠️ Ijara #${r.id} avto uzaytirilmadi: ${String(e?.message || e).slice(0, 200)}`));
      }
    }
  } catch (e) { console.error('renew', e); } finally { renewing = false; }
}, 60_000).unref();

setInterval(() => { try { svc.expiryReminders(); } catch (e) { console.error('reminders', e); } }, 5 * 60_000).unref(); // muddatga 1 kun qolganda 3 mahal eslatma
// Har kuni baza zaxira nusxasi (oxirgi 7 tasi saqlanadi)
const backup = () => { try { const d = join(dataDir, 'backups'); mkdirSync(d, { recursive: true }); const f = join(d, `db-${new Date().toISOString().slice(0, 10)}.db`); if (!existsSync(f)) { svc.run('VACUUM INTO ?', f); for (const old of readdirSync(d).filter(x => x.startsWith('db-')).sort().slice(0, -7)) unlinkSync(join(d, old)); } } catch (e) { console.error('backup', e); } };
setTimeout(backup, 30_000).unref(); setInterval(backup, 6 * 3600_000).unref();
setInterval(() => { try { svc.loanReminders(); } catch (e) { console.error('loans', e); } }, 10 * 60_000).unref();
setInterval(() => { try { svc.subGiftWaiters(); } catch (e) { console.error('subgift', e); } }, 60_000).unref(); // obuna sovg'asi bo'shadi → xabar

// Obuna: tugashiga 1 soat qolganda balansdan avtomatik uzaytiriladi; balans yetmasa avto o'chadi
setInterval(() => {
  try {
    for (const u of svc.subRenewalsDue()) {
      try { svc.buySub(u.id); } catch { svc.setSubAuto(u.id, false); notify(u.id, "ℹ️ Obuna muddati tugayapti, lekin balans yetmadi — avto yangilanmadi. Balansni to'ldirib, Profil → Obuna'dan yangilang."); }
    }
  } catch (e) { console.error('sub', e); }
}, 60_000).unref();

if (realBot) {
  await realBot.api.setMyCommands([{ command: 'start', description: 'Bozorni ochish' }, { command: 'help', description: 'Yordam' }]).catch(() => {});
  if (config.baseUrl) await realBot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Bozor', web_app: { url: config.baseUrl } } }).catch(() => {});
  realBot.start({ onStart: me => console.log(`Bot @${me.username} ishga tushdi`) });
}
