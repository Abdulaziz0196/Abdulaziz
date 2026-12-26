import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { buildApi } from '../server/api.ts'; import { config } from '../server/config.ts'; import { signInitData } from '../server/auth.ts'; import { makeStarGifts } from '../server/stargifts.ts';
test('50 Stars Pro uchun 9 700, haftasiga 1 marta; tannarx oshsa yoki Pro bo\'lmasa oddiy narx', async () => {
  config.botToken ||= '1:T'; process.env.MARKETAPP_TOKEN = 't'; let cost50 = 10500; const bought: number[] = [];
  const svc = makeService(openDb(':memory:'), () => {}), som = (n: number, sub: boolean) => Math.ceil(cost50 / 50 * n * (sub ? 1.05 : 1.15) / 100) * 100;
  const pay: any = { fragSom: async (k: string, n: number, s = false) => k === 'stars' ? som(n, s) : 200000, fragCost: async (_k: string, n: number) => cost50 / 50 * n, fragRecipient: async () => ({ name: 'A' }), dry: () => false, fragBuy: async (_k: string, _t: string, n: number) => { bought.push(n); return 1; } };
  const app = buildApi(svc, '/nonexistent', undefined, undefined, null, undefined, { pay, sync: {} as any });
  for (const id of [2, 3]) { svc.upsertUser({ id, first_name: 'U' }); svc.adjustBalance(id, 200_000, 't'); } svc.run('UPDATE users SET sub_until=? WHERE id=2', Math.floor(Date.now() / 1000) + 9e5);
  const req = async (id: number, method: any, url: string, payload?: any) => { const r = await app.inject({ method, url: '/api' + url, headers: { 'x-init-data': signInitData({ id, first_name: 'U' }, config.botToken) }, payload }); return { c: r.statusCode, j: r.json() }; };
  const cat = async (id: number) => { const j = (await req(id, 'GET', '/fragment/catalog')).j; return [j.stars[0].price, j.stars[1].price, j.pro50, j.promo]; };
  const buy = (id: number, price?: number) => req(id, 'POST', '/fragment/order', { kind: 'stars', n: 50, target: '@tester', price }), bal = (id: number) => svc.user(id)!.balance;
  assert.deepEqual(await cat(2), [9700, 22100, 0, true]); assert.deepEqual(await cat(3), [12100, 24200, 9700, false]);
  assert.deepEqual((await Promise.all([buy(2, 9700), buy(2, 9700)])).map(r => r.c).sort(), [200, 409]); assert.equal(bal(2), 190_300);
  assert.equal((await cat(2))[0], 11100); assert.equal((await buy(2, 11100)).c, 200); assert.equal(bal(2), 179_200);
  assert.equal((await buy(3)).c, 200); assert.equal(bal(3), 187_900);
  svc.run('UPDATE orders SET created_at=created_at-8*86400'); assert.equal((await cat(2))[0], 9700); cost50 = 11300; assert.equal((await cat(2))[0], 11900); assert.equal((await buy(2, 9700)).c, 409); assert.equal(bal(2), 179_200);
  cost50 = 8800; svc.run("INSERT INTO settings(key,value) VALUES('stars50_pro','9700')"); assert.equal((await cat(2))[0], 9300, 'oddiy Pro narx arzon bo\'lsa o\'shanisi'); assert.equal(bought.length, 3);
  svc.run("INSERT INTO settings(key,value) VALUES('star_som_auto','200')"); const g = makeStarGifts(null, "", svc); assert.deepEqual([g.price(100), g.price(100, true)], [25000, 22000]); svc.run("UPDATE settings SET value='0' WHERE key='stars50_pro'"); assert.equal(g.price(100, true), 21000);
});
