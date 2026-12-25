import { test } from 'node:test'; import assert from 'node:assert/strict';
import { Address } from '@ton/ton';
import { openDb } from '../server/db.ts'; import { makeService, AppError } from '../server/service.ts'; import { makeFragWatch } from '../server/fragwatch.ts'; import { makeTonSell } from '../server/tonsell.ts';
const mkA = (b: number) => new Address(0, Buffer.alloc(32, b)), W = mkA(9), A = mkA(1), str = (a: Address, bounceable = false) => a.toString({ bounceable });
const flush = () => new Promise(r => setTimeout(r, 5));
const rig = (have = 50e9) => {
  const told: string[] = [], svc = makeService(openDb(':memory:'), () => {}), pays: any[] = [], txs: any[] = []; svc.upsertUser({ id: 2, first_name: 'Ali' });
  let now = Math.floor(Date.now() / 1000), rate = 17_000, boom: any = null, acc: any = {}; const t0 = now;
  const pay = { dry: () => false, address: async () => str(W), sendTon: async (to: string, nano: number, memo: string) => { if (boom) throw boom; pays.push([to, nano, memo]); } };
  const watch = makeFragWatch(svc, pay.address, a => Address.parse(a).toRawString(), t => told.push(t), (async () => Response.json({ transactions: [...txs].reverse() })) as any, () => now, 0);
  const ts = makeTonSell(svc, pay, watch, t => told.push(t), (async (u: any) => Response.json(String(u).includes(str(W)) ? { balance: have } : acc)) as any, async () => rate, () => now);
  svc.run("INSERT INTO settings(key,value) VALUES('ton_sell_add','3000')");
  const pay2 = (n: number) => { const id = svc.requestTopup(2, n, 'test').id; svc.decideTopup(id, true); };
  return { svc, ts, watch, told, pays, pay2, bal: () => svc.user(2)!.balance, rate: (r: number) => { rate = r; }, boom: (e: any) => { boom = e; }, acc: (a: any) => { acc = a; }, have: (n: number) => { have = n; }, go: (s: number) => { now += s; return watch.tick(); },
    out: (dt: number, dest: Address, nano: number) => txs.push({ hash: 'h' + txs.length, lt: txs.length + 1, utime: t0 + dt, in_msg: {}, out_msgs: [{ value: nano, destination: { address: dest.toRawString() } }] }),
    inn: (dt: number, src: Address, nano: number) => txs.push({ hash: 'h' + txs.length, lt: txs.length + 1, utime: t0 + dt, in_msg: { value: nano, source: { address: src.toRawString() } }, out_msgs: [] }) };
};
test("narx = kurs + 3 000; TON yuboriladi, zanjirda ko'ringach bajariladi, foyda hisobga kiradi", async () => {
  const x = rig(); x.pay2(100_000); const i = await x.ts.info(2); assert.equal(i.price, 20_000); assert.equal(i.max, 5);
  const o = await x.ts.order(2, { ton: 1.5, address: str(A, true), memo: '12345', price: 30_000 }); assert.equal(o.status, 'pending'); await flush();
  assert.deepEqual(x.pays, [[str(A), 1.5e9, '12345']]); assert.equal(x.bal(), 70_000);
  x.out(3, A, 1.5e9); await x.go(8); assert.equal(x.ts.one(2, o.id).status, 'done'); assert.throws(() => x.ts.one(3, o.id));
  // Mijoz shu hamyondan darhol bizga TON yuborsa ham (balans to'ldirish), pul qaytarilmaydi
  x.inn(12, A, 1.5e9); await x.go(15); await x.go(60); assert.equal(x.ts.one(2, o.id).status, 'done'); assert.equal(x.bal(), 70_000);
  const d = x.svc.deals()[0]; assert.equal(d.cat, 'TON'); assert.equal(d.total, 30_000); assert.ok(d.profit > 4_000 && d.profit < 4_500, String(d.profit));
});
test("kurs oshsa eski narxda sotilmaydi, kurs yo'q bo'lsa umuman sotilmaydi; ega qimmat olgan bo'lsa o'sha narxdan", async () => {
  const x = rig(); x.pay2(100_000); x.rate(18_000); await assert.rejects(x.ts.order(2, { ton: 1, address: str(A), price: 20_000 }), /Kurs o'zgardi/); await assert.rejects(x.ts.order(2, { ton: 1, address: str(A) }), /Kurs o'zgardi/);
  x.rate(0); await assert.rejects(x.ts.order(2, { ton: 1, address: str(A), price: 99_999 }), /kursini/); assert.equal((await x.ts.info(2)).max, 0); assert.equal(x.bal(), 100_000); assert.equal(x.pays.length, 0);
  x.rate(17_000); x.svc.run("INSERT INTO settings(key,value) VALUES('ton_buy_add','1500')"); assert.equal((await x.ts.info(2)).price, 21_500); x.rate(16_000); assert.equal((await x.ts.info(2)).price, 20_500);
});
test('manzil: xato, testnet, o\'zimizniki, token; birjaga memo majburiy', async () => {
  const x = rig(); x.pay2(100_000); const buy = (address: string, memo = '') => x.ts.order(2, { ton: 1, address, memo, price: 20_000 }), s = str(A);
  for (const bad of ['', 'ali.ton', s.slice(0, 47), s.slice(0, 20) + (s[20] === 'A' ? 'B' : 'A') + s.slice(21), A.toString({ testOnly: true }), new Address(-1, Buffer.alloc(32, 1)).toString()]) await assert.rejects(buy(bad), AppError);
  await assert.rejects(buy(str(W)), /bizning hamyon/); x.acc({ interfaces: ['jetton_master'] }); await assert.rejects(buy(s), /token manzili/);
  x.acc({ memo_required: true }); await assert.rejects(buy(s), /memo/); await assert.rejects(buy(s, '<b>1'), /Memo/); await buy(s, '777'); assert.equal(x.bal(), 80_000);
});
test("bonus pulga TON berilmaydi; olingan TON ayriladi, qaytgani yana qo'shiladi", async () => {
  const x = rig(); x.pay2(30_000); x.svc.run("INSERT INTO ledger(user_id,amount,kind,note,created_at) VALUES(2,50000,'promo','',1)"); x.svc.run('UPDATE users SET balance=balance+50000 WHERE id=2');
  assert.equal(x.ts.real(2), 30_000); await assert.rejects(x.ts.order(2, { ton: 2, address: str(A), price: 40_000 }), /bonus pulga emas/);
  await x.ts.order(2, { ton: 1, address: str(A), price: 20_000 }); assert.equal(x.ts.real(2), 10_000); await flush(); await x.go(800); assert.equal(x.ts.real(2), 30_000); assert.equal(x.bal(), 80_000);
  x.svc.reset(true); assert.equal(x.ts.real(2), 80_000);
});
test("chegara, zaxira, ikki marta bosish, yuborilmasa pul qaytadi", async () => {
  const x = rig(); x.pay2(900_000); const buy = (ton: number, p = 999_999) => x.ts.order(2, { ton, address: str(A), price: p });
  await assert.rejects(buy(0.4), /Eng kami/); await assert.rejects(buy(-1), /Eng kami/); await assert.rejects(buy(NaN), /Eng kami/); await assert.rejects(buy(6), /ko'pi bilan 5/);
  const r = await Promise.allSettled([buy(1), buy(1)]); await flush(); assert.deepEqual(r.map(z => z.status), ['fulfilled', 'rejected']); assert.equal(x.pays.length, 1);
  x.out(1, A, 1e9); await x.go(5); x.have(3.5e9); await assert.rejects(buy(2), /ko'pi bilan 1\.47/); x.have(2.2e9); await assert.rejects(buy(1), /tugagan/); x.have(50e9);
  x.boom(new AppError('TON yetmaydi')); const b = x.bal(), o = await buy(1); await flush(); assert.equal(x.ts.one(2, o.id).status, 'refunded'); assert.equal(x.bal(), b); assert.match(x.told.at(-1)!, /yuborilmadi/);
  x.boom(Object.assign(new Error('tarmoq'), { sent: true })); const q = await buy(1); await flush(); assert.equal(x.ts.one(2, q.id).status, 'pending', "noaniq: zanjir aytmaguncha pul qaytmaydi"); assert.throws(() => x.svc.decideOrder(q.id, false), /yo'lda/);
  await x.go(900); assert.equal(x.ts.one(2, q.id).status, 'refunded'); x.boom(null);
  x.svc.run("INSERT INTO settings(key,value) VALUES('ton_sell_day','2')"); await assert.rejects(buy(2), /ko'pi bilan 1 TON/);
  x.svc.run("INSERT INTO settings(key,value) VALUES('ton_sell','0')"); await assert.rejects(buy(1), /mavjud emas/); assert.deepEqual(await x.ts.info(2), { on: false });
});
