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
  svc.upsertUser({ id: 200, first_name: 'N' }); d.visit(id, 200, 3); await d.join(200, id); assert.equal(d.info(3)!.friends, 0, "o'zi qatnashmagan chaqirolmaydi"); assert.equal(d.visit(id + 1, 5, 0), null); assert.equal(d.banner().length, 1);
  let sum = 0; const e = makeDraw(svc, { post: async () => 1, count: async () => {}, alive: async () => true, member: async () => true }, { clock: () => st.t, rnd: n => { sum = n; return 10; } }); await e.act(id, 'finish'); assert.equal(sum, 11 + 14); assert.equal(e.adminList()[0].wins[0].user_id, 1);
});
