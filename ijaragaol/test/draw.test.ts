import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makeDraw } from '../server/draw.ts'; import { config } from '../server/config.ts';
const DAY = 86400;
function boot(n = 8) {
  if (!config.adminIds.includes(1000)) config.adminIds.push(1000);
  const msgs: [number, string][] = [], posts: string[] = [], st = { t: Math.floor(Date.now() / 1000), dead: new Set<number>(), left: new Set<number>(), fail: '' }, svc = makeService(openDb(':memory:'), (u, t) => msgs.push([u, t])), seen: number[][] = [];
  for (let i = 1; i <= n; i++) { svc.upsertUser({ id: i, first_name: 'U<' + i }); svc.run('UPDATE users SET created_at=? WHERE id=?', st.t - 200 * DAY, i); }
  svc.upsertUser({ id: 1000, first_name: 'Ega' });
  const io = { post: async (_c: string, h: string) => { if (st.fail === 'post') throw new Error('not admin'); posts.push(h); return posts.length; }, count: async () => {}, alive: async (u: number) => { if (st.fail === 'net') throw new Error('net'); return !st.dead.has(u); }, member: async (u: number) => !st.left.has(u) };
  const d = makeDraw(svc, io, { clock: () => st.t, picked: (_x, w) => seen.push(w.map(k => k.user_id)) });
  return { svc, d, st, msgs, posts, seen };
}
const B = { prize: '1 oylik Telegram Premium', winners: 3, days: 5, channel: '@kanalim' };
test("konkurs: o'chirilgan va kanaldan chiqqanlar yutmaydi; ega tasdiqlamaguncha e'lon qilinmaydi; istagancha qayta tanlanadi", async () => {
  const { d, st, msgs, posts, seen } = boot(); st.fail = 'post'; await assert.rejects(d.create(B), /admin qiling/); st.fail = ''; const { id } = await d.create(B); await assert.rejects(d.create(B), /tugamagan/);
  st.left.add(8); await assert.rejects(d.join(8, id), /obuna/); st.left.delete(8); for (const u of [1, 2, 3, 4, 5, 6, 7, 8, 1000]) { await d.join(u, id); await d.join(u, id); } assert.equal(d.info(1)!.count, 9);
  st.dead.add(1); st.left.add(2); st.t += 6 * DAY; await assert.rejects(d.join(3, id), /tugagan/); st.fail = 'net'; await assert.rejects(d.tick(), /net/); assert.equal(seen.length, 0); st.fail = ''; await d.tick(); await d.tick();
  assert.equal(seen.length, 1); const w = seen[0]; assert.equal(new Set(w).size, 3); assert.ok(w.every(u => u >= 3 && u <= 8)); assert.equal(posts.length, 1); assert.equal(msgs.length, 0); assert.deepEqual(d.info(1)!.list, []);
  await d.act(id, 'redraw', w[0]); await assert.rejects(d.act(id, 'redraw', w[0]), /yo'q/); let now = d.adminList()[0].wins.map(x => x.user_id); assert.equal(now.length, 3); assert.ok(!now.includes(w[0])); assert.equal(posts.length, 1);
  await d.act(id, 'approve'); await assert.rejects(d.act(id, 'approve')); assert.equal(posts.length, 2); assert.match(posts[1], /U&lt;/); assert.deepEqual(msgs.map(m => m[0]).sort(), now.sort()); assert.equal(d.info(1)!.list.length, 3);
  await d.act(id, 'redraw', now[0]); assert.equal(posts.length, 3); await d.act(id, 'more'); assert.equal(d.adminList()[0].wins.length, 4); now = d.adminList()[0].wins.map(x => x.user_id);
  await assert.rejects(d.act(id, 'redraw', now[0]), /qolmadi/); assert.equal(d.adminList()[0].wins.length, 4, "o'rniga odam bo'lmasa eski g'olib qoladi");
});
test("do'st faqat yangi va o'zi qatnashsa sanaladi, 10 tadan oshmaydi, imkoniyatni oshiradi", async () => {
  const { svc, d, st } = boot(3), { id } = await d.create({ ...B, winners: 1 }); await d.join(1, id);
  d.visit(id, 2, 1); await d.join(2, id); assert.equal(d.info(1)!.friends, 0, 'eski odam sanalmaydi'); d.visit(id, 1, 1); assert.equal(d.info(1)!.friends, 0);
  for (let i = 100; i < 112; i++) { svc.upsertUser({ id: i, first_name: 'N' }); d.visit(id, i, 1); if (i === 100) assert.equal(d.info(1)!.friends, 0); await d.join(i, id); } assert.equal(d.info(1)!.friends, 12); assert.equal(d.info(1)!.tickets, 11);
  svc.upsertUser({ id: 200, first_name: 'N' }); d.visit(id, 200, 3); await d.join(200, id); assert.equal(d.info(3)!.friends, 0, "o'zi qatnashmagan chaqirolmaydi"); assert.equal(d.visit(id + 1, 5, 0), null); assert.equal(d.banner(5).length, 1);
  let sum = 0; const e = makeDraw(svc, { post: async () => 1, count: async () => {}, alive: async () => true, member: async () => true }, { clock: () => st.t, rnd: n => { sum = n; return 10; } }); await e.act(id, 'finish'); assert.equal(sum, 11 + 14); assert.equal(e.adminList()[0].wins[0].user_id, 1);
});
test("2 ta Premium + 8 ta tasodifiy balans: summa chegarada, mijoz qutini bir marta ochadi, olgandan keyin almashtirib bo'lmaydi", async () => {
  const { svc, d, st, msgs, posts } = boot(16); await assert.rejects(d.create({ ...B, balN: 8, balMin: 5000, balMax: 1000 }), /Balans/); const { id } = await d.create({ ...B, winners: 2, balN: 8, balMin: 1000, balMax: 10_000 });
  assert.match(posts[0], /1–2-o'rin: <b>1 oylik Telegram Premium<\/b>\n💰 3–10-o'rin: <b>tasodifiy balans/); assert.doesNotMatch(posts[0], /10 ?000|1000/);
  for (let u = 1; u <= 13; u++) await d.join(u, id); st.dead.add(1); st.t += 6 * DAY; await d.tick(); let w = d.adminList()[0].wins; assert.deepEqual(w.map(x => x.place), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); assert.ok(w.every((x, i) => i < 2 ? x.bal === 0 : x.bal >= 1000 && x.bal <= 10_000 && x.bal % 100 === 0));
  await d.act(id, 'redraw', w[4].user_id); w = d.adminList()[0].wins; assert.equal(w[4].place, 5); assert.ok(w[4].bal >= 1000); const a = w[2], p = w[0]; assert.throws(() => d.claim(a.user_id, id), /topilmadi/, 'tasdiqlanmaguncha olinmaydi');
  await d.act(id, 'approve'); assert.equal(msgs.length, 10); assert.ok(![...msgs.map(m => m[1]), ...posts].some(t => t.includes(String(a.bal)))); assert.equal(d.banner(a.user_id)[0].title, "Sizga sovg'a bor"); assert.equal(d.info(p.user_id)!.list[2].sum, undefined); assert.equal(d.info(a.user_id)!.list[2].sum, undefined);
  assert.throws(() => d.claim(p.user_id, id), /topilmadi/); assert.equal(d.claim(a.user_id, id).sum, a.bal); assert.throws(() => d.claim(a.user_id, id)); assert.equal(svc.user(a.user_id)!.balance, a.bal); assert.equal(d.banner(a.user_id).length, 0); assert.equal(d.info(a.user_id)!.list[2].sum, a.bal);
  await assert.rejects(d.act(id, 'redraw', a.user_id), /olib bo'lgan/); await d.act(id, 'morebal'); assert.equal(d.adminList()[0].wins.at(-1)!.place, 11); assert.ok(d.adminList()[0].wins.at(-1)!.bal > 0);
});
test("aniq vaqt: 1-yanvar 00:00 Toshkent; o'tgan vaqt olinmaydi", async () => {
  const { d, st, posts, seen } = boot(4); st.t = Date.parse('2026-12-26T18:00:00Z') / 1000; await assert.rejects(d.create({ ...B, end: '2026-12-26T23:05' }), /10 daqiqa/); const { id } = await d.create({ ...B, end: '2027-01-01T00:00' });
  assert.match(posts[0], /1-yanvar, 00:00<\/b> \(Toshkent/); await d.join(1, id); st.t = Date.parse('2026-12-31T18:59:59Z') / 1000; await d.tick(); assert.equal(seen.length, 0); st.t++; await d.tick(); assert.deepEqual(seen, [[1]]);
});
test("Premium g'olibi: o'zi yoki 35 000 balans, faqat bittasi va bir marta", async () => {
  const { svc, d, st, msgs } = boot(3), { id } = await d.create({ ...B, winners: 3, premBal: 35_000 }); for (const u of [1, 2, 3]) await d.join(u, id); st.t += 6 * DAY; await d.tick(); assert.throws(() => d.claim(1, id), /topilmadi/); await d.act(id, 'approve');
  assert.match(msgs[0][1], /yoki o'rniga 35000 so'm balans/); assert.equal(d.banner(1)[0].title, "Sizga sovg'a bor"); assert.equal(d.claim(1, id).sum, 35_000); assert.equal(svc.user(1)!.balance, 35_000); assert.throws(() => d.claim(1, id, 'prize')); assert.throws(() => d.claim(1, id)); await assert.rejects(d.act(id, 'redraw', 1));
  assert.equal(d.claim(2, id, 'prize').sum, 0); assert.throws(() => d.claim(2, id)); assert.equal(svc.user(2)!.balance, 0); assert.equal(d.banner(2).length, 0); assert.equal(msgs.filter(m => m[0] === 1000 && /Konkurs, /.test(m[1])).length, 2); assert.equal(d.adminList()[0].wins.find(w => w.user_id === 3)!.got, 0);
});
