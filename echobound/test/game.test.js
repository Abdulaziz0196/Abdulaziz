import test from 'node:test';
import assert from 'node:assert/strict';
import { Session, applyAward, newProfile } from '../shared/session.js';
import { CORE, FALL_Y, GATES, NOTE_TRACES, PYLONS, RELAY, SOLIDS, TRACES, height, medal } from '../shared/world.js';
import { groundAt, step } from '../shared/physics.js';

// Bot haqiqiy fizika bilan yuradi, teleport qilmaydi.
export class Bot {
  constructor(s, id = 'a') { this.s = s; this.id = id; this.t = 0; const p = s.players.get(id); this.p = { x: p.x, y: p.y, z: p.z, vx: 0, vy: 0, vz: 0, ground: true }; }
  tick(dx, dz, jump, sprint = true) {
    const dt = 1 / 60; step(this.p, { x: dx, z: dz, jump, sprint }, dt, this.s.door); this.t += dt;
    assert.ok(this.s.move(this.id, { ...this.p, yaw: 0 }, this.t), 'server harakatni rad etdi'); this.s.tick(this.t);
  }
  go(x, z, r = 0.9, max = 30) {
    const t0 = this.t; let stuck = 0, side = 1, dodge = 0;
    while (Math.hypot(x - this.p.x, z - this.p.z) > r) {
      if (this.t - t0 > max) throw new Error(`yetib bormadi ${x},${z}; hozir ${this.p.x.toFixed(1)},${this.p.z.toFixed(1)}`);
      const d = Math.hypot(x - this.p.x, z - this.p.z), dx = (x - this.p.x) / d, dz = (z - this.p.z) / d;
      const ax = this.p.x + dx * 1.3, az = this.p.z + dz * 1.3;
      const jump = SOLIDS.some(s => (s.kind === 'hurdle') && Math.abs(ax - s.x) < s.w / 2 + .4 && Math.abs(az - s.z) < s.d / 2 + .4)
        || (this.p.ground && groundAt(this.p.x + dx * .5, this.p.y, this.p.z + dz * .5) < FALL_Y);
      if (Math.hypot(this.p.vx, this.p.vz) < 1.5) stuck++; else stuck = 0;
      if (stuck > 12) { dodge = 40; stuck = 0; side = -side; }
      if (dodge-- > 0) this.tick(-dz * side, dx * side, false); else this.tick(dx, dz, jump);
      assert.ok(this.p.y > FALL_Y, 'yoriqqa tushdi');
    }
  }
}
export function setup() {
  const events = [], profile = newProfile();
  const s = new Session(e => { events.push(e); if (e.e === 'award') applyAward(profile, e); });
  s.add('a', { name: 'Bot', color: 0 });
  return { s, events, profile, bot: new Bot(s) };
}

test('izlar, darvozalar va obyektlar ochiq joyda', () => {
  for (const o of [...TRACES.filter(t => !t.y), ...GATES]) {
    assert.ok(height(o.x, o.z) > -1);
    assert.ok(!SOLIDS.some(s => s.y0 < 1 && s.y1 > 1 && Math.abs(o.x - s.x) < s.w / 2 + .3 && Math.abs(o.z - s.z) < s.d / 2 + .3), JSON.stringify(o));
  }
});

test('ekspeditsiya boshidan oxirigacha yakunlanadi', () => {
  const { s, events, profile, bot } = setup();
  bot.go(-5, 38, 2); s.act('a', { type: 'trace', i: 0 }, bot.t);
  const via = { 1: [[-14, 30], [-13, -8], [-33, -14]], 2: [[-46, 0]], 3: [[-35, 26], [0, 24], [16, 0], [16, 14], [31, 13]], 4: [[17, 14], [17, -26], [23, -40]] };
  for (const i of NOTE_TRACES) { for (const [x, z] of via[i]) bot.go(x, z); bot.go(TRACES[i].x, TRACES[i].z, 2); s.act('a', { type: 'trace', i }, bot.t); }
  const notes = s.state(bot.t).notes;
  assert.ok(notes.every(n => n != null));
  bot.go(17, -26); bot.go(12, -12);
  for (const i of notes) { bot.go(PYLONS[i].x, PYLONS[i].z + 2.2, 0.8); s.act('a', { type: 'pylon', i }, bot.t); }
  assert.ok(s.door);
  bot.go(15, 0); bot.go(15, 25); bot.go(RELAY.x - 1, RELAY.z - 2); s.act('a', { type: 'race' }, bot.t);
  const path = [GATES[0], GATES[1], GATES[2], { x: 47, z: -2 }, ...GATES.slice(3)];
  for (const g of path) bot.go(g.x, g.z, 0.9);
  const end = events.find(e => e.e === 'raceEnd');
  assert.ok(end.time, 'poyga tugamadi'); console.log('poyga vaqti', end.time.toFixed(1), end.medal);
  assert.ok(s.cell);
  bot.go(0, -27); bot.go(CORE.x, CORE.z + 3); s.act('a', { type: 'core' }, bot.t);
  assert.ok(s.done); console.log('jami', bot.t.toFixed(0), 's');
  assert.equal(profile.runs, 1); assert.equal(profile.log.length, 5); assert.ok(profile.xp >= 700);
  s.act('a', { type: 'restart' }, bot.t); assert.ok(!s.done && !s.door);
});

test("tomdagi yashirin izga qutilar orqali chiqish mumkin", () => {
  const { s, bot } = setup();
  bot.p = { x: -17, y: 0, z: 10, vx: 0, vy: 0, vz: 0, ground: true };
  Object.assign(s.players.get('a'), { x: -17, z: 10, y: 0 });
  for (let i = 0; i < 260; i++) { const go = bot.p.x > -24; bot.tick(go ? -1 : 0, 0, true, false); }
  assert.ok(bot.p.y > 3.4, `y=${bot.p.y}`);
  s.act('a', { type: 'trace', i: 5 }, bot.t); assert.ok(s.traces.includes(5));
});

test('firibgarlik rad etiladi', () => {
  const { s } = setup();
  s.act('a', { type: 'trace', i: 1 }, 1); s.act('a', { type: 'core' }, 1); s.act('a', { type: 'race' }, 1); s.act('a', { type: 'pylon', i: 0 }, 1);
  assert.deepEqual([s.traces.length, s.done, s.players.get('a').race, s.progress.length], [0, false, null, 0]);
  assert.equal(s.move('a', { x: 0, y: 0, z: -37, yaw: 0 }, 1), false);
  assert.equal(s.move('a', { x: NaN, y: 0, z: 0, yaw: 0 }, 1), false);
  assert.ok(s.state(1).notes.every(n => n === null), 'yechim oldindan oshkor bo‘lmasin');
});

test("noto'g'ri ketma-ketlik tozalanadi", () => {
  const { s, events } = setup(); const p = s.players.get('a'); let t = 1;
  for (const i of [...s.seq].reverse()) { p.x = PYLONS[i].x; p.z = PYLONS[i].z + 2; p.y = 0; s.act('a', { type: 'pylon', i }, t++); }
  assert.ok(!s.door && s.progress.length === 0 && events.some(e => e.e === 'wrong'));
});

test('medallar', () => { assert.equal(medal(5), 'gold'); assert.equal(medal(59), 'bronze'); assert.equal(medal(61), null); });
