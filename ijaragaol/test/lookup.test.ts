import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { knowledge, makeSupport, makeVoicelab, tonFacts } from '../server/ai.ts';
import { makeOwner } from '../server/account.ts';
import { lookup } from '../server/lookup.ts';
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
