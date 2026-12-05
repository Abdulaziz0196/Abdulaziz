'use strict';
const fs = require('node:fs');
const path = require('node:path');
// .env faylini o'qiydi (hosting panelida o'zgaruvchilar berilgan bo'lsa, ular ustun turadi)
(function loadEnv() {
  const f = process.env.ENV_FILE || path.join(__dirname, '..', '.env');
  if (!fs.existsSync(f)) return;
  for (const line of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let v = m[2].trim();
    if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1); else v = v.replace(/\s+#.*$/, '');
    process.env[m[1]] = v;
  }
})();
const env = process.env;
const list = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
module.exports = {
  botToken: env.BOT_TOKEN, botUsername: env.BOT_USERNAME || 'GegoVPN_bot',
  adminIds: list(env.ADMIN_IDS).map(Number),
  mz: { url: env.MARZBAN_URL, user: env.MARZBAN_USER, pass: env.MARZBAN_PASS,
    inbounds: list(env.MARZBAN_VLESS_INBOUNDS), flow: env.MARZBAN_FLOW ?? 'xtls-rprx-vision' },
  defaultRate: Number(env.DEFAULT_RATE || 150),
  // Mini App manzili: bo'sh bo'lsa PUBLIC_URL/app
  webappUrl: env.WEBAPP_URL || (env.PUBLIC_URL ? env.PUBLIC_URL.replace(/\/+$/, '') + '/app' : ''),
  // hosting (cPanel/Passenger) o'z portini PORT orqali beradi
  port: env.PORT || Number(env.HTTP_PORT || 8080),
  // Telegram webhook: hostingda shart (doimiy jarayon o'chiriladi). Bo'sh bo'lsa polling.
  publicUrl: (env.PUBLIC_URL || '').replace(/\/+$/, ''), webhookSecret: env.WEBHOOK_SECRET || '',
  pay: { humoCard: env.HUMO_CARD, humoOwner: env.HUMO_OWNER, uzCard: env.UZ_MANUAL_CARD,
    ruCard: env.RU_MANUAL_CARD, ruOwner: env.RU_MANUAL_OWNER },
  support: env.SUPPORT_USERNAME || '',
  // ilovani yuklab olish sahifasi (APK)
  siteUrl: env.SITE_URL || 'https://abdulaziz0196.github.io/Abdulaziz/gegovpn/',
  countries: list(env.COUNTRIES || 'Germany,Finland,Netherlands,Turkey,Kazakhstan,USA'),
  dbPath: env.DB_PATH || './data/gegovpn.db',
};
