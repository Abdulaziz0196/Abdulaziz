'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const cfg = require('./config');
const { openAsync } = require('./db');
const { Marzban } = require('./marzban');
const { Core } = require('./core');
const { createBot, rub } = require('./bot');
const { createApi } = require('./api');

const { webhookCallback } = require('grammy');

for (const k of ['botToken']) if (!cfg[k]) { console.error(`.env to'ldirilmagan: ${k}`); process.exit(1); }

(async () => {
const core = new Core({ db: await openAsync(cfg.dbPath), marzban: new Marzban(cfg.mz), defaultRate: cfg.defaultRate });
const bot = createBot({ cfg, core });
const api = createApi({ cfg, core, tgApi: bot.api });
// Telegram webhook yo'li: tokendan olingan sir (tashqaridan topib bo'lmaydi)
const tgPath = '/tg/' + crypto.createHash('sha256').update(cfg.botToken).digest('hex').slice(0, 32);
const tgSecret = crypto.createHash('sha256').update('secret:' + cfg.botToken).digest('hex').slice(0, 48);
const tgHandle = cfg.publicUrl ? webhookCallback(bot, 'http', { secretToken: tgSecret }) : null;

// Humo avtomatik to'lov webhook: sizning Humo tekshiruvchi dastur POST {"amount": 30045} yuboradi,
// sarlavha: x-secret: <WEBHOOK_SECRET>
function safeEq(a, b) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); }
http.createServer(async (req, res) => {
  const end = (c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/health') return end(200, { ok: true });
  if (tgHandle && req.method === 'POST' && req.url === tgPath) return tgHandle(req, res);
  if (await api.handle(req, res) !== false) return;
  if (req.method !== 'POST' || req.url !== '/webhook/humo') return end(404, {});
  if (!cfg.webhookSecret || !safeEq(String(req.headers['x-secret'] || ''), cfg.webhookSecret)) return end(403, {});
  let body = ''; req.on('data', (c) => { body += c; if (body.length > 10000) req.destroy(); });
  req.on('end', () => {
    try {
      const amount = Math.round(Number(JSON.parse(body).amount));
      if (!(amount > 0)) return end(400, { error: 'amount' });
      const r = core.matchHumo(amount);
      if (r) bot.api.sendMessage(r.inv.user_id, `✅ To'lov keldi: +${rub(r.kopeks)} balansga tushdi.`).catch(() => {});
      end(200, { matched: !!r });
    } catch { end(400, { error: 'json' }); }
  });
}).listen(cfg.port, () => console.log(`http :${cfg.port}`));

if (cfg.publicUrl) {
  // xato bo'lsa ham server ishlab turadi (/health), 1 daqiqadan keyin qayta urinadi
  const hook = async () => {
    try {
      await bot.init();
      await bot.api.setWebhook(cfg.publicUrl + tgPath, { secret_token: tgSecret });
      console.log(`bot @${bot.botInfo.username} webhook rejimida: ${cfg.publicUrl}/tg/…`);
      bot.setupUi();
    } catch (e) { console.error('webhook o\'rnatilmadi (token yoki PUBLIC_URL ni tekshiring):', e.message); setTimeout(hook, 60e3).unref(); }
  };
  await hook();
} else {
  bot.start({ onStart: (me) => { console.log(`bot @${me.username} polling rejimida ishga tushdi`); bot.setupUi(); } });
}
bot.startReminders();
})().catch((e) => { console.error('ishga tushmadi:', e); process.exit(1); });
