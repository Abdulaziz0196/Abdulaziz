import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeCalls, noCall, wantsCallAll, CALL_DAY } from '../server/calls.ts';
import { ACT_NAMES, parseAct } from '../server/actions.ts';

const NOON = 86400 * 20000 + 7 * 3600; // 12:00 Toshkent
function rig(users = 3) {
  config.adminIds = [1]; const svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 1, first_name: 'Ega', username: 'ega' });
  for (let i = 0; i < users; i++) svc.upsertUser({ id: 10 + i, first_name: 'M' + i, username: 'mijoz' + i });
  let t = NOON, fail = ''; const rang: number[] = [], told: string[] = [], known = new Set<number>();
  const c = makeCalls(svc, { call: async u => { rang.push(u); if (fail) throw new Error(fail); }, drop: () => {}, online: () => true, later: (_a, x) => told.push(x), known: u => known.has(u) }, () => t);
  return { svc, c, rang, told, known, go: (n: number) => { t += n; }, fail: (x: string) => { fail = x; } };
}

test("navbatli telefon: bittasi tugamaguncha keyingisiga o'tmaydi, oxirida natija aytiladi", async () => {
  const r = rig(); r.svc.upsertUser({ id: 50, first_name: 'Usersiz' }); r.known.add(12);
  const p = r.c.pick('hamma'); assert.deepEqual(p.ids, [12, 10, 11]); assert.equal(p.skip, 1); // ega yo'q, usersiz qolmaydi, support bilan yozishgan oldinda
  r.c.start(p.ids, 'Raqamlar ishga tushdi', 1);
  await r.c.tick(); r.go(300); await r.c.tick(); assert.deepEqual(r.rang, [12]);
  assert.equal(r.c.ended(10), false); assert.equal(r.c.ended(12), true); r.go(50); await r.c.tick(); assert.equal(r.rang.length, 1, 'oraliq'); r.go(10); await r.c.tick(); assert.deepEqual(r.rang, [12, 10]);
  r.c.ended(10); r.go(200); r.fail("javob bermadi (go'shak ko'tarilmadi)"); await r.c.tick(); assert.equal(r.c.left(), 0); assert.match(r.told.at(-1)!, /tugadi: gaplashildi 2, ko'tarmadi yoki bo'lmadi 1/);
  assert.equal(r.c.pick('hamma').ids.length, 0, '3 kun ichida qayta tel qilinmaydi');
});

test("navbatli telefon: kechasi, kunlik chegara, spam cheklovi, rad etgan mijoz, qotib qolgan qo'ng'iroq", async () => {
  const r = rig(CALL_DAY + 3); r.c.start(r.c.pick('hamma').ids, 'Salom hammaga', 1);
  r.go(10 * 3600); await r.c.tick(); assert.equal(r.rang.length, 0, '22:00'); r.go(14 * 3600 - 3 * 3600); // ertaga 9:00
  r.fail('PeerFloodError: Too many requests'); await r.c.tick(); assert.match(r.told[0], /1 kunga to'xtatdim/); assert.equal(r.c.left(), CALL_DAY + 3); r.fail(''); r.go(3600); await r.c.tick(); assert.equal(r.rang.length, 1);
  r.go(86400 - 3600); await r.c.tick(); assert.equal(r.rang.length, 2); r.go(14 * 60); await r.c.tick(); r.go(1); await r.c.tick(); assert.equal(r.rang.length, 3, 'qotib qolgani o\'tkazildi');
  r.c.ended(r.rang.at(-1)!); for (let i = 0; i < 60; i++) { r.go(160); await r.c.tick(); r.c.ended(r.rang.at(-1)!); } assert.equal(r.rang.length, CALL_DAY + 1);
  assert.match(r.c.facts(), /ertaga davom etadi/); assert.equal(r.c.stop() > 0, true); assert.equal(r.c.left(), 0);
  const z = rig(1); z.svc.run("INSERT INTO messages(user_id,from_admin,kind,body,created_at) VALUES(10,0,'text','📞 menga boshqa telefon qilmang',1)"); assert.equal(z.c.pick('hamma').ids.length, 0);
});

test("ega gapi: hammaga tel qilish tasdiq so'raydi, «kim: barchasi» ham navbatga tushadi", () => {
  assert.ok(wantsCallAll('Hulas sen mijozlarga qongiroq qilib ayt raqam atiga 3600 som')); assert.ok(!wantsCallAll('Aliga tel qil')); assert.ok(!wantsCallAll("hamma qongiroqni toxtat"));
  assert.ok(noCall('Menga tel qilmang')); assert.ok(!noCall('nega tel qilmayapsiz')); assert.ok(!noCall('telefon raqam kerak'));
  const r = rig(), a = parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroq', kim: 'barchasi', matn: 'Raqamlar bor' });
  assert.match(a.text, /3 ta mijozga NAVBAT/); assert.equal(a.now, undefined); a.run(1); assert.equal(r.c.left(), 3);
  assert.throws(() => parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroqlar', kimlar: 'hamma', matn: 'yana' }), /tugamagan/);
  assert.match(String(parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroqlar', ha: false }).run(1)), /3 ta/);
});

test("har amal nomi ro'yxatda: haqiqiy buyruq «yo'q amal» deb tashlab yuborilmaydi", async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../server/actions.ts', import.meta.url), 'utf8');
  const cases = [...src.slice(src.indexOf('export function parseAct')).matchAll(/case '(\w+)':/g)].map(m => m[1]); assert.ok(cases.length > 15);
  assert.deepEqual(cases.filter(c => !ACT_NAMES.has(c)), []);
});
