'use strict';
// Every amount is an integer number of Telegram Stars (XTR). Change values with env vars.
const env = process.env;
const list = v => (v || '').split(',').map(x => x.trim()).filter(Boolean);
module.exports = {
  demo: env.DEMO_MODE === '1' || !env.BOT_TOKEN,        // no bot token: local demo with fake Telegram
  port: Number(env.PORT || 3000),
  dbFile: env.DB_FILE || 'gift-arenda.db',
  botToken: env.BOT_TOKEN || '',
  baseUrl: (env.BASE_URL || '').replace(/\/$/, ''),     // public https address of this server (Mini App URL)
  webhookSecret: env.WEBHOOK_SECRET || '',               // set it to use a webhook instead of long polling
  adminIds: list(env.ADMIN_IDS).map(Number),
  commissionPct: Number(env.COMMISSION_PCT || 10),       // platform share of each rental price
  minTopup: Number(env.MIN_TOPUP || 10),
  maxTopup: Number(env.MAX_TOPUP || 100000),
  minWithdraw: Number(env.MIN_WITHDRAW || 100),
  maxDays: Number(env.MAX_DAYS || 30),
  returnGraceMs: Number(env.RETURN_GRACE_HOURS || 24) * 3600e3, // after this the renter's deposit goes to the owner
  retryMs: Number(env.RETRY_MINUTES || 5) * 60e3,
  remindBeforeMs: 3600e3,
  manualConfirmMs: 24 * 3600e3,                          // owner must hand over a username/number within this time
  tickMs: 20e3,
  initDataTtlS: 24 * 3600,
  loginCodeTtlMs: 10 * 60e3,
  sessionTtlMs: 60 * 24 * 3600e3,
  refPct: Number(env.REF_PCT || 20),                     // share of the platform fee paid to whoever invited the renter
  servicePct: Number(env.SERVICE_PCT || 10),             // markup on Telegram gifts and Premium bought through the bot
  support: (env.SUPPORT_USERNAME || '').replace(/^@/, ''), // Telegram username for help requests
};
