import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeStarGifts } from '../server/stargifts.ts';

const fakeBot = (sent: any[]) => ({ api: {
  getAvailableGifts: async () => ({ gifts: [{ id: 'g2', star_count: 100, sticker: { emoji: '🧸', thumbnail: { file_id: 'th' } } }, { id: 'g1', star_count: 15, sticker: { emoji: '❤️' } }, { id: 'g0', star_count: 50, remaining_count: 0, sticker: { emoji: '🚫' } }] }),
  sendGift: async (uid: number, id: string) => { sent.push([uid, id]); },
} }) as any;

test('star gifts: list sorted, sold out hidden, price = stars * 200 * 1.30 rounded up to 100', async () => {
  const svc = makeService(openDb(':memory:'));
  const sg = makeStarGifts(fakeBot([]), 'T', svc);
  const l = await sg.list();
  assert.deepEqual(l.map(g => g.id), ['g1', 'g2']);
  assert.equal(sg.price(15), 3900);   // 15*200*(1.25+0.05 aksiya ulushi) = 3900
  assert.equal(sg.price(100), 26000);
  svc.run("INSERT INTO settings(key,value) VALUES('star_som','250'),('gift_markup','30')");
  assert.equal(sg.price(100), 33800);
});

test('direct order charges balance, refund returns it', async () => {
  const svc = makeService(openDb(':memory:'));
  svc.upsertUser({ id: 5, first_name: 'A' });
  svc.adjustBalance(5, 10000, 't');
  assert.throws(() => svc.createDirectOrder(5, 'x', 20000, '@a'), /Balans yetmaydi/);
  const o = svc.createDirectOrder(5, 'gift', 3800, '@a');
  assert.equal(svc.user(5)!.balance, 6200);
  svc.decideOrder(o.id, false);
  assert.equal(svc.user(5)!.balance, 10000);
});
