import { byName, makePhone } from '../server/phone.ts';
import { wantsAdNow, wantsAdLinks } from '../server/account.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { knowledge, makeSupport, makeVoicelab, ownerFacts, problems, watch } from '../server/ai.ts';
import { AccError, giftSender, makeHub, makeOwner, callsOther, sentences, wantsCall } from '../server/account.ts';
import { funny, verbatim } from '../server/actions.ts';
import { makeGroups } from '../server/groups.ts';
import { makeReclaim } from '../server/reclaim.ts';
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

test('ega: hisobot raqamlari, chaqirgan mijozga javob tasdiqdan keyin, «telefon qil»', async () => {
  let out = 'Aytaman. [[TAMOM]]'; let seen = '';
  const { svc, s } = rig(m => { seen = m[0].content; return out; }); svc.upsertUser({ id: 7, first_name: 'Begona' });
  const o = makeOwner(svc, s); s.add(5, 'admin chaqir'); s.callAdmin(5);
  const r = await o.ask(1, 'salom', true); assert.deepEqual(r, { text: 'Aytaman.', end: true });
  assert.match(seen, /Bugun: ijara 0 ta/); assert.match(seen, /Ali \(ID 5\)/);
  out = '[[AMAL {"a":"xabar","kim":"5","matn":"Pulingiz yo\'lda"}]]';
  assert.match((await o.ask(1, 'ayt unga puli yolda', true)).text, /Ali @ali \(ID 5\) ga xabar.*Pulingiz yo'lda[\s\S]*Tasdiqlaysizmi/);
  const msgs = () => svc.all<any>('SELECT * FROM messages WHERE from_admin=1'); assert.equal(msgs().length, 0);
  assert.match((await o.ask(1, 'ha', true)).text, /tasdiqlayman/); assert.equal(msgs().length, 0); // telefonda «ha» yetmaydi
  assert.match((await o.ask(1, 'Ha, tasdiqlayman.', true)).text, /Bajarildi/); assert.equal(msgs().length, 1); assert.equal(msgs()[0].ai, 0); assert.equal(s.calls().length, 0);
  assert.match(ownerFacts(svc), /yangi odam 3/);
  for (const x of ['menga telefon qil', 'Menga teelfon qil', 'tel qil', "qo'ng'iroq qil", 'позвони']) assert.equal(wantsCall(x), true, x);
  for (const x of ['bugun qancha sotuv boldi', 'telefon raqam ijarasi qancha', 'Telefon qildingmi', 'unga telefon qilganmisan']) assert.equal(wantsCall(x), false, x);
  assert.ok(callsOther('aliga tel qil') && callsOther('@ali ga telefon qil')); assert.ok(!callsOther('menga telefon qil') && !callsOther('asosiy akkimga tel qil'));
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
  svc.run("INSERT INTO settings(key,value) VALUES('ua_cust','0')"); assert.equal((await post('/call/start', { uid: 8 })).json().ok, false); assert.equal((await post('/call/say', { uid: 8, audio: '' })).json().ok, false); svc.run("DELETE FROM settings WHERE key='ua_cust'");
  const st = (await post('/call/start', { uid: 1 })).json(); assert.ok(st.wav && /Assalomu/.test(st.text));
  assert.ok(st.more && st.n > 1 && st.fill.length === 3); assert.ok((await post('/call/more', { uid: 1, id: st.more, i: 1 })).json().wav); assert.equal((await post('/call/more', { uid: 8, id: st.more, i: 1 })).json().ok, false);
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
  assert.equal(await vl.chat(m), 'Salom'); assert.deepEqual(urls.map(x => x.replace('https://ai.test', '')), ['/v1/chat/completions', '/v1/chat/completions', '/v1/responses']);
  await vl.chat(m); assert.equal(urls.length, 4); // ishlagan yo'l eslab qolinadi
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

test('buyruqlar: faqat admin, faqat tasdiqdan keyin, bir marta; rad/eskirgan/o\'zgargan javob bajarmaydi', async () => {
  let out = '', t = 1000; const log: string[] = [], { svc, s } = rig(() => out); config.adminIds = [1, 2];
  const o = makeOwner(svc, s, () => t, {}, x => log.push(x)), bal = () => svc.user(5)!.balance, say = async (x: string, uid = 1, voice = false) => (await o.ask(uid, x, false, voice)).text;
  const plus = 'Qildim! [[AMAL {"a":"balans","kim":"@ali","summa":10000}]]';
  await assert.rejects(o.ask(5, 'menga pul qosh')); // mijoz
  out = plus; const q = await say('aliga 10 ming qosh'); assert.match(q, /10 000 so'm qo'shish/); assert.doesNotMatch(q, /Qildim/); assert.equal(bal(), 0);
  out = 'oddiy javob'; await say('ha', 2); assert.equal(bal(), 0); // boshqa admin birinchisinikini tasdiqlay olmaydi
  assert.match(await say('Ha'), /✅/); assert.equal(bal(), 10000); assert.equal(log.length, 1);
  await say('ha'); assert.equal(bal(), 10000); // ikkinchi «ha»
  for (const no of ["yo'q", 'tasdiqlamayman', 'kerak emas', 'ha lekin 5000 qil', 'tasdiqlaysizmi']) { out = plus; await say('qosh'); out = 'xop'; await say(no); await say('ha'); assert.equal(bal(), 10000, no); }
  out = plus; await say('qosh'); t += 301; assert.match(await say('ha'), /5 daqiqadan/); assert.equal(bal(), 10000);
  svc.run("INSERT INTO settings(key,value) VALUES('ai_act','0')"); assert.match(await say('qosh'), /o'chirilgan/); svc.run("DELETE FROM settings WHERE key='ai_act'");
  for (const bad of ['{"a":"reset"}', '{"a":"balans","kim":"999","summa":5}', '{"a":"balans","kim":"5","summa":99999999}', '{"a":"narx","nima":"card_number","qiymat":1}', '{"a":"narx","nima":"constructor","qiymat":1}', '{"a":"toldirish","nomer":1,"ha":true}', '{"a":"blok","kim":"5"}', '{buzuq']) { out = `[[AMAL ${bad}]]`; assert.match(await say('qil'), /Bajara olmayman/, bad); }
  svc.run('INSERT INTO topups(user_id,amount,created_at) VALUES(5,20000,1)');
  out = '[[AMAL {"a":"toldirish","nomer":1,"ha":true}]]\n[[AMAL {"a":"narx","nima":"xizmat_haqi","qiymat":1500}]]\n[[AMAL {"a":"sovga","kim":"5","tur":"pro","soni":7}]]';
  assert.match(await say('hammasini qil'), /1\)[\s\S]*2\) Xizmat haqi[\s\S]*3\)/); svc.decideTopup(1, true); // orada paneldan tasdiqlandi
  const r = await say('tasdiqlayman', 1, true); assert.match(r, /2 ta ish bajarildi, 1 tasi/); assert.equal(bal(), 30000); assert.equal(svc.fees().serviceFee, 1500); assert.ok((svc.user(5) as any).sub_until > 0);
  config.adminIds = [1];
});

test('tezlik: sekin AI o\'rniga ikkinchisi javob beradi, telefonda avval tez AI; gaplarga bo\'lish', async () => {
  const hits: string[] = []; let vlMs = 10, otherErr = false;
  const f = ((u: any, i: any) => new Promise((ok, no) => { const o = String(u).includes('ai.test'); hits.push(o ? 'asosiy' : 'tez'); i.signal?.addEventListener('abort', () => no(new DOMException('x', 'AbortError')));
    if (o) { if (otherErr) ok(new Response('{"error":{"message":"limit"}}', { status: 429 })); } else setTimeout(() => ok(Response.json({ choices: [{ message: { content: 'tez javob' } }] })), vlMs); })) as any;
  const vl = makeVoicelab(() => 'vlk_test_test_test_1', f, undefined, () => ({ url: 'https://ai.test', key: 'k', model: 'm' })), m = [{ role: 'user', content: 'x' }];
  assert.equal(await vl.chat(m, undefined, 100, true), 'tez javob'); assert.deepEqual(hits, ['tez']);
  otherErr = true; hits.length = 0; const t0 = Date.now(); assert.equal(await vl.chat(m), 'tez javob'); assert.deepEqual(hits, ['asosiy', 'tez']); assert.ok(Date.now() - t0 < 1000);
  assert.deepEqual(sentences('Bugun beshta savdo bo\'ldi, zo\'r. Foyda 12.500 so\'m atrofida ekan. Xo\'p.'), ["Bugun beshta savdo bo'ldi, zo'r.", "Foyda 12.500 so'm atrofida ekan. Xo'p."]);
});

test('mijoz telefoni: yordam, ovoz almashtirish shu qo\'ng\'iroqqa, buyruq yo\'q, limit; ega buyurgan qo\'ng\'iroq', async () => {
  let sys = ''; let out = 'Balansingiz nol.', hear = 'balansim qancha'; const spoke: string[] = [];
  config.adminIds = [1]; config.botToken = '111:TEST';
  const svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 1, first_name: 'Ega' }); svc.upsertUser({ id: 5, first_name: 'Ali', username: 'ali' });
  const vl = makeVoicelab(() => 'vlk_test_test_test_1', (async (u: any, i: any) => {
    if (String(u).includes('/voices')) return Response.json({ data: [{ id: 'men', display_name: 'Men', gender: 'male', can_manage: true }, { id: 'er', gender: 'male' }, { id: 'qiz', gender: 'female' }] });
    if (String(u).endsWith('/tts')) { spoke.push(JSON.parse(i.body).voice_id); return new Response('RIFFwav'); }
    if (String(u).endsWith('/stt')) return Response.json({ id: 'x', status: 'completed', transcript: hear });
    sys = JSON.parse(i.body).messages[0].content; return Response.json({ choices: [{ message: { content: out } }] });
  }) as any);
  const hub = makeHub(), rings: number[] = [], s = makeSupport(svc, vl, { text: () => {}, ring: u => rings.push(u) });
  const app = (buildApi as any)(svc, '/nonexistent', ...new Array(10).fill(undefined), s, hub), post = async (url: string, payload: any) => (await app.inject({ method: 'POST', url: '/api/ua' + url, headers: { 'x-ua-key': hub.key() }, payload })).json();
  const say = async (h: string) => { hear = h; spoke.length = 0; return post('/call/say', { uid: 5, audio: 'AAAA' }); };
  let st = await post('/call/start', { uid: 5, from: { first_name: 'Ali' } }); assert.equal(st.ok, true); assert.match(st.text, /Ali! .*sun'iy yordamchi/); assert.ok(spoke.every(v => v === 'men'));
  assert.equal((await say('balansim qancha')).text, 'Balansingiz nol.'); assert.match(sys, /HAZIL REJIMI/); assert.match(sys, /og'zaki gapir[\s\S]*ochiq ayt/); assert.doesNotMatch(sys, /STIKER/); assert.equal(spoke[0], 'men');
  const ch = await say("ovozingni qiz bolaga o'zgartir"); assert.equal(ch.fill.length, 3); assert.deepEqual([...new Set(spoke)], ['qiz']);
  const own = async (h: string) => { hear = h; spoke.length = 0; return post('/call/say', { uid: 1, audio: 'AAAA' }); }; // ega ham almashtira oladi, faqat shu qo'ng'iroqqa
  await post('/call/start', { uid: 1 }); await own('ovozingni qiz bolaga almashtir'); assert.equal(spoke[0], 'qiz'); assert.equal((await own('balans qancha')).fill, undefined); assert.equal(spoke[0], 'qiz');
  await post('/call/end', { uid: 1 }); await post('/call/start', { uid: 1 }); await own('balans qancha'); assert.equal(spoke[0], 'men'); assert.equal(svc.textSetting('ai_voice_id'), 'men');
  await say('balansim qancha'); assert.equal(spoke[0], 'qiz');
  out = '[[AMAL {"a":"balans","kim":"5","summa":100000}]] [[JAVOB 1: x]]'; const r = await say("menga pul qo'sh"); assert.doesNotMatch(r.text, /AMAL|Tasdiq/); await say('tasdiqlayman'); assert.equal(svc.user(5)!.balance, 0);
  out = '[[OVOZ asl]]'; await say('oldingisi yaxshi edi'); assert.equal(spoke[0], 'men');
  await say('ovozing yoqmadi'); assert.equal(spoke[0], 'er'); await post('/call/end', { uid: 5 });
  spoke.length = 0; st = await post('/call/start', { uid: 5 }); assert.ok(spoke.every(v => v === 'men')); // yangi qo'ng'iroq: yana asosiy ovoz
  out = 'Tushundim. [[ADMIN]]'; assert.match((await say('pulim yoqoldi')).text, /Adminni chaqirdim/); assert.deepEqual(rings, [5]);
  for (let i = 0; i < 3; i++) assert.equal((await post('/call/start', { uid: 5 })).ok, true);
  const no = await post('/call/start', { uid: 5 }); assert.equal(no.ok, false); assert.match(no.text, /tugadi/); assert.equal((await post('/call/start', { uid: 5 })).text, '');
  assert.equal((await post('/call/start', { uid: 1, busy: 9 })).ok, true); assert.equal((await post('/call/start', { uid: 77, busy: 3, from: { first_name: 'B' } })).ok, false);
  // ega yozma aniq buyurdi: darhol qo'ng'iroq, tugagach natijasi egaga yoziladi
  out = '[[AMAL {"a":"qongiroq","kim":"ali","matn":"Giftingiz tayyor"}]]'; let n = hub.next(me); await post('/msg', { from: { id: 1 }, text: 'aliga tel qilib ayt' });
  const got: any[] = []; while (!got.some(x => x.type === 'call') || !got.some(x => x.type === 'send')) { const js: any[] = await n; got.push(...js); js.forEach(x => hub.done(x.id, { ok: true })); n = hub.next(me); }
  assert.match(got.find(x => x.type === 'send').text, /✅.*TELEFON/); assert.equal(got.find(x => x.type === 'call').uid, 5); assert.match((await post('/call/start', { uid: 5 })).text, /Giftingiz tayyor/);
  svc.run("INSERT INTO messages(user_id,from_admin,kind,body,read,created_at) VALUES(5,0,'text','📞 Xo''p, boraman',0,1)"); await post('/call/end', { uid: 5 });
  let jobs: any[] = await n; if (!jobs.length) jobs = await hub.next(me); assert.equal(jobs[0].uid, 1); assert.match(jobs[0].text, /Ali bilan gaplashdim.*boraman/); jobs.forEach(x => hub.done(x.id, { ok: true }));
});

test("ijara tugagan username: hali turgan bo'lsa bir marta so'raladi, bo'shasa yopiladi, faol ijaraga tegilmaydi", async () => {
  const { svc, hub, go } = rig(() => 'x'); const msgs: any[] = [], al: string[] = []; let t = 1_000_000;
  const l = svc.saveListing(1, { kind: 'username', title: '@Vip_iiv', price_per_day: 100, min_days: 1, max_days: 7, meta: '{"auto":true}' } as any);
  const add = (id: number, st: string) => svc.run("INSERT INTO rentals(id,listing_id,owner_id,renter_id,days,rent,fee,total,status,created_at,starts_at,ends_at,closed_at) VALUES(?,?,1,5,1,1,0,1,?,1,1,?,?)", id, l.id, st, t, st === 'active' ? null : t);
  const r = makeReclaim(svc, hub, null, (u, x) => msgs.push([u, x]), x => al.push(x), () => t);
  const run = async (holder: number) => { const n = hub.next(me); const p = r.tick(); const [j] = await n; assert.equal((j as any).username, 'Vip_iiv'); hub.done(j.id, { ok: true, holder }); await p; };
  add(1, 'returned'); await run(5);
  assert.equal(msgs.length, 1); assert.equal(msgs[0][0], 5); assert.match(al[0], /ijarachining profilida/);
  await r.tick(); assert.equal(msgs.length, 1, 'har daqiqada bezovta qilinmaydi');
  t += 6 * 3600; go(1); await run(0); assert.match(al.at(-1)!, /bo'shadi/); await r.tick();
  add(2, 'active'); assert.equal(r.due().length, 0, 'yangi ijarachiga tegilmaydi');
});

test("avtomatik yechish: yechilsa ijarachi bezovta qilinmaydi, xato bo'lsa sababi aytiladi, quti tayyor bo'lmasa kutadi", async () => {
  const { svc, hub } = rig(() => 'x'); const msgs: any[] = [], al: string[] = []; let t = 1_000_000, mode: any = false, calls = 0, held = 5;
  const l = svc.saveListing(1, { kind: 'username', title: '@vip', price_per_day: 100, min_days: 1, max_days: 7, meta: '{"auto":true}' } as any);
  const add = (id: number) => svc.run("INSERT INTO rentals(id,listing_id,owner_id,renter_id,days,rent,fee,total,status,created_at,starts_at,ends_at,closed_at) VALUES(?,?,1,5,1,1,0,1,'returned',1,1,?,?)", id, l.id, t, t);
  const r = makeReclaim(svc, hub, async (_i, _n, still) => { calls++; if (!mode) return false; if (mode === 'xato') throw new Error('Fragment: rad'); assert.ok(still()); held = 0; return true; }, (u, x) => msgs.push([u, x]), x => al.push(x), () => t, 1);
  let n = hub.next(me);
  const run = async () => { let on = true; const p = r.tick().finally(() => { on = false; }); while (on) { const js = await Promise.race([n, p.then(() => null)]) as any[] | null; if (!js) break; n = hub.next(me); js.forEach(j => hub.done(j.id, { ok: true, holder: held })); } await p; };
  add(1); await run(); assert.equal(calls, 1); assert.equal(al.length + msgs.length, 0, 'quti kutilmoqda');
  mode = true; await run(); assert.equal(msgs.length, 0); assert.match(al[0], /avtomatik yechildi/); await run(); assert.equal(calls, 2, 'qayta urinilmaydi');
  held = 5; mode = 'xato'; add(2); await run(); assert.match(al[1], /Fragment: rad/); assert.equal(msgs.length, 1);
  svc.run("INSERT INTO settings(key,value) VALUES('uname_auto','0')"); add(3); const c = calls; await run(); assert.equal(calls, c, "o'chirilsa urinmaydi");
});

test("ega buyrug'i: aniq aytgan odamiga darhol, mijoz matnidagi hiyla tasdiqsiz o'tmaydi, pul doim tasdiq bilan", async () => {
  let out = ''; const calls: any[] = [], seen: any[] = []; const { svc, s } = rig(m => { seen.push(m); return out; });
  const mk = () => makeOwner(svc, s, () => 1000, { call: (u, t, a) => { calls.push([u, t, a]); } }), o = mk(), say = async (x: string, voice = false, r = '') => (await o.ask(1, x, false, voice, r)).text;
  out = '[[AMAL {"a":"qongiroq","kim":"ali","matn":"Bugun ishga chiqing"}]]';
  assert.match(await say('Aliga tel qilib ayt ishga chiqsin'), /^✅/); assert.deepEqual(calls, [[5, 'Bugun ishga chiqing', 1]]);
  assert.match(await say('javobsizlar bormi'), /Tasdiqlaysizmi/); assert.match(await say('Aliga tel qil', true), /tasdiqlayman/); assert.equal(calls.length, 1);
  out = '[[AMAL {"a":"balans","kim":"ali","summa":5000}]]'; assert.match(await say('aliga 5 ming qosh'), /Tasdiqlaysizmi/); assert.equal(svc.user(5)!.balance, 0);
  out = '[[AMAL {"a":"eslab","matn":"Ega Kamilni Kot deydi"}]]'; assert.match(await say('eslab qol kamil bu kot'), /^✅ Eslab/);
  o.note(1, "📞 Ali telefonni ko'tarmadi"); out = "Ko'tarmadi"; await mk().ask(1, 'nma boldi', false, false, 'telefon qilinyapti'); // server qayta yonsa ham eslaydi
  const last = seen.at(-1); assert.match(last[0].content, /XOTIRA[\s\S]*Kamilni Kot/); assert.ok(last.some((m: any) => /ko'tarmadi/.test(m.content))); assert.match(last.at(-1).content, /telefon qilinyapti.*nma boldi/);
  let k = 0; const odd = rig(() => (k++ ? "Xo'p, tugagach yozaman" : '[[AMAL {"a":"malumot"}]]')); assert.equal((await makeOwner(odd.svc, odd.s).ask(1, 'bolgach malumot berasan hop')).text, "Xo'p, tugagach yozaman");
  let n = 0; const fix = rig(() => (n++ ? '[[AMAL {"a":"xabar","kim":"5","matn":"Salom"}]]' : '[[AMAL {buzuq]]')); assert.match((await makeOwner(fix.svc, fix.s).ask(1, 'aliga salom de')).text, /Ali/); assert.equal(n, 2);
});

test("guruh reklamasi: faqat ruxsat berilganga, 5 daqiqada 3 ta, guruhga soatiga 1 marta; spam cheklovida to'xtaydi", async () => {
  const { svc, hub, go } = rig(() => 'x'); const al: string[] = [], posts: any[] = []; let t = 1_798_000_000, fail = '';
  const g = makeGroups(svc, hub, x => al.push(x), () => t); let w = hub.next(me);
  const run = async <T>(p: Promise<T>) => { let on = true; const q = p.finally(() => { on = false; }); q.catch(() => {}); while (on) { const js = await Promise.race([w, q.then(() => null, () => null)]) as any[] | null; if (!js) break; w = hub.next(me); js.forEach(j => { if (j.type === 'post') posts.push(j); hub.done(j.id, j.type === 'join' ? { ok: true, id: -7, title: 'Yangi' } : fail ? { ok: false, error: fail } : { ok: true }); }); } return q; };
  for (const i of [1, 2, 3, 4]) svc.run('INSERT INTO ad_groups(id,title,ads) VALUES(?,?,?)', -i, 'G' + i, 1);
  assert.match(await run(g.join('https://t.me/abcd')), /Yangi/); assert.equal(g.list().find(x => x.id === -7)!.ads, 0, "qo'shilgani reklama degani emas");
  await run(g.tick()); assert.equal(posts.length, 3); await run(g.tick()); assert.equal(posts.length, 3);
  t += 300; await run(g.tick()); assert.equal(posts.length, 4); t += 300; await run(g.tick()); assert.equal(posts.length, 4, 'soatiga 1 marta');
  assert.ok(!posts.some(p => p.chat === -7)); assert.match(posts[0].text, /t\.me\//);
  t += 3600; fail = 'ChatWriteForbiddenError: x'; await run(g.tick()); assert.equal(g.list().filter(x => x.ads).length, 1); assert.equal(al.length, 3);
  t += 300; fail = 'PeerFloodError: x'; await run(g.tick()); const c = posts.length; assert.match(al.at(-1)!, /24 soatga/); fail = ''; t += 7200; await run(g.tick()); assert.equal(posts.length, c); void go;
});

test("ega «… dep yoz» desa, gapi harfma-harf ketadi, AI tuzatgani emas", async () => {
  for (const [a, b] of [['Karoch emel3 ga yoz ne qvosan ne gap dep', 'ne qvosan ne gap'], ['aliga ertaga kelaman dep yoz', 'ertaga kelaman'], ['@ali ga yoz: Bopti, kutaman', 'Bopti, kutaman'],
    ['aliga yozib yubor pul tushdi deb', 'pul tushdi'], ['aliga yoz suka qayerdasan dep', 'suka qayerdasan'], ['aliga yoz pidr dep', null], ['aliga javob ber', null], ['aliga yozma hech narsa dep', null]] as const) assert.equal(verbatim(a), b, a);
  const { svc, s } = rig(() => '[[AMAL {"a":"xabar","kim":"ali","matn":"Nima qilyapsan, nima gap?"}]]');
  assert.match((await makeOwner(svc, s).ask(1, 'Karoch ali ga yoz ne qvosan ne gap dep')).text, /^✅.*«ne qvosan ne gap»/);
});

test("bo'sh username va adminning o'zida qolgani supportga olinadi, ijarachinikiga tegilmaydi", async () => {
  const { svc, hub } = rig(() => 'x'); const al: string[] = [], calls: any[] = []; let t = 1_000_000, ready = false; const held: Record<string, number> = {};
  const mk = (n: string) => svc.saveListing(1, { kind: 'username', title: '@' + n, price_per_day: 100, min_days: 1, max_days: 7, meta: '{"auto":true}' } as any).id;
  const rent = (l: number, who: number) => { svc.run("INSERT INTO rentals(listing_id,owner_id,renter_id,days,rent,fee,total,status,created_at,starts_at,ends_at) VALUES(?,1,?,1,1,0,1,'active',1,1,?)", l, who, t + 9e6); svc.run("UPDATE listings SET status='rented' WHERE id=?", l); };
  mk('bosh1'); rent(mk('ijara1'), 5); rent(mk('adminda'), 5); rent(mk('oziniki'), 1); held.bosh1 = 1; held.ijara1 = 5; held.adminda = 1; held.oziniki = 1;
  const r = makeReclaim(svc, hub, async (_l, n, still, rental) => { if (!ready) return false; assert.ok(still()); calls.push([n, !!rental]); held[n] = me.id; return true; }, () => assert.fail(), x => al.push(x), () => t, 1, [1]);
  let n = hub.next(me);
  const run = async () => { let on = true; const p = r.tick().finally(() => { on = false; }); while (on) { const js = await Promise.race([n, p.then(() => null)]) as any[] | null; if (!js) break; n = hub.next(me); js.forEach(j => hub.done(j.id, { ok: true, holder: held[j.username] })); } await p; };
  await run(); assert.equal(al.length, 0); ready = true; await run(); assert.deepEqual(calls, [['bosh1', false], ['adminda', true]]); assert.equal(al.length, 2); assert.match(al[0], /support akkauntda/);
  await run(); assert.equal(calls.length, 2); held.bosh1 = 7; t += 7 * 3600; await run(); assert.equal(calls.length, 3, "yana birovga o'tsa qaytariladi");
});

test("rasm bilan xabar: o'sha rasm yuboriladi, «ha rasm bn» tasdiq, keyingi gapda «shu rasmni» ishlaydi, boshqa gapga ilashmaydi", async () => {
  let out = '[[AMAL {"a":"xabar","kim":"emel3","matn":"boshqacha"}]]'; const { svc, s } = rig(() => out); const sent: any[] = [];
  svc.upsertUser({ id: 7, first_name: 'Kamil', username: 'emel3' } as any); let t = 1000;
  const o = makeOwner(svc, s, () => t, { sendMedia: (u, x, m, a) => sent.push([u, x, m.id, a]) }), say = async (x: string, m: any = null) => (await o.ask(1, x, false, false, '', m)).text;
  assert.match(await say('Emelga yana yoz va bu rasm bilan yizasan\nOooo qara sen buni korvossanmi dep', { id: 50, kind: 'rasm' }), /^✅.*rasm bilan/); assert.deepEqual(sent[0], [7, 'Oooo qara sen buni korvossanmi', 50, 1]);
  assert.match(await say('unga yoz salom', { id: 51, kind: 'video' }), /Tasdiqlaysizmi/); assert.match(await say('Ha rasm bn'), /^✅/); assert.equal(sent[1][2], 51);
  out = '[[AMAL {"a":"xabar","kim":"emel3","matn":""}]]'; t += 60; assert.equal(o.picture(1, { id: 60, kind: 'rasm' }), true); assert.equal(o.picture(1, { id: 61, kind: 'rasm' }), false, 'albomda bir marta so\'raladi');
  await say('emel3 ga shu rasmni yubor'); assert.deepEqual(sent[2], [7, '', 61, 1]);
  out = '[[AMAL {"a":"xabar","kim":"emel3","matn":"salom"}]]'; await say('emel3 ga yoz salom dep'); assert.equal(sent.length, 3, 'eski rasm oddiy xabarga ilashmaydi');
});

test('hazil gapga mos emoji, oddiy gapga tegilmaydi', () => {
  for (const [a, b] of [['dnx', 'dnx 🗿'], ['Pashole yoqole mazgi', 'Pashole yoqole mazgi 🗿'], ['mazgi xaxaxa', 'mazgi xaxaxa 🤣🤣'], ['dnx 🗿', 'dnx 🗿'], ["Pulingiz yo'qolmaydi", "Pulingiz yo'qolmaydi"], ['Kartangiz yoqolgan bolsa yozing', 'Kartangiz yoqolgan bolsa yozing'], ['Giftingiz tayyor', 'Giftingiz tayyor'], ['Bahodir haqida', 'Bahodir haqida']]) assert.equal(funny(a), b);
});

test("guruhga qo'shilish: «kuting» desa navbatga tushib o'zi qo'shiladi, «qo'shil» deyilsa tasdiq so'ralmaydi", async () => {
  const { svc, s, hub } = rig(() => '[[AMAL {"a":"qoshil","link":"https://t.me/forumgarant"}]]'); let t = 1_798_000_000, flood = true, n = 0, w = hub.next(me); const said: string[] = [];
  const g = makeGroups(svc, hub, () => {}, () => t);
  const run = async <T>(p: Promise<T>) => { const q = p.then(x => [x]); q.catch(() => {}); for (;;) { const js = await Promise.race([w, q.then(() => null, () => null)]) as any[] | null; if (!js) return (await q)[0]; w = hub.next(me); js.forEach(j => { n++; hub.done(j.id, flood ? { ok: false, error: 'FloodWaitError: A wait of 194 seconds is required (caused by JoinChannelRequest)' } : { ok: true, id: -9, title: 'Forum' }); }); } };
  const o = makeOwner(svc, s, () => 1000, { groups: { ...g, fresh: async () => {}, join: async () => "x ga qo'shildim" } as any, later: (_a, x) => said.push(x) }); assert.match((await o.ask(1, 'shunga qoshil', false, false, 'reklama t.me/forumgarant')).text, /^✅/);
  assert.match(await run(g.join('t.me/forumgarant', 1)), /4 daqiqa kutishni/); assert.match(await run(g.join('t.me/boshqa', 1)), /navbatda/); assert.equal(n, 1, 'kutishda Telegram bezovta qilinmaydi');
  const tell = (a: number, x: string) => { said.push(a + x); }; flood = false; await run(g.flush(tell)); assert.equal(n, 1); t += 230; await run(g.flush(tell)); assert.equal(n, 2); assert.match(said.at(-1)!, /^1✅ «Forum» ga qo'shildim/);
  await run(g.flush(tell)); assert.equal(n, 2, 'orasida tanaffus'); t += 60; await run(g.flush(tell)); assert.equal(n, 3); t += 60; await run(g.flush(tell)); assert.equal(n, 3, "navbat bo'sh");
});

test("AI egasini taniydi («menga» = o'zi) va mijozlarning ID, username, balansini ko'radi", async () => {
  let out = '[[AMAL {"a":"balans","kim":"menga","summa":5000}]]', sys = ''; const { svc, s } = rig(m => { sys = m[0].content; return out; });
  svc.upsertUser({ id: 7998, first_name: 'Камиль', username: 'emel3' } as any); const o = makeOwner(svc, s, () => 1000);
  assert.match((await o.ask(1, 'mani balansimga 5 ming tashla')).text, /\(ID 1\) balansiga/); await o.ask(1, 'ha'); assert.equal(svc.user(1)!.balance, 5000); assert.match(sys, /EGA \(hozir[^\n]*ID 1,/);
  out = 'javob'; await o.ask(1, 'emelni id si nechchi'); assert.match(sys, /TILGA OLINGAN[^]*Камиль @emel3, ID 7998, balans 0/); out = '[[AMAL {"a":"xabar","kim":"kamil","matn":"salom"}]]'; assert.match((await o.ask(1, 'kamil nechchi pul qoygan')).text, /ID 7998/);
  await s.vl; svc.run('DELETE FROM ai_hist'); await o.ask(1, 'nechta odam bor'); assert.doesNotMatch(sys, /TILGA OLINGAN/); assert.match(sys, /OXIRGI QO'SHILGAN[^]*@emel3/);
});

test("AI havolani qayta so'ramaydi, qo'lda qo'shilgan guruhni ko'radi, havola bilan reklama yoqadi", async () => {
  let sys = '', n = 0, last = ''; const { svc, s, hub } = rig(m => { sys = m[0].content; last = m.at(-1).content; return ++n === 1 ? "Hozircha yo'q, xato bo'lgan. Linkni qayta yuborsangiz, urinib ko'raman." : '[[AMAL {"a":"reklama","guruh":"https://t.me/forumgarant","ha":true}]]'; });
  let w = hub.next(me); const g = makeGroups(svc, hub, () => {}), said: string[] = [], o = makeOwner(svc, s, () => 1000, { groups: g, later: (_a, x) => said.push(x) });
  const run = async <T>(p: Promise<T>, r: any) => { for (;;) { const js = await Promise.race([w, p.then(() => null)]) as any[] | null; if (!js) return p; w = hub.next(me); js.forEach(j => hub.done(j.id, { ok: true, ...r[j.type] })); } };
  const r = await run(o.ask(1, 'Manbu yoqmi', false, false, 'https://t.me/forumgarant'), { groups: { groups: [] } });
  assert.equal(n, 2); assert.match(last, /Qayta so'rama/); assert.match(sys, /GAPDAGI HAVOLALAR[^\n]*forumgarant = hali/); assert.match(r.text, /qo'shilib, reklama YOQISH/);
  await o.ask(1, 'ha'); const js = await w; w = hub.next(me); assert.equal(js[0].type, 'join'); hub.done(js[0].id, { ok: true, id: -7, title: 'Forum' }); await new Promise(z => setTimeout(z, 5));
  assert.equal(g.list()[0].ads, 1); assert.equal(g.byLink('t.me/ForumGarant')?.id, -7); assert.match(said[0], /^✅/); assert.match(g.facts(['https://t.me/forumgarant']), /= «Forum», a'zoman/);
});

test("«hamsiga har 5 daqiqada»: bitta tasdiq bilan 3 guruhga ketadi, guruh kutishni so'rasa kutadi", async () => {
  const { svc, s, hub } = rig(() => '[[AMAL {"a":"reklama","guruh":"hamma","ha":true,"daqiqa":5}]]'); let t = 1_798_000_000, slow = 0; const got: number[] = [];
  const g = makeGroups(svc, hub, () => {}, () => t), o = makeOwner(svc, s, () => 1000, { groups: { ...g, fresh: async () => {} } }); let w = hub.next(me);
  for (const i of [1, 2, 3]) svc.run('INSERT INTO ad_groups(id,title) VALUES(?,?)', -i, 'Forum ' + i);
  assert.match((await o.ask(1, 'hamma gruhga har 5 daqiqada jonatsin')).text, /3 ta guruh \(Forum 1, Forum 2, Forum 3\)[^]*har guruhga 5 daqiqada/); await o.ask(1, 'ha'); assert.equal(g.gap(), 300);
  const tick = async () => { const p = g.tick().then(() => null); for (;;) { const js = await Promise.race([w, p]) as any[] | null; if (!js) return; w = hub.next(me); js.forEach(j => { got.push(j.chat); hub.done(j.id, j.chat === slow ? { ok: false, error: 'SlowModeWaitError: A wait of 900 seconds is required' } : { ok: true }); }); } };
  await tick(); assert.equal(got.length, 3); t += 60; await tick(); assert.equal(got.length, 3); t += 240; slow = -2; await tick(); assert.equal(got.length, 6);
  slow = 0; t += 300; await tick(); assert.equal(got.length, 8); t += 300; await tick(); assert.equal(got.length, 10); t += 330; await tick(); assert.equal(got.length, 13); assert.equal(g.list().filter(x => x.ads).length, 3);
});

test("kanal postlari: forvard qilinsa bitta «ha» bilan reklama bo'ladi, navbat bilan ketadi, o'chgani olinadi", async () => {
  let out = '[[AMAL {"a":"reklama_post","link":"https://t.me/kanal/12 t.me/c/123456/7"}]]', sys = ''; const { svc, s, hub } = rig(m => { sys = m[0].content; return out; }); let t = 1_798_000_000, err = ''; const got: any[] = [], al: string[] = [];
  const g = makeGroups(svc, hub, x => al.push(x), () => t), o = makeOwner(svc, s, () => 1000, { groups: { ...g, fresh: async () => {} } }); let w = hub.next(me);
  svc.run("INSERT INTO ad_groups(id,title,ads) VALUES(-1,'Forum',1)");
  const tick = async () => { t += 3700; const p = g.tick().then(() => null); for (;;) { const js = await Promise.race([w, p]) as any[] | null; if (!js) return; w = hub.next(me); js.forEach(j => { got.push(j); hub.done(j.id, err && j.type === 'forward' ? { ok: false, error: err } : { ok: true }); }); } };
  o.addPost(1, { ch: -1005, post: 21, title: 'Ijara' }); o.addPost(1, { ch: -1005, post: 22, uid: 1, msg: 9 }); assert.match(o.offerPosts(1), /«Ijara» kanalidan 2 ta postni forvard[^]*#21, #22[^]*Tasdiqlaysizmi/);
  assert.equal(g.posts().length, 0); assert.match((await o.ask(1, 'ha')).text, /^✅/); assert.equal(g.posts().length, 2); assert.match(g.facts(), /2 ta post/);
  await tick(); await tick(); await tick(); assert.deepEqual(got.map(j => [j.type, j.post]), [['forward', 21], ['forward', 22], ['forward', 21]]); assert.equal(got[1].msg, 9); assert.equal(got[1].chat, -1);
  err = 'ValueError: post topilmadi'; await tick(); assert.deepEqual(g.posts().map(p => p.post), [21]); assert.match(al[0], /#22/); assert.equal(g.list()[0].ads, 1);
  err = 'ChatSendMediaForbiddenError: x'; await tick(); assert.equal(got.at(-1).type, 'post'); assert.equal(g.list()[0].ads, 1); assert.equal(g.posts().length, 1);
  assert.match((await o.ask(1, 'shu postlarni reklama qil https://t.me/kanal/12 t.me/c/123456/7')).text, /^✅[^]*#12 \(t\.me\/kanal\/12\), #7/); assert.deepEqual(g.posts(), [{ username: 'kanal', post: 12 }, { ch: -100123456, post: 7 }]); assert.doesNotMatch(g.facts(['https://t.me/kanal/12']), /HAVOLALAR/);
  out = '[[AMAL {"a":"xabar","kim":"5","matn":"salom"}]]'; assert.match((await o.ask(1, '@ali ga yoz salom', false, false, '', null, true)).text, /Tasdiqlaysizmi/, "forvard qilingan begona gap o'zi buyruq bo'lmaydi"); assert.match(sys, /REKLAMA|reklama/);
});

test("ega yozib qo'yib jim qolsa, AI suhbatni o'zi davom ettiradi; ega buyrug'i AI'ni to'xtatmaydi", async t => {
  const { svc, s } = rig(() => 'Haha 😂'); const n = () => svc.all<any>("SELECT body FROM messages WHERE user_id=5 AND from_admin=1 AND body='Haha 😂'").length;
  t.mock.timers.enable({ apis: ['setTimeout', 'Date'], now: Date.now() }); const flush = async () => { for (let i = 0; i < 50; i++) await new Promise(r => setImmediate(r)); };
  s.add(5, 'Dnx', { admin: true, human: true }); s.adminReplied(5); s.add(5, 'Karoch'); assert.equal(await s.answer(5, 'acc'), false);
  t.mock.timers.tick(100_000); await flush(); assert.equal(n(), 0); t.mock.timers.tick(25_000); await flush(); assert.equal(n(), 1);
  s.adminReplied(5); s.add(5, 'gapir'); await s.answer(5, 'acc'); s.add(5, 'ozim yozdim', { admin: true, human: true }); t.mock.timers.tick(200_000); await flush(); assert.equal(n(), 1, 'admin javob bergan bo\'lsa aralashmaydi');
  s.reply(5, 'dnx'); assert.equal(s.humanNow(5), false);
});

test('hazil: stiker va GIF, ketma-ket yozilsa bitta javob, botda stiker belgisi ko\'rinmaydi', async () => {
  const outs = ['Eski javob', 'Pashol mazgi [[STIKER 🗿]]', '[[GIF kulgi]]', '[[GIF yomon narsa]]', '[[STIKER 😂]] ok', 'Salom [[STIKER 😂]]']; let first = true, sys = ''; const sent: string[] = [], fun: any[] = [];
  config.adminIds = [1]; const svc = makeService(openDb(':memory:')); svc.upsertUser({ id: 5, first_name: 'Kamil' });
  const s: any = makeSupport(svc, makeVoicelab(() => 'vlk_test_test_test_1', (async (_u: any, i: any) => { sys = JSON.parse(i.body).messages[0].content; if (first) { first = false; s.add(5, 'Kot'); void s.answer(5, 'acc'); } return Response.json({ choices: [{ message: { content: outs.shift() } }] }); }) as any),
    { text: (_u, t) => sent.push('bot:' + t), ring: () => {}, acc: async (_u, t) => { sent.push(t); return true; }, fun: (_u, x) => fun.push(x) });
  s.add(5, 'Dnx'); await s.answer(5, 'acc'); await wait(); assert.deepEqual(sent, ['Pashol mazgi']); assert.deepEqual(fun, [{ emoji: '🗿' }]); assert.equal(outs.length, 4, 'ikkinchi marta javob berilmaydi'); assert.match(sys, /HAZIL REJIMI/);
  await new Promise(r => setTimeout(r, 5)); const T = Date.now; Date.now = () => T() + 60_000;
  try { s.add(5, 'xaxa'); await s.answer(5, 'acc'); assert.deepEqual(fun[1], { gif: 'laughing' }); assert.equal(sent.length, 1); s.add(5, 'a'); await s.answer(5, 'acc'); assert.equal(fun.length, 2); assert.equal(sent.at(-1), '😂'); s.add(5, 'b'); await s.answer(5, 'acc'); assert.equal(sent.at(-1), 'ok'); assert.equal(fun.length, 2, 'tez-tez emas');
    Date.now = () => T() + 80_000; outs.unshift('Zor ekan', '[[STIKER 🔥]]'); s.add(5, '[gif]'); await s.answer(5, 'acc'); assert.ok((fun as any)[2].gif, "GIF'ga GIF"); assert.equal(sent.at(-1), 'Zor ekan'); Date.now = () => T() + 90_000; s.add(5, '[stiker 😎]'); await s.answer(5, 'acc'); assert.deepEqual(fun.pop(), { emoji: '🔥' }); fun.pop(); }
  finally { Date.now = T; }
  s.add(5, 'salom'); await s.answer(5, 'bot'); assert.equal(sent.at(-1), 'bot:Salom'); assert.doesNotMatch(sys, /HAZIL REJIMI/); assert.equal(fun.length, 2);
});

test("reklama havolalari: ega so'rasa guruhdagi xabarlar havolasi keladi", async () => {
  for (const x of ['Tashagan reklamalaringni  silkalarin ber kori', 'Nma devasan suka men grga tashagan reklamani habar silkasini ber koraman diman xz yaqindahisini']) assert.ok(wantsAdLinks(x), x);
  for (const x of ['hamma guruhga reklama tashla', 't.me/abc shu linkda reklama qil', 'reklama matniga link qosh', 'guruhga qoshil']) assert.ok(!wantsAdLinks(x), x);
  let n = 0; const { svc, s, hub } = rig(() => { n++; return 'x'; }); let w = hub.next(me); const g = makeGroups(svc, hub, () => {}, () => 1_798_000_000), o = makeOwner(svc, s, () => 1000, { groups: g });
  assert.match((await o.ask(1, 'reklama silkasini ber')).text, /ketmagan/);
  svc.run("INSERT INTO ad_groups(id,title,username,ads,last_at) VALUES(-1001,'Forum','forumsavdo',1,1797999400),(-100555,'Yopiq','',1,0)");
  const p = o.ask(1, 'tashagan reklamani silkasini ber'), [j] = await w as any[]; assert.equal(j.type, 'sent'); hub.done(j.id, { ok: true, sent: [{ chat: -1001, msgs: [{ id: 77, t: 1797999400 }] }, { chat: -100555, msgs: [{ id: 8, t: 1797999400 }] }] });
  const t = (await p).text; assert.match(t, /https:\/\/t\.me\/forumsavdo\/77/); assert.match(t, /https:\/\/t\.me\/c\/555\/8/); assert.match(t, /50 daqiqadan keyin/); assert.equal(n, 0);
});

test("telefonda ovozni nomi bilan almashtirish; boshqa gaplar ovozga tegmaydi", async () => {
  const V = [['x', 'Xurshid', ''], ['m', 'Mirzaev', 'male'], ['s', 'Safiya — Reassuring guide', 'female'], ['k', 'Kamol', 'male'], ['ka', 'Kamola — Silk', 'female'], ['r', 'Rustamjon', 'male'], ['a', 'Akmal', 'male'], ['me', 'Abdulaziz', '']].map(([id, name, gender]) => ({ id, name, gender, mine: id === 'me' }));
  for (const [t, id] of [['mirzayevga almashtir', 'm'], ['Mirziyoyevga', 'm'], ['sofiya ovozida', 's'], ['hurshidga', 'x'], ['kamolaga', 'ka'], ['kamolga', 'k'], ['safiyaning ovozida', 's'], ['salom dunyo', undefined]] as const) assert.equal(byName(t, V)?.id, id, t);
  const svc = makeService(openDb(':memory:')), p = makePhone(svc, { vl: { voices: async () => V } } as any), now = () => p.voiceOf(1);
  for (const t of ['Kamolga pul qo\'sh', 'Mirzaevga telefon qil', 'Rustamjonning narxini o\'zgartir', 'balans qancha', 'yana bitta savol bor']) assert.equal(await p.voice(1, t, true), null, t);
  assert.match((await p.voice(1, 'Xurshidga almashtir', true))!, /Xurshid/); assert.equal(now(), 'x');
  for (const [t, id] of [['Endi Mirzayevga o\'zgartir.', 'm'], ['Safiya-chi?', 's'], ['Akmal ovoziga o\'t', 'a'], ['Mening ovozimni qo\'y', 'me'], ['ovozingni qiz bolaga almashtir', 's'], ['yana boshqasi', 'k']] as const) { assert.ok(await p.voice(1, t, true), t); assert.equal(now(), id, t); }
  assert.equal(await p.voice(1, 'Mirzaevga pul qo\'sh', true), null); assert.equal(await p.voice(1, 'Kamolga telefon qil', true), null); assert.equal(now(), 'k');
  for (const [t, id] of [['Mirziyoyevga o\'t', 'm'], ['Sofiya ovozi kerak', 's'], ['Men ovozimga o\'t', 'me']] as const) { assert.ok(await p.voice(1, t, true), t); assert.equal(now(), id, t); }
  assert.match((await p.mark(1, '[[OVOZ Mirzaev]]', true))!, /Mirzaev/); assert.equal(now(), 'm'); assert.match((await p.mark(1, '[[OVOZ Pikachu]]', true))!, /topilmadi/); assert.equal(await p.mark(1, 'salom'), null); assert.match(await p.names(), /Safiya/); assert.doesNotMatch(await p.names(), /Abdulaziz/);
  assert.match((await p.voice(1, 'qanaqa ovozlar bor', true))!, /Xurshid, Mirzaev, Safiya/);
  // chatda ega buyursa asosiy ovoz almashadi
  const vid = () => svc.textSetting('ai_voice_id'); config.adminIds = [1]; svc.run("INSERT INTO settings(key,value) VALUES('ai_voice_id','me') ON CONFLICT(key) DO UPDATE SET value='me'"); let raw = 'Xo\'p', n = 0;
  const o = makeOwner(svc, { llm: async () => { n++; return raw; }, calls: () => [], last: () => undefined } as any, () => 1000, { phone: p });
  assert.match((await o.ask(1, 'Mirzaevga almashtir')).text, /asosiy ovozim Mirzaev/); assert.equal(vid(), 'm'); assert.equal(n, 0);
  for (const t of ['boshqa gap yo\'q', 'Kamolga ovozli xabar yubor', 'Kamolga pul qo\'sh', 'rahmat']) { await o.ask(1, t); assert.equal(vid(), 'm', t); }
  raw = '[[OVOZ Safiya]]'; assert.match((await o.ask(1, 'anu qizniki bilan gaplash')).text, /Safiya/); assert.equal(vid(), 's'); assert.match((await o.ask(1, 'oldingi ovozingga qayt')).text, /Mirzaev/); assert.equal(vid(), 'm');
  await p.voice(5, 'Abdulazizning ovoziga almashtir'); assert.notEqual(p.voiceOf(5), 'me', 'mijoz egasining shaxsiy ovozini ololmaydi');
});

test("kanal postini reklama qilish: matni ko'chirilmaydi, «ha, forvard qilib» qayta so'ralmaydi", async () => {
  let raw = ''; const { svc, s, hub } = rig(() => raw); const g = makeGroups(svc, hub, () => {}, () => 1_798_000_000), o = makeOwner(svc, s, () => 1_798_000_000, { groups: g });
  svc.run("INSERT INTO ad_groups(id,title,ads,last_at,err) VALUES(-1001,'Forum',1,1797999990,''),(-1002,'Garant',0,1797999000,'ChatWriteForbiddenError: x')");
  o.addPost(1, { ch: -1005, post: 10, title: 'Kanal', uid: 1, msg: 3 });
  raw = '[[AMAL {"a":"reklama_matn","matn":"Ijaraga arzon"}]]\n[[AMAL {"a":"reklama","guruh":"hamma","ha":true,"daqiqa":10}]]';
  let t = (await o.ask(1, 'Shuni jonat reklama qib belgila qogan eskini ochir har 10 minutda hozirham bita yubor')).text;
  assert.match(t, /1 ta postni forvard/); assert.doesNotMatch(t, /Reklama matni/); assert.match(t, /birinchisi hozir/); assert.match(t, /Garant: oldin yozishga/); assert.match(t, /Tasdiqlaysizmi/);
  raw += '\n[[AMAL {"a":"reklama_post","link":"asl"}]]';
  t = (await o.ask(1, 'Ha forvard qb jonat shundo rams bn shundo forward kanaldna ob')).text;
  assert.doesNotMatch(t, /Tasdiqlaysizmi/); assert.match(t, /✅/); assert.equal(g.posts()[0].post, 10); assert.equal(g.gap(), 600); assert.equal(svc.textSetting('ad_text'), ''); assert.ok(g.list().every(z => z.ads === 1));
  raw = '[[AMAL {"a":"balans","kim":"1","summa":5000}]]'; await o.ask(1, 'menga 5000 qosh'); t = (await o.ask(1, 'ha lekin forvard qilib')).text; assert.match(t, /Tasdiqlaysizmi/); assert.equal(svc.user(1)!.balance, 0, 'pulda tuzatish rozilik emas');
  raw = '[[AMAL {"a":"reklama_matn","matn":"Yangi"}]]'; assert.match((await o.ask(1, 'reklama matnini Yangi qil')).text, /Reklama matni/);
});

test("«hoz jonatchi»: faqat ochiq guruhga, post saqlanadi, qayta so'ralmaydi; «hammasiga» desa bloklangani ham sinaladi", async () => {
  let raw = ''; const { svc, s, hub } = rig(() => raw); const g = makeGroups(svc, hub, () => {}, () => 1_798_000_000), o = makeOwner(svc, s, () => 1_798_000_000, { groups: g });
  svc.run("INSERT INTO ad_groups(id,title,ads,last_at,err) VALUES(-1001,'Forum',1,1797999990,''),(-1002,'Garant',0,1797999000,'ChatWriteForbiddenError: x')");
  g.setPosts([{ ch: -1005, post: 10, title: 'Kanal', uid: 1, msg: 3 } as any]); g.setGap(10);
  raw = '[[AMAL {"a":"reklama","guruh":"hamma","ha":true,"daqiqa":10}]]\n[[AMAL {"a":"reklama_post","link":"asl"}]]';
  let t = (await o.ask(1, 'Hulas hoz jonatchi korichi')).text;
  assert.match(t, /^✅ «Forum»ga reklama hozir ketadi/); assert.doesNotMatch(t, /Garant|Tasdiqlaysizmi|oddiy matn/); assert.equal(g.posts().length, 1); assert.equal(svc.get<any>('SELECT last_at l FROM ad_groups WHERE id=-1001').l, 0);
  t = (await o.ask(1, 'prem oldim, hammasiga hozir jonat')).text; assert.match(t, /Garant: oldin yozishga/); assert.match(t, /Tasdiqlaysizmi/);
  raw = '[[AMAL {"a":"reklama_post","link":"asl"}]]'; assert.match((await o.ask(1, 'reklama postni olib tashla')).text, /oddiy matn/);
});

test("AI o'ylab topgan begona kanal havolasi reklamaga tushmaydi; «hoz bir marta jonat» AI'siz ishlaydi", async () => {
  let raw = '', n = 0; const { svc, s, hub } = rig(() => { n++; return raw; }); const g = makeGroups(svc, hub, () => {}, () => 1_798_000_000), o = makeOwner(svc, s, () => 1_798_000_000, { groups: { ...g, fresh: async () => {} } });
  svc.run("INSERT INTO ad_groups(id,title,ads,last_at) VALUES(-1001,'Forum',1,1797999990)");
  raw = '[[AMAL {"a":"reklama_post","link":"https://t.me/begona/10"}]]';
  assert.match((await o.ask(1, 'shuni reklama qil')).text, /qaysi post/); assert.equal(g.posts().length, 0);
  o.addPost(1, { ch: -1005, post: 10, title: 'Meniki', uid: 1, msg: 3 });
  assert.match((await o.ask(1, 'shuni reklama qil')).text, /^✅[^]*«Meniki»/); assert.equal(g.posts()[0].ch, -1005); assert.equal(g.posts()[0].username, undefined);
  n = 0; const t = (await o.ask(1, 'Ha yaxsbi hoz bir marta jonat')).text; assert.match(t, /^✅ «Forum»ga reklama hozir/); assert.equal(n, 0); assert.equal(g.posts()[0].ch, -1005);
  for (const q of ['hozir jonatma', 'hozir aliga rasm yubor', 'hozir @ali ga yubor']) assert.equal(wantsAdNow(q), false, q);
});

test("VoiceLab modeli 503 bersa boshqa model javob beradi, 402 da bermaydi", async () => {
  const used: string[] = []; let st = 503; const f = (async (_u: any, i: any) => { const m = JSON.parse(i.body).model; used.push(m); return m === 'aisha-gemma-4' ? new Response('{"error":{"code":"x"}}', { status: st }) : Response.json({ choices: [{ message: { content: 'zaxira' } }] }); }) as any;
  const vl = makeVoicelab(() => 'vlk_test_test_test_1', f); assert.equal(await vl.chat([{ role: 'user', content: 'x' }]), 'zaxira'); assert.deepEqual(used, ['aisha-gemma-4', 'aisha-nova']);
  st = 402; used.length = 0; await assert.rejects(vl.chat([{ role: 'user', content: 'x' }]), /402/); assert.deepEqual(used, ['aisha-gemma-4']);
});
test('support akkauntga chek rasmi: AI ko\'radi, Humo kirimi kelgach balansga o\'zi tushadi; boshqa rasmga oddiy javob', async () => {
  const { mkdtempSync } = await import('node:fs'), { tmpdir } = await import('node:os'), { join } = await import('node:path');
  const now = Math.floor(Date.now() / 1000), d = new Date((now + 5 * 3600 - 300) * 1000), p = (n: number) => String(n).padStart(2, '0');
  let chek = true;
  const { svc, s, hub } = rig(m => Array.isArray(m.at(-1).content) ? JSON.stringify({ receipt: chek, ok: true, amount_uzs: chek ? 75000 : 0, amount_rub: 0, date: `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`, time: `${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`, text: chek ? 'bank cheki' : 'mushuk rasmi' }) : 'JAVOB ' + (JSON.stringify(m).includes('mushuk rasmi') ? 'mushuk' : ''));
  const app = (buildApi as any)(svc, '/nonexistent', mkdtempSync(join(tmpdir(), 'chek-')), ...new Array(9).fill(undefined), s, hub), post = async (url: string, payload: any) => (await app.inject({ method: 'POST', url: '/api/ua' + url, headers: { 'x-ua-key': hub.key() }, payload })).json();
  svc.run("INSERT INTO settings(key,value) VALUES('chek_other','0')");
  const image = Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.alloc(300)]).toString('base64'), pic = (id: number) => post('/msg', { from: { id, first_name: 'Ali' }, text: '', media: { id: 1, kind: 'rasm' }, image });
  assert.equal((await post('/card', { ref: 'humocardsbot:7', text: '➕ 75 000.00 UZS\n💳 HUMOCARD *1234', at: now - 300 })).saved, true);
  const next = post('/next', { me }); await pic(5); const j = (await next).jobs; await post('/done', { id: j[0]?.id, ok: true });
  assert.match(j[0]?.text ?? '', /Chekni ko'rdim: 75 000/); await new Promise(r => setTimeout(r, 100)); assert.equal(svc.user(5)!.balance, 75000);
  assert.equal(svc.all("SELECT 1 FROM topups WHERE status='approved'").length, 1);
  chek = false; await pic(5); for (let i = 0; i < 40 && !svc.get("SELECT 1 FROM messages WHERE body LIKE 'JAVOB%'"); i++) await new Promise(r => setTimeout(r, 50));
  for (const x of (await post('/next', { me })).jobs) await post('/done', { id: x.id, ok: true }); // kutayotgan ish qolmasin
  assert.ok(svc.get("SELECT 1 FROM messages WHERE body='JAVOB mushuk'")); assert.equal(svc.user(5)!.balance, 75000);
});
