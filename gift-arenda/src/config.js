'use strict';
// Every amount is an integer number of so'm (UZS). Telegram Stars are converted at STAR_RATE so'm per ⭐.
const env = process.env;
const list = v => (v || '').split(',').map(x => x.trim()).filter(Boolean);
module.exports = {
  demo: env.DEMO_MODE === '1' || !env.BOT_TOKEN,        // no bot token: local demo with fake Telegram
  port: Number(env.PORT || 3000),
  dbFile: env.DB_FILE || 'gift-arenda.db',
  botToken: env.BOT_TOKEN || '',
  baseUrl: (env.BASE_URL || '').replace(/\/$/, ''),     // public https address of this server (Mini App URL)
  webhookSecret: env.WEBHOOK_SECRET || '',               // set it to use a webhook instead of long polling
  adminPassword: env.ADMIN_PASSWORD || '',                // password sign-in for /admin (set it in /etc/gift-arenda.env)
  openMarket: env.OPEN_MARKET === '1',                     // 1: every user may list items; default: only administrators sell
  adminIds: list(env.ADMIN_IDS).map(Number),
  commissionPct: Number(env.COMMISSION_PCT || 10),       // platform share of each rental price
  starRate: Number(env.STAR_RATE || 250),                // so'm credited per Telegram Star paid
  minTopup: Number(env.MIN_TOPUP || 5000),
  maxTopup: Number(env.MAX_TOPUP || 5000000),
  minWithdraw: Number(env.MIN_WITHDRAW || 20000),
  minMinutes: Number(env.MIN_MINUTES || 10),             // shortest rental (10 min is handy for testing)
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
