import { test } from 'node:test';
import assert from 'node:assert/strict';
import { config } from '../server/config.ts';
import { openDb } from '../server/db.ts';
import { makeService } from '../server/service.ts';
import { makeSupport, makeVoicelab, wantsAdmin } from '../server/ai.ts';
import { buildApi } from '../server/api.ts';
import { signInitData } from '../server/auth.ts';

function rig(reply: () => string | null) {
  const svc = makeService(openDb(':memory:'));
  svc.upsertUser({ id: 5, first_name: 'Ali', username: 'ali' });
  svc.run("INSERT INTO settings(key,value) VALUES('vl_key','vlk_test_test_test_1')");
  const sent: any[] = [], rings: number[] = [], prompts: any[] = []; let t = 1_800_000_000;
  const vl = makeVoicelab(() => svc.textSetting('vl_key'), (async (_u: any, i: any) => { prompts.push(JSON.parse(i.body)); const r = reply(); return r === null ? new Response('{"error":{"code":"insufficient_credits"}}', { status: 402 }) : Response.json({ choices: [{ message: { content: r } }] }); }) as any);
  const s = makeSupport(svc, vl, { text: (u, x) => sent.push([u, x]), ring: u => rings.push(u) }, () => t);
  return { svc, s, sent, rings, prompts, go: (d: number) => { t += d; }, vl };
}

test('AI javob beradi, jonli ma\'lumot bilan; pul amali yo\'q', async () => {
  const { svc, s, sent, rings, prompts } = rig(() => '**Ijaralar** bo\'limini oching.');
  s.add(5, 'gift qayerda'); assert.equal(await s.answer(5, 'bot'), true);
  assert.deepEqual(sent, [[5, "Ijaralar bo'limini oching."]]); assert.equal(rings.length, 0);
  assert.match(prompts[0].messages[0].content, /Balans: 0 so'm/); assert.equal(prompts[0].messages.at(-1).content, 'gift qayerda');
  const m = svc.all<any>('SELECT * FROM messages ORDER BY id'); assert.equal(m[1].ai, 1); assert.equal(m[0].read, 1);
});

test('admin chaqirish: har daqiqada, admin javob bersa to\'xtaydi, kuniga 5 marta', async () => {
  const { svc, s, sent, rings, prompts, go } = rig(() => 'Tushunarsiz. [[ADMIN]]');
  s.add(5, 'admin chaqir'); await s.answer(5, 'bot');
  assert.equal(prompts.length, 0); assert.equal(rings.length, 1); assert.match(sent[0][1], /chaqirdim/);
  go(60); s.tick(); go(60); s.tick(); assert.equal(rings.length, 3);
  s.adminReplied(5); go(60); s.tick(); assert.equal(rings.length, 3);
  s.add(5, 'rahmat'); assert.equal(await s.answer(5, 'bot'), false); // odam gaplashyapti: AI jim
  go(1000); s.add(5, 'pulim ketdi'); await s.answer(5, 'bot'); assert.equal(rings.length, 4); assert.doesNotMatch(sent.at(-1)[1], /ADMIN/);
  for (let i = 0; i < 20; i++) { go(60); s.tick(); } assert.equal(rings.length, 13); // ko'pi bilan 10 marta
  for (let i = 0; i < 5; i++) { s.add(5, 'admin kerak'); await s.answer(5, 'bot'); s.stopCall(5); }
  assert.match(sent.at(-1)[1], /Bugun admin/); assert.equal(svc.textSetting('acall_5'), '');
});

test('AI xato bersa yoki o\'chiq bo\'lsa adminga boradi', async () => {
  const { svc, s } = rig(() => null);
  s.add(5, 'savol'); assert.equal(await s.answer(5, 'bot'), false); assert.match(svc.textSetting('ai_err'), /insufficient_credits/);
  svc.run("INSERT INTO settings(key,value) VALUES('ai_on','0')"); assert.equal(s.enabled(), false);
});

test('admin so\'rashni taniydi', () => {
  for (const x of ['admin chaqir', 'Admin kk', 'adminni chaqr', 'operator bn gaplashsam', 'админ нужен', 'admin']) assert.equal(wantsAdmin(x), true, x);
  for (const x of ['gift qancha turadi', 'admin panel nima degani o\'zi bilmayman', 'premium olsam boladimi']) assert.equal(wantsAdmin(x), false, x);
});

test('ilova chati: AI javobi; kalit admin javobida ko\'rinmaydi', async () => {
  config.botToken = '111:TEST'; config.adminPassword = 'pw123'; config.adminIds = [1];
  const { svc, s } = rig(() => 'Salom!');
  const args: any[] = [svc, '/nonexistent']; args[12] = s;
  const app2 = (buildApi as any)(...args), h = { 'x-init-data': signInitData({ id: 5, first_name: 'Ali' }, config.botToken) };
  assert.equal((await app2.inject({ method: 'POST', url: '/api/chat', headers: h, payload: { text: 'salom' } })).json().ai, true);
  await new Promise(r => setTimeout(r, 30));
  const m = (await app2.inject({ url: '/api/chat', headers: h })).json().messages; assert.equal(m.at(-1).body, 'Salom!'); assert.equal(m.at(-1).ai, 1);
  const tok = (await app2.inject({ method: 'POST', url: '/api/admin/login', payload: { password: 'pw123' } })).json().token, ah = { authorization: `Bearer ${tok}` };
  for (const u of ['/api/admin/ai', '/api/admin/settings']) { const r = await app2.inject({ url: u, headers: ah }); assert.equal(r.statusCode, 200); assert.doesNotMatch(r.body, /vlk_test/); }
  assert.equal((await app2.inject({ url: '/api/admin/ai', headers: h })).statusCode, 401);
});
