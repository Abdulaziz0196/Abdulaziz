'use strict';
const env = process.env;
const list = (s) => (s || '').split(',').map((x) => x.trim()).filter(Boolean);
module.exports = {
  botToken: env.BOT_TOKEN, botUsername: env.BOT_USERNAME || 'GegoVPN_bot',
  adminIds: list(env.ADMIN_IDS).map(Number),
  mz: { url: env.MARZBAN_URL, user: env.MARZBAN_USER, pass: env.MARZBAN_PASS,
    inbounds: list(env.MARZBAN_VLESS_INBOUNDS), flow: env.MARZBAN_FLOW ?? 'xtls-rprx-vision' },
  defaultRate: Number(env.DEFAULT_RATE || 150),
  webappUrl: env.WEBAPP_URL || '',
  port: Number(env.HTTP_PORT || 8080), webhookSecret: env.WEBHOOK_SECRET || '',
  pay: { humoCard: env.HUMO_CARD, humoOwner: env.HUMO_OWNER, uzCard: env.UZ_MANUAL_CARD,
    ruCard: env.RU_MANUAL_CARD, ruOwner: env.RU_MANUAL_OWNER },
  support: env.SUPPORT_USERNAME || '',
  countries: list(env.COUNTRIES || 'Germany,Finland,Netherlands,Turkey,Kazakhstan,USA'),
  dbPath: env.DB_PATH || './data/gegovpn.db',
};
