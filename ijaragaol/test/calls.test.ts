import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { asksCall, calledFor, noteCall, makeCalls, noCall, wantsCallAll, wantsGoOn, CALL_DAY } from '../server/calls.ts';
import { COLD_DAY, coldBack, makeCold } from '../server/cold.ts';
import { wantsCall } from '../server/account.ts';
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
  r.fail('PeerFloodError: Too many requests'); await r.c.tick(); assert.match(r.told[0], /spam deb chekladi[\s\S]*PeerFlood/); assert.equal(r.c.left(), CALL_DAY + 3); r.fail(''); r.go(3600); await r.c.tick(); assert.equal(r.rang.length, 1);
  r.go(86400 - 3600); await r.c.tick(); assert.equal(r.rang.length, 2); r.go(14 * 60); await r.c.tick(); r.go(1); await r.c.tick(); assert.equal(r.rang.length, 3, 'qotib qolgani o\'tkazildi');
  r.c.ended(r.rang.at(-1)!); for (let i = 0; i < 60; i++) { r.go(160); await r.c.tick(); r.c.ended(r.rang.at(-1)!); } assert.equal(r.rang.length, CALL_DAY + 1);
  assert.match(r.c.facts(), /ertaga davom etadi/); assert.equal(r.c.stop() > 0, true); assert.equal(r.c.left(), 0);
  const z = rig(1); z.svc.run("INSERT INTO messages(user_id,from_admin,kind,body,created_at) VALUES(10,0,'text','📞 menga boshqa telefon qilmang',1)"); assert.equal(z.c.pick('hamma').ids.length, 0);
});

test("ega gapi: hammaga tel qilish tasdiq so'raydi, «kim: barchasi» ham navbatga tushadi", () => {
  assert.ok(wantsCallAll('Hulas sen mijozlarga qongiroq qilib ayt raqam atiga 3600 som')); assert.ok(!wantsCallAll('Aliga tel qil')); assert.ok(!wantsCallAll("hamma qongiroqni toxtat"));
  for (const x of ['menga boshqa tel qilmang', 'tel qilma', 'nega menga tel qilmadingiz']) assert.ok(!wantsCall(x), x); assert.ok(wantsCall('menga tel qiling'));
  assert.ok(noCall('Menga tel qilmang')); assert.ok(!noCall('nega tel qilmayapsiz')); assert.ok(!noCall('telefon raqam kerak'));
  const r = rig(), a = parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroq', kim: 'barchasi', matn: 'Raqamlar bor' });
  assert.match(a.text, /3 ta mijozga NAVBAT/); assert.equal(a.now, undefined); a.run(1); assert.equal(r.c.left(), 3);
  assert.match(String(parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroqlar', kimlar: 'nimadur', matn: 'yana' }).run(1)), /3 kishiga hozir boshladim[\s\S]*Raqamlar bor/, 'xato emas, navbat davom etadi');
  assert.match(String(parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroqlar', ha: false }).run(1)), /3 ta/);
});

test("har amal nomi ro'yxatda: haqiqiy buyruq «yo'q amal» deb tashlab yuborilmaydi", async () => {
  const src = (await import('node:fs')).readFileSync(new URL('../server/actions.ts', import.meta.url), 'utf8');
  const cases = [...src.slice(src.indexOf('export function parseAct')).matchAll(/case '(\w+)':/g)].map(m => m[1]); assert.ok(cases.length > 15);
  assert.deepEqual(cases.filter(c => !ACT_NAMES.has(c)), []);
});

test("tel qilingan mijoz so'rasa: AI rad etmaydi, sababini aytadi", async () => {
  const { makeSupport, makeVoicelab, knowledge } = await import('../server/ai.ts');
  for (const x of ['chotam nimaga tel qilyapsiz', "kim bu qo'ng'iroq qilgan"]) assert.ok(asksCall(x), x);
  for (const x of ['nega raqam kelmadi', 'menga tel qiling', 'xov', 'telefonimga nima bolgan gift chiqmayapti']) assert.ok(!asksCall(x), x);
  assert.ok(asksCall('xov', true)); assert.ok(!asksCall('raqam qancha turadi', true));
  const r = rig(1), now = Math.floor(Date.now() / 1000), said: string[] = [];
  assert.equal(calledFor(r.svc, 10), null); noteCall(r.svc, 10, 'Raqamlar ishga tushdi'); assert.match(knowledge(r.svc, 10), /telefon qilgansan[\s\S]*Raqamlar ishga tushdi/); assert.equal(calledFor(r.svc, 10, now + 4 * 86400), null);
  const s = makeSupport(r.svc, makeVoicelab(() => 'vlk_test_test_test_1', (async () => Response.json({ choices: [{ message: { content: 'Men telefon qila olmayman' } }] })) as any), { text: () => {}, acc: async (_u, t) => { said.push(t); return true; }, ring: () => {} });
  s.channel(10, true); s.add(10, '📞 Assalomu alaykum', { admin: true }); s.add(10, 'xov'); await s.answer(10, 'acc');
  assert.match(String(r.svc.get<any>('SELECT body FROM messages WHERE user_id=10 ORDER BY id DESC LIMIT 1')!.body), /men telefon qilgandim[\s\S]*Raqamlar ishga tushdi[\s\S]*NFT gift/);
  const { makePhone } = await import('../server/phone.ts'), p = makePhone(r.svc, s); p.topic(10, "Raqamlar bor. Bunday qo'ng'iroq kerak bo'lmasa, ayting"); assert.match(p.start(10), /yordamchisiman\. Ijaraga Ol Telegramdagi bot[\s\S]*Raqamlar bor/);
  p.topic(10, 'Giftingiz tayyor'); assert.doesNotMatch(p.start(10), /Telegramdagi bot/);
});

test("bugungi chegara tugasa ham ega «hozir boshla» desa davom etadi; sabablari ko'rinadi", async () => {
  for (const x of ['Navbatdagiga otaver', 'Navbatdagini hoz boshladinmi boshla', 'Shuni 25 tani hozir boshla diman ertagamas bugun boshlayver qilishni', '25 ta tel qilinmangan etvoman']) { assert.ok(wantsGoOn(x), x); assert.ok(!wantsCall(x), x); }
  for (const x of ["Qo'ng'iroqlar qanday ketyapti?", "qongiroqlarni toxtat", 'hozir hamma guruhga reklama tashla', 'menga tel qil']) assert.ok(!wantsGoOn(x), x);
  const r = rig(CALL_DAY + 3); r.c.start(r.c.pick('hamma').ids, 'Salom hammaga', 1); r.fail("javob bermadi (go'shak ko'tarilmadi)");
  for (let i = 0; i < CALL_DAY + 5; i++) { r.go(61); await r.c.tick(); } assert.equal(r.rang.length, CALL_DAY); assert.ok(r.c.held()); assert.match(r.c.facts(), new RegExp(`ko'tarilmadi\\): ${CALL_DAY} ta`));
  assert.match(r.c.goOn(), /3 kishiga hozir boshladim/); assert.ok(!r.c.held()); for (let i = 0; i < 5; i++) { r.go(61); await r.c.tick(); } assert.equal(r.rang.length, CALL_DAY + 3); assert.equal(r.c.left(), 0);
});

test("Telegram limiti: FloodWait'da aytilgan vaqt kutiladi; qolganlariga telefon o'rniga botdan yoziladi", async () => {
  const r = rig(4); r.c.start(r.c.pick('hamma').ids, 'Raqamlar bor', 1);
  r.fail("javob bermadi"); await r.c.tick(); r.go(61); r.fail('FloodWaitError: A wait of 5000 seconds is required (caused by ResolveUsernameRequest)'); await r.c.tick();
  assert.match(r.told.at(-1)!, /vaqtincha limit qo'ydi, 2 soat[\s\S]*Qolgan 3 kishiga/); r.go(5000); r.fail(''); const n = r.rang.length; await r.c.tick(); assert.equal(r.rang.length, n);
  assert.match(r.c.facts(), /BOTDAN o'zi yozib/); const a = parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroqlar', yoz: true }); assert.match(a.text, /^3 kishiga/); assert.equal(a.now, undefined, "ko'pchilikka yozish tasdiq so'raydi");
  assert.match(String(a.run(1)), /3 kishiga/); assert.equal(r.c.left(), 0); assert.deepEqual(r.c.counts(), { wait: 0, no: 4 });
});

test("telefon qilmasdan botdan yoziladi: usersiz mijozga ham, support havolasi bilan; AI «tel qildim» demaydi", async () => {
  for (const t of ["hammaga qongiroq qmasdan yoz", "barchaga tel qilish o'rniga yoz"]) assert.equal(wantsCallAll(t), false, t);
  const r = rig(2), sent: [number, string][] = []; r.svc.notify = (u: number, t: string) => { sent.push([u, t]); }; r.svc.upsertUser({ id: 50, first_name: 'Usersiz' }); r.svc.run("INSERT INTO settings(key,value) VALUES('ua_user','yordam_x')");
  const a = parseAct(r.svc, {} as any, { calls: r.c } as any, { a: 'qongiroqlar', yoz: true, kimlar: 'hamma', matn: 'Raqamlar ishga tushdi' }); assert.match(a.text, /^3 ta mijozga telefon QILMASDAN/); assert.equal(a.now, undefined);
  a.run(1); await new Promise(z => setTimeout(z, 400)); await r.c.tick(); assert.deepEqual(r.rang, []); assert.deepEqual(sent.map(x => x[0]).sort(), [10, 11, 50]);
  assert.match(sent[0][1], /Raqamlar ishga tushdi[\s\S]*@yordam_x ga Telegramdan telefon qiling/); assert.doesNotMatch(sent[0][1], /Sizga telefon qildim/); assert.equal(calledFor(r.svc, 10, NOON + 60)!.wrote, true); assert.equal(r.c.left(), 0);
});

test("botda yo'q odamga ham yoziladi: support akkauntdan, kunlik chegara, javob yozsa oldingi gap suhbatda", async () => {
  const r = rig(1), jobs: any[] = [], told: string[] = [], added: any[] = []; let bad = '', t = NOON; const s = { add: (u: number, x: string) => { added.push([u, x]); } } as any;
  const cold = makeCold(r.svc, s, { online: () => true, push: async (_k: any, x: any) => { jobs.push(x); if (bad) throw new Error(bad); return { uid: 900 + jobs.length, name: 'Dilshod', username: 'dilshod1210' }; } } as any, (_a, x) => told.push(x), () => t);
  const act = (x: any) => parseAct(r.svc, {} as any, { cold } as any, { a: 'xabar', ...x }), a = act({ kim: '@dilshod1210', matn: 'Salom, ishlar qalay' });
  assert.match(a.text, /@dilshod1210 ga \(botda yo'q\)/); assert.ok(a.now!.includes('dilshod1210')); a.run(1); await new Promise(z => setTimeout(z, 5));
  assert.deepEqual(jobs[0], { who: 'dilshod1210', text: 'Salom, ishlar qalay' }); assert.match(told[0], /✅ Dilshod @dilshod1210/); assert.equal(added.length, 0);
  coldBack(r.svc, s, 901); coldBack(r.svc, s, 901); assert.deepEqual(added, [[901, 'Salom, ishlar qalay']]);
  assert.throws(() => act({ kim: '123456', matn: 'salom' }), /topilmadi/); assert.throws(() => act({ kim: 'hammaga', matn: 'salom' })); assert.match(act({ kim: '@mijoz0', matn: 'salom' }).text, /ID 10/);
  for (let i = 1; i < COLD_DAY; i++) a.run(1); assert.throws(() => a.run(1), /bugun botda yo'q 10/); t += 86400; bad = 'PeerFloodError: Too many requests'; a.run(1); await new Promise(z => setTimeout(z, 5)); assert.match(told.at(-1)!, /vaqtincha chekladi/); assert.throws(() => a.run(1), /cheklagan/);
});
