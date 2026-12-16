// Demo data for local development. Usage: DEV_MODE=1 npm run seed
import { config } from './config.ts';
import { openDb } from './db.ts';
import { makeService } from './service.ts';

const db = openDb(config.dbFile);
const svc = makeService(db);
if (svc.get('SELECT 1 FROM listings')) { console.log('Baza bo\'sh emas, seed o\'tkazib yuborildi.'); process.exit(0); }

svc.upsertUser({ id: 1, first_name: 'Demo egasi', username: 'demo_owner' });
const L = (kind: any, title: string, subtitle: string, price: number, min: number, max: number, meta: object = {}) =>
  svc.saveListing(1, { kind, title, subtitle, price_per_day: price, min_days: min, max_days: max, meta: JSON.stringify(meta) });

L('username', '@zipona', 'Username', 473, 1, 77);
L('username', '@xxxx8h', 'Username', 890, 1, 30);
L('username', '@waw_waw_waw', 'Username', 310, 1, 30);
L('gift', 'Lol Pop #395223', 'Lol Pop · Mystic Pearl', 363, 2, 180, { model: 'Bitter Lemon', backdrop: 'Mystic Pearl', symbol: 'Magic Wand', color: '#c0728a' });
L('gift', 'Clover Pin #68016', 'Clover Pin · Satin Gold', 425, 1, 60, { backdrop: 'Satin Gold', color: '#a8873f' });
L('gift', 'Heroic Helmet #761', 'Heroic Helmet · Moonstone', 1970, 1, 30, { backdrop: 'Moonstone', color: '#6d98a8' });
L('number', '+888 0123 4567', 'Anonim raqam', 1200, 1, 30);
L('number', '+888 7777 0001', 'Anonim raqam', 2500, 1, 30);
console.log('Demo e\'lonlar qo\'shildi.');
