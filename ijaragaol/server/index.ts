import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config } from './config.ts';
import { openDb } from './db.ts';
import { makeService } from './service.ts';
import { buildApi } from './api.ts';
import { makeAvtotolov } from './avtotolov.ts';
import { makeBot, makeNotifier, makeMediaSender, makeTopupAlert } from './bot.ts';
import { makeTon } from './ton.ts';
import { makeMarketapp } from './marketapp.ts';
import { makeMarketSync } from './marketsync.ts';
import { makeMarketPay } from './marketpay.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const db = openDb(config.dbFile);

if (!config.botToken && !config.devMode) { console.error('BOT_TOKEN kerak (yoki lokal sinov uchun DEV_MODE=1)'); process.exit(1); }
if (!config.devMode && (!config.adminPassword || config.sessionSecret === 'dev-secret-change-me')) console.warn('⚠ ADMIN_PASSWORD va SESSION_SECRET ni sozlang, aks holda admin panel yopiq/ishonchsiz.');

let notify: (u: number, t: string) => void = () => {};
const svc = makeService(db, (u, t) => notify(u, t));
const realBot = config.botToken ? makeBot(svc, root) : null;
notify = makeNotifier(realBot);
svc.hooks.topup = makeTopupAlert(realBot, svc);

const dataDir = dirname(config.dbFile);
const ton = process.env.TON_ENABLED === '1' ? makeTon(svc, dataDir, t => config.adminIds.forEach(a => notify(a, t))) : null;
if (ton) ton.ready.then(() => console.log('TON hamyon:', ton.address)).catch(e => console.error('TON xato', e));

const tokenOf = () => svc.textSetting('marketapp_token') || process.env.MARKETAPP_TOKEN || '';
const ma = makeMarketapp(tokenOf);
const mk = { sync: makeMarketSync(svc, ma, (u, t) => notify(u, t)), pay: makeMarketPay(svc, ma, (u, t) => notify(u, t), config.adminIds, process.env, fetch, tokenOf) };
const at = makeAvtotolov(process.env, fetch, () => svc.textSetting('avtotolov_key'));
const app = buildApi(svc, join(root, 'web', 'dist'), join(dirname(config.dbFile), 'uploads'),
  realBot ? async (uid, chat) => { const m = await realBot.api.getChatMember(chat, uid); return !['left', 'kicked'].includes(m.status); } : undefined, ton, makeMediaSender(realBot), mk, at);
setInterval(() => { at.poll(svc).catch(() => {}); }, 15_000);
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`IjaragaOl http://localhost:${config.port}${config.devMode ? '  (DEV_MODE)' : ''}`);

// Marketapp katalogi: har 1 daqiqada yangilanadi (token bo'lsa).
{ const go = () => (ma.enabled ? mk.sync.sync() : Promise.resolve({ added: {}, updated: 0, hidden: 0, skipped: [] })).then(r => { if (Object.keys(r.added).length || r.updated || r.hidden) console.log('marketsync', JSON.stringify(r)); }).catch(e => console.error('marketsync', e)); setTimeout(go, 15_000).unref(); setInterval(go, 60_000).unref(); }

// Ijara tugashi bilan: Fragment ulanishi darhol uziladi (ton.disconnect), avtomatik (username) ijaralarni
// hisob-kitob qilib qaytadan bozorga chiqarishni esa svc.sweep() o'zi ichida bajaradi.
setInterval(() => {
  try {
    svc.sweep().endedIds.forEach(id => {
      ton?.disconnect(id);
      const r = svc.get<{ title: string; kind: string }>('SELECT l.title, l.kind FROM rentals r JOIN listings l ON l.id=r.listing_id WHERE r.id=?', id);
      if (ton && r?.kind === 'username') config.adminIds.forEach(a => notify(a, `⏰ Ijara #${id} tugadi: ${r.title}\nHamyon ulanishi uzildi, ijarachi uni qayta joylay olmaydi.\n\nUsernameni ijarachi profilidan olish:\n1) Havolani oching: https://fragment.com/username/${r.title.replace(/^@/, '')}\n2) Telegram hisobingiz bilan kiring\n3) «Assigned to» bo'limida boshqa hisobga o'tkazing yoki olib tashlang`));
    });
  } catch (e) { console.error('sweep', e); }
}, 60_000).unref();

if (realBot) {
  await realBot.api.setMyCommands([{ command: 'start', description: 'Bozorni ochish' }, { command: 'help', description: 'Yordam' }]).catch(() => {});
  if (config.baseUrl) await realBot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Bozor', web_app: { url: config.baseUrl } } }).catch(() => {});
  realBot.start({ onStart: me => console.log(`Bot @${me.username} ishga tushdi`) });
}
