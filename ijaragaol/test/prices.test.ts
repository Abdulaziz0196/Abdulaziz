import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { knowledge } from '../server/ai.ts';
import { makeCalls } from '../server/calls.ts';
import { makePrices, missedText, priceFacts } from '../server/prices.ts';

const rig = async () => {
  config.adminIds = [1]; const sent: [number, string][] = [], svc = makeService(openDb(':memory:'), (u: number, t: string) => { sent.push([u, t]); });
  svc.upsertUser({ id: 1, first_name: 'Ega' }); svc.upsertUser({ id: 2, first_name: 'Ali', username: 'ali' });
  const set = (k: string, v: any) => svc.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', k, String(v));
  const tick = makePrices(svc, { fragSom: async (k, n, sub) => (k === 'stars' ? n * 200 : n * 50_000) * (sub ? 1.05 : 1.15), fragCost: async (_k, n) => n * 200 }, { list: async () => [{ stars: 15, emoji: '🧸' }, { stars: 15, emoji: '❤️' }], price: (n, sub) => n * (sub ? 220 : 260) });
  await tick(); return { svc, set, sent };
};

test('AI narxlarni biladi: Prosiz, Pro va tejash; aytilgan miqdor ham hisoblanadi; eskirgan narx aytilmaydi', async () => {
  const { svc, set } = await rig(); set('smspool_key', 'x'); set('sp_from', '3900|3000');
  svc.run("INSERT INTO donat_packs(game,title,price,price_pro) VALUES('pubgm','60 UC',11000,10500)");
  svc.saveListing(1, { kind: 'username', title: '@arzon', price_per_day: 1000 });
  const t = knowledge(svc, 2, false, '300 stars qancha');
  assert.match(t, /100 Stars: Pro'siz 23 000 so'm, Pro bilan 21 000 so'm \(2 000 so'm tejaydi\)/);
  assert.match(t, /50 Stars \(Pro narxi haftasiga 1 marta\): Pro'siz 11 500 so'm, Pro bilan 9 700 so'm/);
  assert.match(t, /300 Stars \(taxminan\): Pro'siz 69 000/); assert.match(t, /Premium 3 oy/); assert.match(t, /🧸❤️ \(15 ⭐ lik\)/);
  assert.match(t, /@arzon, 1 kun/); assert.match(t, /Pro'siz 3 900 so'm, Pro bilan 3 000/); assert.match(t, /60 UC: Pro'siz 11 000 so'm, Pro bilan 10 500 so'm.*birinchi donatiga/);
  const q = svc.quote(2, svc.get<any>("SELECT id FROM listings WHERE title='@arzon'")!.id, 1); assert.ok(t.replace(/\D/g, '').includes(String(q.total)), 'ijara narxi hisob oynasidagi bilan bir xil');
  svc.run("UPDATE users SET lang='ru' WHERE id=2"); assert.match(priceFacts(svc, 2), /100 Stars: Pro'siz 25 300/); // rus mijozga ustama bilan
  set('hide_pro', 1); assert.doesNotMatch(priceFacts(svc, 2), /Pro bilan/);
  set('price_tab', JSON.stringify({ ...JSON.parse(svc.textSetting('price_tab')), at: 1 })); const old = priceFacts(svc, 2); assert.doesNotMatch(old, /100 Stars/); assert.match(old, /yangilanyapti/);
});

test("telefonni ko'tarmasa: kim, nima uchun tel qilgani va xizmatlar narxi yoziladi", async () => {
  const { svc, sent } = await rig(), c = makeCalls(svc, { call: async () => { throw new Error('javob bermadi'); }, drop: () => {}, online: () => true, later: () => {}, known: () => true }, () => 86400 * 20000 + 7 * 3600);
  c.start([2], 'Raqamlar ishga tushdi.', 1); await c.tick(); const [u, t] = sent.at(-1)!; assert.equal(u, 2);
  assert.match(t, /Ali! Men IjaragaOL botining[\s\S]*Aytmoqchi bo'lganim: Raqamlar ishga tushdi\.\n[\s\S]*• 50 Stars: 11 500 so'm, Pro bilan 9 700 so'm[\s\S]*Pro obuna/); assert.ok(t.length < 3500);
  assert.equal(missedText(svc, 2, 'x').includes('undefined'), false);
});
