'use strict';
// All money is stored as integer so'm. Change values here or with env vars.
const env = process.env;
module.exports = {
  demo: env.DEMO_MODE === '1',                       // public test site: mock gateway + codes shown on screen, fake money only
  production: env.NODE_ENV === 'production' && env.DEMO_MODE !== '1',
  port: Number(env.PORT || 3000),
  dbFile: env.DB_FILE || 'mypay.db',
  // Pay later (nasiya)
  graceDays: Number(env.GRACE_DAYS || 10),        // interest free period
  dailyRateBp: Number(env.DAILY_RATE_BP || 30),   // 30 bp = 0.30% per overdue day, on the unpaid principal
  maxInterestPct: Number(env.MAX_INTEREST_PCT || 100), // total interest never exceeds this % of the principal
  defaultCreditLimit: Number(env.DEFAULT_CREDIT_LIMIT || 1000000),
  // Limits
  minTransfer: 1000, minPay: 500, maxTopup: 50000000,
  otpTtlMs: 5 * 60 * 1000, otpMaxAttempts: 5, otpResendMs: 60 * 1000,
  sessionTtlMs: 30 * 24 * 3600 * 1000,
  eskiz: { email: env.ESKIZ_EMAIL || '', password: env.ESKIZ_PASSWORD || '', from: env.ESKIZ_FROM || '4546' },
  smsProvider: env.SMS_PROVIDER || 'console',      // console | eskiz
  gateway: env.GATEWAY || 'mock',                  // mock | click
  // Click SHOP API (Prepare/Complete). Secrets come from environment variables only.
  click: { serviceId: env.CLICK_SERVICE_ID || '', merchantId: env.CLICK_MERCHANT_ID || '', secretKey: env.CLICK_SECRET_KEY || '' },
  baseUrl: (env.BASE_URL || '').replace(/\/$/, ''),  // public address of this site, used as Click return_url
  testPhones: (env.TEST_PHONES || '').split(',').map(x => x.trim().replace(/^\+?998/, '')).filter(Boolean),
};
