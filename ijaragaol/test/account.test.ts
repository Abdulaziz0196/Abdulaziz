import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { knowledge, makeSupport, makeVoicelab, ownerFacts, problems, watch } from '../server/ai.ts';
import { AccError, giftSender, makeHub, makeOwner, wantsCall } from '../server/account.ts';
import { buildApi } from '../server/api.ts';

const wait = (ms = 20) => new Promise(r => setTimeout(r, ms));
function rig(reply: (m: any[]) => string) {
  config.adminIds = [1]; config.botToken = '111:TEST';
  const svc = makeService(openDb(':memory:'));
  svc.upsertUser({ id: 1, first_name: 'Ega' }); svc.upsertUser({ id: 5, first_name: 'Ali', username: 'ali' });
  const vl = makeVoicelab(() => 'vlk_test_test_test_1', (async (u: any, i: any) => {
    if (String(u).includes('/voices')) return Response.json({ data: [{ id: 'v1', display_name: 'Safiya' }] });
    if (String(u).endsWith('/tts')) return new Response('RIFFwav');
    if (String(u).endsWith('/stt')) return Response.json({ id: 'x', status: 'completed', transcript: 'bugun qancha sotuv' });
    return Response.json({ choices: [{ message: { content: reply(JSON.parse(i.body).messages) } }] });
  }) as any);
  let t = 1000; const hub = makeHub('', () => t), rings: any[] = [];
  const s = makeSupport(svc, vl, { text: () => {}, acc: (uid, text, wav) => hub.push('send', { uid, text, wav }).then(() => true, () => false), ring: (u, x, n) => rings.push([u, n]) });
  return { svc, s, hub, rings, go: (d: number) => { t += d; } };
}
const me = { id: 99, name: 'Support', stars: 100 };

test('hub: ulanmagan bo\'lsa darhol xato, ish bir marta beriladi, kalitsiz kirilmaydi', async () => {
  const { hub, go } = rig(() => 'x');
  await assert.rejects(hub.push('send', {}), /ulanmagan/);
  const p1 = hub.next(me); const r = hub.push('send', { uid: 5, text: 'a' }); const [j] = await p1; assert.equal(j.uid, 5);
  hub.done(j.id, { ok: true }); await r;
  const g = hub.push('gift', { uid: 5 }, 30); await hub.next(me); await assert.rejects(g, (e: AccError) => e.unknown === true); // olingan, javobsiz
  const h = hub.push('gift', { uid: 5 }, 30); await assert.rejects(h, (e: AccError) => e.unknown === false); // olinmagan
  assert.equal(hub.check('x'), false); assert.equal(hub.check(undefined), false); assert.equal(hub.check(hub.key()), true);
  go(60_000); assert.equal(hub.online(), false);
});

test('sovg\'a: akkaunt → aniq xatoda bot → noma\'lumda ikkinchi marta ketmaydi', async () => {
  const { svc, hub } = rig(() => 'x'); const bot: any[] = [], alerts: string[] = [];
  const send = giftSender(svc, hub, async (u, g) => { bot.push([u, g]); }, t => alerts.push(t));
  await send(5, '77'); assert.equal(bot.length, 1); // akkaunt yo'q
  const run = async (res: any) => { const n = hub.next(me); const p = send(5, '77'); const [j] = await n; assert.equal((j as any).username, 'ali'); hub.done(j.id, res); return p; };
  await run({ ok: true }); assert.equal(bot.length, 1);
  await run({ ok: false, error: 'BALANCE_TOO_LOW' }); assert.equal(bot.length, 2); assert.match(alerts[0], /Stars tugadi/);
  await assert.rejects(run({ ok: false, unknown: true, error: 'uzildi' })); assert.equal(bot.length, 2);
  svc.run("INSERT INTO settings(key,value) VALUES('ua_gift','0')"); await send(5, '77'); assert.equal(bot.length, 3);
});

test('ega: hisobot raqamlari, faqat chaqirgan mijozga javob, «telefon qil»', async () => {
  let out = 'Aytaman. [[JAVOB 5: Pulingiz yo\'lda]] [[JAVOB 7: yomon]] [[TAMOM]]'; let seen = '';
  const { svc, s } = rig(m => { seen = m[0].content; return out; }); svc.upsertUser({ id: 7, first_name: 'Begona' });
  const o = makeOwner(svc, s); s.add(5, 'admin chaqir'); s.callAdmin(5);
  const r = await o.ask('ayt unga puli yolda', true); assert.deepEqual(r.sent, [5]); assert.equal(r.end, true); assert.equal(r.text, 'Aytaman.');
  assert.match(seen, /Bugun: ijara 0 ta/); assert.match(seen, /Ali \(ID 5\)/);
  const m = svc.all<any>('SELECT * FROM messages WHERE from_admin=1'); assert.equal(m.length, 1); assert.equal(m[0].ai, 0); assert.equal(s.calls().length, 0);
  assert.match(ownerFacts(svc), /yangi odam 3/);
  for (const x of ['menga telefon qil', 'Menga teelfon qil', 'tel qil', "qo'ng'iroq qil", 'позвони']) assert.equal(wantsCall(x), true, x);
  for (const x of ['bugun qancha sotuv boldi', 'telefon raqam ijarasi qancha']) assert.equal(wantsCall(x), false, x);
});

test('akkaunt yo\'llari: mijozga AI, egaga hisobot va telefon, begona telefon qila olmaydi', async () => {
  const { svc, s, hub } = rig(m => m[0].content.includes('BOT EGASI') ? 'Bugun nol' : 'Salom Vali');
  const app = (buildApi as any)(svc, '/nonexistent', ...new Array(10).fill(undefined), s, hub);
  const h = { 'x-ua-key': hub.key() }, post = (url: string, payload: any, headers: any = h) => app.inject({ method: 'POST', url: '/api/ua' + url, headers, payload });
  assert.equal((await post('/next', { me }, {})).statusCode, 401); assert.equal((await post('/msg', { me }, { 'x-ua-key': 'x' })).statusCode, 401);
  const turn = async (body: any) => { const n = hub.next(me); await post('/msg', body); const [j] = await n; hub.done(j.id, { ok: true }); await wait(); return j as any; };
  let j = await turn({ from: { id: 8, first_name: 'Vali' }, text: 'salom' }); assert.deepEqual([j.type, j.uid, j.text], ['send', 8, 'Salom Vali']); assert.equal(s.viaAcc(8), true);
  j = await turn({ from: { id: 1, first_name: 'Ega' }, text: 'bugun qancha sotuv' }); assert.equal(j.text, 'Bugun nol'); assert.equal(svc.all('SELECT * FROM messages WHERE user_id=1').length, 0);
  j = await turn({ from: { id: 1, first_name: 'Ega' }, text: 'menga telefon qil' }); assert.match(j.text, /telefon qilaman/);
  const [c] = await hub.next(me); assert.equal(c.type, 'call'); assert.equal(c.uid, 1); hub.done(c.id, { ok: true });
  assert.equal((await post('/call/start', { uid: 8 })).json().ok, false); assert.equal((await post('/call/say', { uid: 8, audio: '' })).json().ok, false);
  const st = (await post('/call/start', { uid: 1 })).json(); assert.ok(st.wav && /Assalomu/.test(st.text));
  const say = (await post('/call/say', { uid: 1, audio: 'AAAA' })).json(); assert.equal(say.heard, 'bugun qancha sotuv'); assert.equal(say.text, 'Bugun nol');
  await post('/human', { uid: 8, text: 'ozim yozdim' }); assert.equal(s.humanNow(8), true); assert.equal(await s.answer(8, 'acc'), false);
});

test('boshqa AI: chat ishlamasa responses (oqim), kalit xatosida qayta urinmaydi, modellar', async () => {
  const urls: string[] = []; let status = 200;
  const f = (async (u: any, i: any) => { urls.push(String(u)); if (status !== 200) return new Response('{"error":{"message":"bad key"}}', { status });
    if (String(u).endsWith('/models')) return Response.json({ data: [{ id: 'gpt-x' }] });
    if (String(u).endsWith('/chat/completions')) return new Response('{"error":{"message":"use responses"}}', { status: 400 });
    assert.equal(JSON.parse(i.body).instructions, 'S'); return new Response('event: a\ndata: {"type":"response.output_text.delta","delta":"Sa"}\n\ndata: {"type":"response.output_text.delta","delta":"lom"}\n\ndata: {"type":"response.completed","response":{"output":[{"type":"message","content":[{"text":"Salom"}]}]}}\n'); }) as any;
  const vl = makeVoicelab(() => '', f, undefined, () => ({ url: 'https://ai.test', key: 'sk-1', model: 'gpt-x' })), m = [{ role: 'system', content: 'S' }, { role: 'user', content: 'x' }];
  assert.equal(await vl.chat(m), 'Salom'); assert.deepEqual(urls.map(x => x.replace('https://ai.test', '')), ['/v1/chat/completions', '/v1/responses']);
  await vl.chat(m); assert.equal(urls.length, 3); // ishlagan yo'l eslab qolinadi
  assert.deepEqual(await vl.models('https://ai.test/v1/', 'sk-1'), ['gpt-x']);
  status = 401; const n = urls.length; await assert.rejects(vl.chat(m), /bad key/); assert.equal(urls.length, n + 1);
});

test('kuzatuvchi: muammoni bir marta aytadi, hech narsani o\'zgartirmaydi; bilimda xizmatlar bor', () => {
  const { svc } = rig(() => 'x'), told: string[] = [], old = Math.floor(Date.now() / 1000) - 7200;
  assert.deepEqual(problems(svc), []); assert.match(ownerFacts(svc), /hammasi joyida/);
  svc.run("INSERT INTO topups(user_id,amount,created_at) VALUES(5,20000,?)", old);
  watch(svc, t => told.push(t)); watch(svc, t => told.push(t)); assert.equal(told.length, 1); assert.match(told[0], /1 ta to'ldirish/);
  assert.equal(svc.get<any>('SELECT status s FROM topups').s, 'pending'); assert.equal(svc.user(5)!.balance, 0);
  const k = knowledge(svc, 5); assert.match(k, /Kunlik coin/); assert.match(k, /Garov evaziga qarz/); assert.doesNotMatch(k, /undefined|NaN/);
});
