import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeFragWatch } from '../server/fragwatch.ts';
const rig = () => {
  const svc = makeService(openDb(':memory:'), () => {}), told: string[] = []; svc.upsertUser({ id: 2, first_name: 'Ali' }); svc.adjustBalance(2, 100_000, 't');
  let now = Math.floor(Date.now() / 1000), txs: any[] = [], fail = false; const t0 = now;
  const w = makeFragWatch(svc, async () => 'W', a => a.toLowerCase(), t => told.push(t), (async () => { if (fail) return new Response('', { status: 500 }); return Response.json({ transactions: [...txs].reverse() }); }) as any, () => now, 0);
  const st = (id: number) => svc.get<any>('SELECT status s FROM orders WHERE id=?', id).s, bal = () => svc.user(2)!.balance;
  const out = (dt: number, dest: string, nano: number, text = '') => txs.push({ hash: 'h' + txs.length, lt: txs.length + 1, utime: t0 + dt, in_msg: {}, out_msgs: [{ value: nano, destination: { address: dest }, decoded_body: { text } }] });
  const inn = (dt: number, src: string, nano: number) => txs.push({ hash: 'h' + txs.length, lt: txs.length + 1, utime: t0 + dt, in_msg: { value: nano, source: { address: src } }, out_msgs: [] });
  const buy = () => { const o = svc.createDirectOrder(2, '50 Stars', 10_000, '@emel'); w.begin(o.id, 'FR', 5e8); w.sent(o.id); return o.id; };
  return { svc, w, told, st, bal, out, inn, buy, go: (s: number) => { now += s; return w.tick(); }, fail: (v: boolean) => { fail = v; } };
};
test("Stars faqat TON zanjirda ko'ringach «bajarildi» bo'ladi; ikki bir xil buyurtma bitta to'lovni bo'lishmaydi", async () => {
  const x = rig(), a = x.buy(), b = x.buy(); await x.go(20); assert.equal(x.st(a), 'pending');
  x.out(25, 'fr', 5e8); await x.go(6); assert.equal(x.st(a), 'done'); assert.equal(x.st(b), 'pending'); assert.equal(x.bal(), 80_000);
  await x.go(60); assert.equal(x.w.state(a)!.state, 'ok');
  x.fail(true); await assert.rejects(x.go(900)); assert.equal(x.st(b), 'pending', "zanjir o'qilmasa pul qaytarilmaydi");
  x.fail(false); await x.go(12); assert.equal(x.st(b), 'refunded'); assert.equal(x.bal(), 90_000); assert.match(x.told[0], /ketmagan[\s\S]*avtomatik qaytarildi/);
});
test("TON qaytib kelsa mijozga pul qaytadi", async () => {
  const x = rig(), a = x.buy(); x.out(5, 'FR', 5e8); await x.go(8); assert.equal(x.st(a), 'done'); x.inn(15, 'FR', 4.9e8); await x.go(12); assert.match(x.told[0], /avtomatik qaytarildi/); assert.equal(x.st(a), 'refunded'); assert.equal(x.bal(), 100_000);
});
test("eski «bajarildi»: bormagani topiladi, egasi qaytaradi yoki qayta yuboradi, bir marta", async () => {
  const x = rig(), old = () => { const o = x.svc.createDirectOrder(2, '50 Stars', 10_000, '@emel'); x.svc.decideOrder(o.id, true); x.svc.run('INSERT INTO settings(key,value) VALUES(?,?)', `ocost_${o.id}`, '9000'); return o.id; };
  x.inn(-9000, 'Z', 1e9); const a = old(), b = old(); await x.go(5); assert.equal(x.w.state(a)!.state, 'none'); assert.match(x.told[0], /@emel[\s\S]*BORMAGAN/); assert.equal(x.bal(), 80_000, "o'zi qaytarmaydi, egasi hal qiladi");
  x.w.undo(a); assert.equal(x.bal(), 90_000); assert.throws(() => x.w.undo(a)); assert.equal(x.st(a), 'refunded');
  const bought: any[] = [], f = async (k: string, t: string, n: number, bf: any) => { bf('FR', 5e8); bought.push([k, t, n]); };
  const r = await Promise.allSettled([x.w.resend(b, f), x.w.resend(b, f)]); assert.deepEqual(r.map(z => z.status), ['fulfilled', 'rejected']); assert.deepEqual(bought, [['stars', '@emel', 50]]);
  x.out(10, 'FR', 5e8); await x.go(80); assert.equal(x.w.state(b)!.state, 'ok'); assert.throws(() => x.w.undo(b)); await x.go(700); assert.equal(x.told.length, 2);
  const y = rig(), o = y.svc.createDirectOrder(2, '50 Stars', 10_000, '@emel'); y.svc.decideOrder(o.id, true); y.svc.run('INSERT INTO settings(key,value) VALUES(?,?)', `ocost_${o.id}`, '9000'); y.out(3, 'FR', 5e8, '50 Telegram Stars Ref#a'); await y.go(5); assert.equal(y.w.state(o.id)!.state, 'ok'); assert.equal(y.told.length, 0);
});
test("foyda va tahlil: Stars, VPN, Pro hammasi kiradi, tekin berilgan pul ayriladi, tannarxsizi qo'shilmaydi", () => {
  const { svc } = rig(), buy = (t: string, p: number, c = 0) => { const o = svc.createDirectOrder(2, t, p, '@a'); svc.decideOrder(o.id, true); if (c) svc.run('INSERT INTO settings(key,value) VALUES(?,?)', `ocost_${o.id}`, String(c)); };
  buy('50 Stars', 11_000, 10_000); buy('VPN: 30 kun', 20_000); buy('Raqam: X', 5_000); svc.buySub(2); svc.run("INSERT INTO ledger(user_id,amount,kind,note,created_at) VALUES(2,300,'promo','',unixepoch())");
  const sub = svc.deals().find(d => d.cat === 'Pro obuna')!.total, s = svc.sales(7), a = svc.analytics();
  assert.ok(sub > 0); assert.equal(s.profit, 1_000 + 20_000 + sub - 300); assert.equal(s.unknown, 1); assert.equal(s.count, 4); assert.equal(a.periods.today.income, s.profit); assert.equal(a.periods.today.sales, 4); assert.equal(a.periods.today.rentals, 0); assert.equal(a.periods.today.turnover, s.total);
});
test("hamyon almashgan bo'lsa «bormagan» demaydi; TON yo'ldaligida qo'lda pul qaytarilmaydi; hisobot tozalansa buyurtmalar ham 0", async () => {
  const x = rig(), o = x.svc.createDirectOrder(2, '50 Stars', 10_000, '@a'); x.svc.decideOrder(o.id, true); x.svc.run('INSERT INTO settings(key,value) VALUES(?,?)', `ocost_${o.id}`, '9000'); await x.go(5); assert.equal(x.w.state(o.id)!.state, 'check'); assert.equal(x.told.length, 0);
  const a = x.buy(); assert.throws(() => x.svc.decideOrder(a, false), /yo'lda/); await x.go(800); assert.equal(x.st(a), 'refunded');
  assert.equal(x.svc.sales(0).count, 1); x.svc.run('UPDATE orders SET created_at=created_at-5'); x.svc.reset(true); assert.equal(x.svc.sales(0).count, 0); assert.equal(x.svc.stats().turnover, 0);
});
