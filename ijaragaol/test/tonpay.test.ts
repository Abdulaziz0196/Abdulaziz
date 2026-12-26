import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeTonpay } from '../server/tonpay.ts';

function rig() {
  const msgs: [number, string][] = [], al: string[] = [], svc = makeService(openDb(':memory:'), (u, t) => msgs.push([u, t])); svc.upsertUser({ id: 5, first_name: 'Ali' }); svc.upsertUser({ id: 6, first_name: 'Vali' });
  const o = { t: 1_798_000_000, rate: 10_000, chain: [] as any[], fail: false, calls: 0 };
  const f = (async (u: string) => { o.calls++; if (o.fail) return new Response('x', { status: 500 }); const b = Number(/before_lt=(\d+)/.exec(u)?.[1]) || Infinity; return Response.json({ transactions: o.chain.filter(x => x.lt < b).sort((a, b) => b.lt - a.lt).slice(0, 100) }); }) as any;
  const p = makeTonpay(svc, async () => 'UQabc', t => al.push(t), f, () => o.t, async () => o.rate); let lt = 0;
  const pay = (ton: number, text: string | null, x: any = {}, m: any = {}) => o.chain.push({ hash: 'h' + ++lt, lt: lt * 10, utime: o.t, success: true, ...x, in_msg: { msg_type: 'int_msg', value: Math.round(ton * 1e9), bounce: false, bounced: false, decoded_op_name: text === null ? undefined : 'text_comment', decoded_body: text === null ? undefined : { text }, source: { address: '0:s' }, ...m } });
  return { svc, p, o, pay, msgs, al, bal: (u = 5) => svc.user(u)!.balance };
}

test('TON: kurs bozordan 2% past, to\'lov kod bilan bir marta tushadi', async () => {
  const { svc, p, o, pay, msgs, al, bal } = rig(); assert.deepEqual(await p.info(), { on: true, why: '', rate: 9800, min: 0.5, max: 1000 });
  await p.tick(); assert.equal(o.calls, 0, "so'rov bo'lmasa zanjir o'qilmaydi");
  const q = await p.create(5, 1.5); assert.equal(q.amount, 14_700); assert.match(q.code, /^IJ[A-Z2-9]{8}$/); assert.match(q.link, /amount=1500000000&text=IJ/);
  assert.equal((await p.create(5, 1.5)).code, q.code, 'qayta bosilsa shu kod'); assert.throws(() => svc.decideTopup(q.id, true), /hali kelmagan/); assert.equal(bal(), 0);
  pay(1.5, ` ${q.code.toLowerCase()} `); o.t += 30; await p.tick(); assert.equal(bal(), 14_700); assert.equal(p.status(5, q.id).status, 'approved'); assert.throws(() => p.status(6, q.id), /topilmadi/);
  assert.match(msgs.at(-1)![1], /14 700/); assert.match(al[0], /1.5 TON → 14 700/);
  svc.run("DELETE FROM settings WHERE key='ton_lt'"); o.t += 700; await p.tick(); await p.tick(); assert.equal(bal(), 14_700, 'qayta o\'qilsa ham bir marta');
});

test('TON: kam, ortiqcha, kech va ikkinchi to\'lov haqiqatda kelgan puldan hisoblanadi', async () => {
  const { p, o, pay, bal } = rig(); let q = await p.create(5, 2); pay(1, q.code); await p.tick(); assert.equal(bal(), 9800);
  o.rate = 5000; pay(1, q.code); o.t += 700; await p.tick(); assert.equal(bal(), 19_600, 'so\'ralgan 2 TON ichida: ushlangan kurs');
  pay(1, q.code); o.t += 20; await p.tick(); await p.tick(); o.t += 700; await p.tick(); assert.equal(bal(), 19_600 + 4900, 'ortig\'i hozirgi kursda');
});

test('TON: ushlangan kurs faqat so\'ralgan miqdorga va 15 daqiqaga', async () => {
  const { p, o, pay, bal, svc } = rig(); const q = await p.create(5, 1); o.rate = 5000; pay(3, q.code); await p.tick(); assert.equal(bal(), 9800 + 2 * 4900);
  o.rate = 10_000; const k = await p.create(6, 1); o.t += 1100; await p.tick(); assert.equal(svc.get<any>('SELECT status s FROM topups WHERE id=?', k.id).s, 'rejected');
  o.rate = 6000; pay(1, k.code); await p.tick(); assert.equal(bal(6), 5880, 'kech kelgan pul ham yo\'qolmaydi');
});

test('TON: soxta va begona xabarlar pul qo\'shmaydi, kodsizi adminga aytiladi, xatoda hech narsa yo\'qolmaydi', async () => {
  const { p, o, pay, bal, al, svc } = rig(); const q = await p.create(5, 1);
  pay(1, q.code, { success: false }, { bounce: true }); pay(1, q.code, {}, { bounced: true }); pay(1, q.code, {}, { msg_type: 'ext_in_msg' }); pay(1, null, {}, { decoded_op_name: 'jetton_notify', decoded_body: { forward_payload: q.code } }); pay(0.000000001, q.code);
  await p.tick(); assert.equal(bal(), 0); assert.equal(al.length, 0);
  pay(2, 'salom'); o.t += 20; await p.tick(); await p.tick(); assert.equal(bal(), 0); assert.equal(al.length, 1); assert.match(al[0], /KODSIZ/);
  pay(1, q.code, { success: false }); o.fail = true; await assert.rejects(p.tick()); assert.equal(bal(), 0); o.fail = false; await p.tick(); assert.equal(bal(), 9800);
  o.rate = 0; assert.equal((await p.info()).why, 'rate'); await assert.rejects(p.create(5, 1), /kurs/i); const n = q.code; pay(1, n); o.t += 700; await assert.rejects(p.tick()); assert.equal(bal(), 9800); o.rate = 10_000; await p.tick(); assert.equal(bal(), 19_600, 'kurs qaytgach tushadi');
  await assert.rejects(p.create(5, 0.1), /0.5/); await assert.rejects(p.create(5, NaN), /0.5/); await assert.rejects(p.create(5, 5000), /1000/); svc.run("INSERT INTO settings(key,value) VALUES('ton_pay','0')"); await assert.rejects(p.create(5, 1), /o'chiq/);
});

test('TON: 100 tadan ko\'p yangi xabar bo\'lsa ham to\'lov topiladi', async () => {
  const { p, pay, bal } = rig(); const q = await p.create(5, 1); pay(1, q.code); for (let i = 0; i < 130; i++) pay(0.000001, 'spam'); await p.tick(); assert.equal(bal(), 9800);
});
