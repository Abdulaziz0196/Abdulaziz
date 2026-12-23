import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeReceipts, readSeen, timeFits, type Seen } from '../server/receipt.ts';
const p2 = (n: number) => String(n).padStart(2, '0');
const at = (t: number, h = 5) => { const d = new Date((t + h * 3600) * 1000); return { date: `${p2(d.getUTCDate())}.${p2(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`, time: `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}` }; };
const rig = () => {
  let off = 0; const T0 = Math.floor(Date.now() / 1000), clock = () => Math.floor(Date.now() / 1000) + off, said: string[] = [];
  const svc = makeService(openDb(':memory:')); for (const i of [2, 3]) svc.upsertUser({ id: i, first_name: 'U' + i });
  svc.run("INSERT INTO settings(key,value) VALUES('chek_other','0')");
  const r = makeReceipts(svc, async () => '', t => said.push(t), clock);
  const humo = (ref: string, n: number, t = T0) => r.income(ref, `🎉 Пополнение\n➕ ${n}.00 UZS\n💳 HUMOCARD *1234\n💰 900 000.00 UZS`, t);
  let k = 0; const chek = (uid: number, n: number, o: Partial<Seen> = {}, img = 'rasm' + k++) => { const t = svc.requestTopup(uid, n, 'chek'); r.keep(t.id, Buffer.from(img), { receipt: true, ok: true, amount: n, rub: 0, text: '', ...at(T0), ...o }); return t.id; };
  return { svc, r, T0, said, humo, chek, go: (s: number) => { off = s; r.tick(); }, bal: (u: number) => svc.user(u)!.balance };
};
test('pul kartaga tushgan va chek mos: bir marta qo\'shiladi; bitta kirim ikki chekka ishlamaydi', () => {
  const x = rig(); assert.equal(x.humo('a', 74300), true); assert.equal(x.humo('a', 74300), false); x.chek(2, 74300); x.chek(3, 74300);
  x.go(10); assert.equal(x.bal(2), 0); // avto-to'lov oldin olsin
  x.go(200); assert.equal(x.bal(2), 74300); assert.equal(x.bal(3), 0); x.go(260); assert.equal(x.bal(2) + x.bal(3), 74300);
  x.go(1000); assert.equal(x.bal(3), 0); assert.match(x.said.at(-1)!, /o'zi tasdiqlanmadi/); const n = x.said.length; x.go(1100); assert.equal(x.said.length, n);
});
test('soxta yoki mos kelmagan chek pul bermaydi', () => {
  for (const [o, humo] of [[{}, false], [{ receipt: false }, true], [{ ok: false }, true], [{ amount: 99000 }, true], [{ time: '' }, true], [at(Math.floor(Date.now() / 1000) - 5400), true]] as [Partial<Seen>, boolean][]) {
    const x = rig(); if (humo) x.humo('a', 74300); x.chek(2, 74300, o); x.go(200); x.go(1000); assert.equal(x.bal(2), 0, JSON.stringify(o)); assert.equal(x.said.length, 1);
  }
  const y = rig(); y.humo('a', 50000); y.humo('b', 50000); y.chek(2, 50000, {}, 'bir'); y.go(200); y.chek(3, 50000, {}, 'bir'); y.go(400); assert.equal(y.bal(3), 0); // ayni rasm
  const z = rig(); z.humo('a', 400000); z.chek(2, 400000); z.go(300); assert.equal(z.bal(2), 0); // chegaradan katta
});
test('avto-to\'lov olgan kirim chek bilan qayta olinmaydi; chiqim kirim emas', () => {
  const x = rig(); x.humo('a', 60000); const t = x.svc.requestTopup(2, 60000, 'avtotolov'); x.svc.decideTopup(t.id, true); x.chek(2, 60000); x.go(200); x.go(1000); assert.equal(x.bal(2), 60000);
  assert.equal(x.r.income('c', '➖ 60 000.00 UZS\n💳 HUMOCARD *1234', x.T0), false);
});
test('Moskva vaqtidagi chek ham mos; AI javobini o\'qish', () => {
  const t = Math.floor(Date.now() / 1000), s = readSeen('```json\n{"receipt":true,"ok":true,"amount_uzs":"74 300,00","amount_rub":0,"date":"01.01.2026","time":"10:00","text":"chek"}\n```')!;
  assert.equal(s.amount, 74300); assert.equal(timeFits({ ...s, ...at(t, 3) }, t), true); assert.equal(timeFits({ ...s, ...at(t, 9) }, t), false); assert.equal(readSeen('salom'), null);
});
