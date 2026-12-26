import { test } from 'node:test'; import assert from 'node:assert/strict';
import { openDb } from '../server/db.ts'; import { makeService } from '../server/service.ts'; import { makePenalty, kick, verdict, type Kick } from '../server/penalty.ts';
function boot() {
  const msgs: [number, string][] = [], st = { t: 1_800_000_000, r: [] as number[] }, svc = makeService(openDb(':memory:'), (u, t) => msgs.push([u, t]));
  for (const i of [1, 2, 3]) svc.upsertUser({ id: i, first_name: 'U' + i });
  const g = makePenalty(svc, { clock: () => st.t, rnd: n => (st.r.length ? st.r.shift()! : 0) % n }); return { svc, g, st, msgs };
}
const K = (s: 0 | 1, out: Kick['out']): Kick => ({ s, z: 0, p: 70, d: 1, out });
/** 1-o'yinchi hammasini uradi, 2-chisi doim ushlatadi */
function duel(g: ReturnType<typeof boot>['g'], a: number, b: number) {
  for (let i = 0; i < 16; i++) { const v = g.state(a)!; if (v.end) break; const sh = v.role === 'shoot'; g.move(a, { n: v.n, z: sh ? 0 : 4, p: 70 }); g.move(b, { n: v.n, z: sh ? 5 : 4, p: 70 }); } return g.state(a)!;
}
test('zarba qoidasi va hisob', () => {
  assert.equal(kick(0, 70, 0), 'save'); assert.equal(kick(0, 70, 3), 'goal'); assert.equal(kick(0, 40, 3), 'save'); assert.equal(kick(0, 40, 4), 'goal'); assert.equal(kick(0, 86, 5), 'miss'); assert.equal(kick(0, 86, 0), 'miss');
  const h: Kick[] = []; for (let i = 0; i < 3; i++) h.push(K(0, 'goal'), K(1, 'save')); assert.equal(verdict(h.slice(0, 5)), null); assert.equal(verdict(h), 0, '3:0, raqibga 2 ta qoldi');
  const e: Kick[] = []; for (let i = 0; i < 5; i++) e.push(K(0, 'goal'), K(1, 'goal')); assert.equal(verdict(e), null); assert.equal(verdict([...e, K(0, 'goal')]), null); assert.equal(verdict([...e, K(0, 'goal'), K(1, 'miss')]), 0); assert.equal(verdict([...e, K(0, 'miss'), K(1, 'goal')]), 1);
  for (let i = 0; i < 3; i++) e.push(K(0, 'goal'), K(1, 'goal')); assert.equal(verdict(e), 2);
});
test("robot: yutgan kubok oladi, kuniga 60 dan oshmaydi, tashlab ketsa kubok yo'q", () => {
  const { g, st, svc } = boot();
  g.info(1); const play = () => { let v = g.bot(1, 3); for (let i = 0; i < 16 && !v.end; i++) { const h = JSON.parse(svc.get<{ shots: string }>('SELECT shots FROM game_user WHERE user_id=1')!.shots).length; st.r = v.role === 'shoot' ? (h >= 3 ? [99, 5] : [5]) : [50, 99, 4]; v = g.move(1, { n: v.n, z: v.role === 'shoot' ? 0 : 4, p: 70 }); } return v; };
  const v = play(); assert.equal(v.res, 'win'); assert.equal(v.cups, 10); for (let i = 0; i < 6; i++) play(); assert.equal(g.info(1).cups, 60); assert.equal(g.info(1).botLeft, 0); assert.equal(g.info(1).wins, 7); assert.equal(g.info(1).place, 1);
  st.t += 86400; assert.equal(g.info(1).botLeft, 60); g.bot(1, 1); g.leave(1); assert.equal(g.info(1).cups, 60); assert.equal(g.info(1).streak, 0); assert.throws(() => g.bot(1, 9)); assert.equal(svc.user(1)!.balance, 0, "pul aralashmaydi");
});
test('ikki odam: raqib tanlovi yurishdan oldin sizmaydi, kubok juftlikka kuniga 3 marta', () => {
  const { g } = boot(); assert.equal(g.find(1), null); assert.equal(g.find(1), null); const v = g.find(2)!; assert.equal(v.role, 'dive'); assert.equal(g.state(1)!.role, 'shoot');
  g.move(1, { n: 0, z: 0, p: 70 }); assert.ok(!JSON.stringify(g.state(2)).includes('"z"')); assert.equal(g.state(1)!.sent, true); g.move(1, { n: 0, z: 5, p: 70 }); g.move(2, { n: 0, z: 5 }); assert.deepEqual(g.state(2)!.hist[0], { s: 1, z: 0, p: 70, d: 5, out: 'goal' });
  const e = duel(g, 1, 2); assert.equal(e.res, 'win'); assert.equal(e.cups, 25); assert.equal(g.state(2)!.res, 'lose'); assert.equal(g.info(2).cups, 0);
  for (let i = 0; i < 3; i++) { g.find(1); g.find(2); duel(g, 1, 2); } assert.equal(g.info(1).cups, 75);
});
test("yurmagan odam yutqazadi; do'st taklifi bir marta ishlaydi", () => {
  const { g, st, msgs, svc } = boot(), c = g.invite(1).code; assert.throws(() => g.accept(1, c), /sizning/); assert.equal(g.host(c), 1); g.bot(2, 1); g.accept(2, c); assert.match(msgs[0][1], /U2 taklifingizni/); assert.throws(() => g.accept(3, c), /eskirgan/); assert.throws(() => g.bot(1, 1), /tugamagan/);
  g.move(1, { n: 0, z: 0, p: 70 }); st.t += 60; assert.equal(g.state(1)!.n, 0); st.t += 31; g.tick(); assert.equal(g.state(1)!.n, 1); g.move(1, { n: 1, z: 0 }); st.t += 31; const v = g.state(1)!; assert.equal(v.res, 'win'); assert.equal(v.why, 'time');
  assert.throws(() => g.move(3, { n: 0, z: 0 }), /topilmadi/); svc.run("INSERT INTO settings(key,value) VALUES('game_on','0')"); assert.throws(() => g.bot(1, 1), /yopiq/); st.t += 2000; g.tick(); assert.equal(g.state(1), null);
});
