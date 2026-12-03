'use strict';
const http = require('node:http');
const crypto = require('node:crypto');
const cfg = require('./config');
const { open } = require('./db');
const { Marzban } = require('./marzban');
const { Core } = require('./core');
const { createBot, rub } = require('./bot');
const { createApi } = require('./api');

for (const k of ['botToken']) if (!cfg[k]) { console.error(`.env to'ldirilmagan: ${k}`); process.exit(1); }
const core = new Core({ db: open(cfg.dbPath), marzban: new Marzban(cfg.mz), defaultRate: cfg.defaultRate });
const bot = createBot({ cfg, core });
const api = createApi({ cfg, core });

// Humo avtomatik to'lov webhook: sizning Humo tekshiruvchi dastur POST {"amount": 30045} yuboradi,
// sarlavha: x-secret: <WEBHOOK_SECRET>
function safeEq(a, b) { const x = Buffer.from(a), y = Buffer.from(b); return x.length === y.length && crypto.timingSafeEqual(x, y); }
http.createServer(async (req, res) => {
  const end = (c, o) => { res.writeHead(c, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
  if (req.url === '/health') return end(200, { ok: true });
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
}).listen(cfg.port, () => console.log(`webhook :${cfg.port}`));

bot.start({ onStart: (me) => console.log(`bot @${me.username} ishga tushdi`) });
