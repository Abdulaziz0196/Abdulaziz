import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { knowledge, makeSupport, makeVoicelab, tonFacts } from '../server/ai.ts';
import { makeOwner } from '../server/account.ts';
import { lookup } from '../server/lookup.ts';
import { giftSlug, segment, SEGMENTS, wantsNudge } from '../server/segment.ts';
import { resetRateCache, tonRate } from '../server/marketapp.ts';

const rate = (v: number) => { resetRateCache(); return tonRate((async () => Response.json({ rates: { TON: { prices: { UZS: v } } } })) as any); };
function rig() {
  config.adminIds = [1]; const svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 1, first_name: 'Ega' }); svc.upsertUser({ id: 5, first_name: 'Ali', username: 'ali' }); svc.adjustBalance(5, 50_000, 'sinov');
  const l = svc.saveListing(1, { kind: 'gift', title: 'Desk Calendar #84713', price_per_day: 500, min_days: 1, max_days: 30 } as any); svc.rent(5, l.id, 3);
  svc.run("INSERT INTO withdrawals(user_id,amount,card,created_at) VALUES(5,6000,'8600123412349876',1000)"); svc.run("INSERT INTO settings(key,value) VALUES('llm_key','SIRLI')");
  svc.run("INSERT INTO messages(user_id,from_admin,kind,body,read,created_at,ai) VALUES(5,0,'text','to''lov tushmadi',0,1000,0)"); return svc;
}
test('qidiruv: hamma tur ishlaydi, kalit va karta chiqmaydi, g\'alati so\'z buzmaydi', () => {
  const svc = rig(), q = (x: any) => lookup(svc, x);
  assert.match(q({ nima: 'mijoz', soz: '@ali' }), /Ali @ali \(ID 5\)[\s\S]*Desk Calendar[\s\S]*sinov[\s\S]*tushmadi/); assert.match(q({ nima: 'ijara', soz: 'calendar' }), /#1 Desk Calendar.*3 kun.*@ali/); assert.match(q({ nima: 'ijara', nomer: 1 }), /#1/); assert.match(q({ nima: 'ijara', nomer: 9 }), /topilmadi/);
  assert.match(q({ nima: 'yechish' }), /oxiri 9876/); assert.match(q({ nima: 'elon', soz: 'desk', tur: 'gift' }), /kuniga 500/); assert.match(q({ nima: 'hisob', kun: 3 }), /ijara 1 ta/); assert.match(q({ nima: 'balanslar' }), /Ali/); assert.match(q({ nima: 'reyting' }), /1\. Ali/); assert.match(q({ nima: 'xabar', soz: 'tushmadi' }), /Ali/);
  let all = ''; for (const nima of ['mijoz', 'ijara', 'buyurtma', 'toldirish', 'yechish', 'elon', 'hisob', 'reyting', 'balanslar', 'xabar', 'sozlama', undefined]) for (const soz of ['', 'ali', "' OR 1=1 --", '%', 'SIRLI']) all += q({ nima, soz, kun: 'x' }); assert.doesNotMatch(all, /86001234|llm_key|SIRLI(?!»)/); assert.match(q({ nima: 'ijara', soz: '%' }), /topilmadi/);
});
test('ega: AI o\'zi qidirib javob beradi, TON\'da balans tasdiqdan keyin kurs bilan qo\'shiladi', async () => {
  const svc = rig(), seen: any[][] = []; let out = [''];
  const vl = makeVoicelab(() => 'vlk_test_test_test_1', (async (_: any, i: any) => { seen.push(JSON.parse(i.body).messages); return Response.json({ choices: [{ message: { content: out.length > 1 ? out.shift() : out[0] } }] }); }) as any);
  const o = makeOwner(svc, makeSupport(svc, vl, { text: () => {}, ring: () => {} })), say = async (t: string) => (await o.ask(1, t)).text;
  out = ['[[QIDIR {"nima":"ijara","soz":"calendar"}]]', 'Calendar Alida.']; assert.equal(await say('calendar kimda'), 'Calendar Alida.'); assert.match(seen[1].at(-1).content, /QIDIRUV NATIJASI[\s\S]*#1 Desk Calendar/);
  out = ['[[QIDIR {"nima":"reyting"}]]']; seen.length = 0; assert.doesNotMatch(await say('top kim'), /QIDIR/); assert.equal(seen.length, 4, 'cheksiz aylanmaydi');
  const b = () => svc.user(5)!.balance, was = b(); out = ['[[AMAL {"a":"balans","kim":"5","ton":1.5}]]'];
  resetRateCache(); assert.match(await say('aliga 1.5 ton qosh'), /kursini hozir ololmadim/); await rate(10_000);
  assert.match(await say('aliga 1.5 ton qosh'), /1\.5 TON = 14 700 so'm[\s\S]*Tasdiqlaysizmi/); assert.equal(b(), was); await say('ha'); assert.equal(b(), was + 14_700);
});
test('TON kursi: mijozga ham, egasiga ham aniq hisob', async () => {
  const svc = rig(); resetRateCache(); assert.match(tonFacts(svc), /olinmadi/); await rate(10_000);
  assert.match(knowledge(svc, 5, false, '3,5 ton tashlasam qancha tushadi'), /1 TON = 9 800 so'm[\s\S]*3\.5 TON = 34 300 so'm/); assert.doesNotMatch(knowledge(svc, 5), /bozorda 10/); assert.match(knowledge(svc, 1, true), /bozorda 10 000/);
});
test("«qo'yolmaganlarga yoz»: odamlarni kod topadi, qo'yganga bormaydi, bitta «ha», 6 soatda qayta ketmaydi", async () => {
  const svc = rig(), sent: [number, string][] = [], seen: any[][] = []; let out = 'x';
  for (const [id, n] of [[6, 'Vali'], [7, 'Gani'], [8, 'Soli']] as const) { svc.upsertUser({ id, first_name: n, username: n.toLowerCase() }); svc.adjustBalance(id, 50_000, 's'); }
  const put = (uid: number, kind: string, title: string) => { const l = svc.saveListing(1, { kind, title, price_per_day: 500, min_days: 1, max_days: 30, meta: kind === 'gift' ? '{"marketapp":{"kind":"gifts"}}' : '{}' } as any), r = svc.rent(uid, l.id, 3); svc.confirmDelivered(r.id, 'admin'); return r.id; };
  put(6, 'gift', 'Cake #1'); put(8, 'gift', 'Cake #3'); put(6, 'gift', 'Cake #4'); const ok = put(7, 'gift', 'Cake #2'); put(8, 'username', '@solijon'); put(7, 'username', '@ganijon'); svc.run('INSERT INTO settings(key,value) VALUES(?,1)', `ma_disp_${ok}`);
  const vl = makeVoicelab(() => 'vlk_test_test_test_1', (async (_: any, i: any) => { seen.push(JSON.parse(i.body).messages); return Response.json({ choices: [{ message: { content: out } }] }); }) as any), asked: string[] = [], slugs: string[] = [];
  const s = makeSupport(svc, vl, { text: (u, t) => { sent.push([u, t]); }, ring: () => {} }), note: string[] = [];
  const o = makeOwner(svc, s, undefined, { holder: async n => { asked.push(n); return n === 'ganijon' ? 7 : 0; }, self: () => 99, gifts: async l => { slugs.push(...l); return { 'Cake-1': 0, 'Cake-3': 777 }; }, // #3 boshqa akkauntida, #4 ga javob kelmadi
    later: (_a, t) => { note.push(t); } }), say = async (t: string) => (await o.ask(1, t)).text;
  out = '[[AMAL {"a":"xabar","kim":"7","matn":"yordam kerakmi"}]]'; // AI adashib qo'ygan odamni tanladi
  const q = await say('Yoq u qoyganku hulas qoymagan odamga dedim profiliga gift userini qoymagan bolsa yoz dedim');
  assert.match(q, /2 kishiga[\s\S]*Vali @vali[\s\S]*Cake #1[\s\S]*Soli @soli[\s\S]*Yordam kerakmi[\s\S]*Tasdiqlaysizmi/); assert.doesNotMatch(q, /Gani|Cake #3|Cake #4/); assert.deepEqual(slugs, ['Cake-1', 'Cake-3', 'Cake-4']); assert.deepEqual(asked, ['solijon', 'ganijon']);
  assert.match(seen[0][0].content, /QO'YMAGANLAR[\s\S]*2 kishi/);
  assert.equal(svc.get<any>('SELECT COUNT(*) n FROM messages WHERE from_admin=1').n, 0);
  svc.run('INSERT INTO settings(key,value) SELECT ?||id,1 FROM rentals WHERE renter_id=8', 'un_on_'); // Soli shu orada qo'yib bo'ldi
  assert.match(await say('ha'), /1 kishiga yuborilyapti/); await new Promise(r => setTimeout(r, 120)); assert.deepEqual(note, ['✅ 1 kishiga yozdim']);
  const m = svc.all<any>('SELECT * FROM messages WHERE from_admin=1'); assert.deepEqual(m.map(x => x.user_id), [6]); assert.match(m[0].body, /Cake #1[\s\S]*adminni ham chaqiraman/);
  assert.match(await say('Mijozlar qoyolmaganiga yoz yordam kerek bolsa'), /6 soatda yozilgan/);
  assert.match(lookup(svc, { nima: 'toifa', kimlar: 'qoymagan' }), /1 kishi[\s\S]*Vali/); assert.match(lookup(svc, { nima: 'mijoz', soz: 'vali' }), /QO'YMAGAN/); assert.match(lookup(svc, { nima: 'suhbat', soz: 'qoyganku' }), /ega: Yoq u/);
  for (const k of Object.keys(SEGMENTS)) assert.ok(!segment(svc, k).some(z => z.u.id === 1), k); assert.equal(segment(svc, 'constructor').length, 0); assert.ok(segment(svc, 'ijarachi').length === 3);
  assert.equal(giftSlug("Durov's Cap #12"), 'DurovsCap-12'); assert.equal(giftSlug('@ali'), null);
});
test("AI «tekshiryapman» deb qo'ymaydi va ro'yxatni egadan so'ramaydi", async () => {
  const svc = rig(), seen: any[][] = [], out = ['Mijoz profillarini tekshiryapman.', "Qo'ymagan odam yo'q."];
  const vl = makeVoicelab(() => 'vlk_test_test_test_1', (async (_: any, i: any) => { seen.push(JSON.parse(i.body).messages); return Response.json({ choices: [{ message: { content: out.length > 1 ? out.shift() : out[0] } }] }); }) as any);
  const o = makeOwner(svc, makeSupport(svc, vl, { text: () => {}, ring: () => {} })); assert.equal((await o.ask(1, 'kim giftini qoymagan')).text, "Qo'ymagan odam yo'q."); assert.match(seen[1].at(-1).content, /Va'da berma/);
  for (const t of ['Mijozlar qoyolmaganiga yoz', "giftini qo'ymaganlarga yozib yubor"]) assert.ok(wantsNudge(t), t); for (const t of ['kim qoymagan', '@ali qoymagan unga yoz', 'qoymaganlarga yozma', 'reklama qoymagan guruhga yoz', 'qoymaganlarga yozdingmi']) assert.ok(!wantsNudge(t), t);
});
