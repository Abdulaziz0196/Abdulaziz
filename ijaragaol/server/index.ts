import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { config } from './config.ts';
import { openDb } from './db.ts';
import { makeService } from './service.ts';
import { buildApi } from './api.ts';
import { makeBot, makeNotifier } from './bot.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const db = openDb(config.dbFile);

if (!config.botToken && !config.devMode) { console.error('BOT_TOKEN kerak (yoki lokal sinov uchun DEV_MODE=1)'); process.exit(1); }
if (!config.devMode && (!config.adminPassword || config.sessionSecret === 'dev-secret-change-me')) console.warn('⚠ ADMIN_PASSWORD va SESSION_SECRET ni sozlang, aks holda admin panel yopiq/ishonchsiz.');

let notify: (u: number, t: string) => void = () => {};
const svc = makeService(db, (u, t) => notify(u, t));
const realBot = config.botToken ? makeBot(svc, root) : null;
notify = makeNotifier(realBot);

const app = buildApi(svc, join(root, 'web', 'dist'), join(dirname(config.dbFile), 'uploads'),
  realBot ? async (uid, chat) => { const m = await realBot.api.getChatMember(chat, uid); return !['left', 'kicked'].includes(m.status); } : undefined);
await app.listen({ port: config.port, host: '0.0.0.0' });
console.log(`IjaragaOl http://localhost:${config.port}${config.devMode ? '  (DEV_MODE)' : ''}`);

setInterval(() => { try { svc.sweep(); } catch (e) { console.error('sweep', e); } }, 60_000).unref();

if (realBot) {
  await realBot.api.setMyCommands([{ command: 'start', description: 'Bozorni ochish' }, { command: 'help', description: 'Yordam' }]).catch(() => {});
  if (config.baseUrl) await realBot.api.setChatMenuButton({ menu_button: { type: 'web_app', text: 'Bozor', web_app: { url: config.baseUrl } } }).catch(() => {});
  realBot.start({ onStart: me => console.log(`Bot @${me.username} ishga tushdi`) });
}
