import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';

const env = process.env;
const num = (v: string | undefined, d: number) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);

export const config = {
  botToken: env.BOT_TOKEN || '',
  baseUrl: (env.BASE_URL || '').replace(/\/$/, ''),
  adminIds: (env.ADMIN_IDS || '').split(',').map(s => Number(s.trim())).filter(Boolean),
  adminPassword: env.ADMIN_PASSWORD || '',
  sessionSecret: env.SESSION_SECRET || 'dev-secret-change-me',
  port: num(env.PORT, 3000),
  dbFile: env.DB_FILE || './data/ijaragaol.db',
  serviceFee: num(env.SERVICE_FEE, 1800),
  ownerCommissionPct: num(env.OWNER_COMMISSION_PCT, 40), // platform's share of the net profit (owner gets the rest: 60/40)
  vatPct: num(env.VAT_PCT, 0), // QQS: paid off the top of the rent before the split
  referralBonus: num(env.REFERRAL_BONUS, 1000),
  deliveryTimeoutHours: num(env.DELIVERY_TIMEOUT_HOURS, 24),
  devMode: env.DEV_MODE === '1',
  botUsername: env.BOT_USERNAME || 'IjaragaOl_bot',
};

export function ensureDbDir(file: string) {
  if (file !== ':memory:') mkdirSync(dirname(file), { recursive: true });
}
