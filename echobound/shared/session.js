// O'yin qoidalari. Solo rejimda qurilmada, onlayn rejimda faqat serverda ishlaydi.
import { CORE, GATES, GATE_R, LAB, NOTE_TRACES, PYLONS, RACE_LIMIT, RELAY, SPAWN, TRACES, height, insideLab, medal } from './world.js';

export const XP = { trace: 40, door: 150, race: 100, raceAgain: 20, gold: 60, silver: 30, bronze: 10, core: 250 };
export const levelOf = xp => Math.floor(Math.sqrt(Math.max(0, xp) / 100)) + 1;
export const xpFor = level => (level - 1) ** 2 * 100;
export const newProfile = () => ({ xp: 0, best: null, runs: 0, bestRun: null, log: [] });

export function applyAward(profile, a) {
  profile.xp += a.xp || 0;
  if (a.trace != null && !profile.log.includes(a.trace)) profile.log.push(a.trace);
  if (a.race && (!profile.best || a.race < profile.best)) profile.best = a.race;
  if (a.run) { profile.runs++; if (!profile.bestRun || a.run < profile.bestRun) profile.bestRun = a.run; }
  return profile;
}

const EMOTES = 8;
const REACH = 4;

export class Session {
  // emit(event, toId) — toId bo'lmasa hammaga
  constructor(emit, random = Math.random) { this.emit = emit; this.random = random; this.players = new Map(); this.reset(0); }

  reset(now) {
    const order = PYLONS.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(this.random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    this.seq = order;
    this.traces = []; this.progress = []; this.door = false; this.cell = false; this.done = false; this.t0 = now;
    for (const p of this.players.values()) { p.race = null; this.place(p); }
  }

  place(p) { const i = [...this.players.keys()].indexOf(p.id); p.x = SPAWN.x + ((i + 4) % 4 - 1.5) * 1.6; p.z = SPAWN.z; p.y = height(p.x, p.z); }

  add(id, info) {
    const p = { id, name: info.name, color: info.color, x: 0, y: 0, z: 0, yaw: 0, race: null, raced: false };
    this.players.set(id, p); this.place(p); return p;
  }
  remove(id) { this.players.delete(id); }

  // Ketma-ketlikning faqat topilgan qismi yuboriladi
  state(now) {
    return {
      traces: [...this.traces], progress: [...this.progress], door: this.door, cell: this.cell, done: this.done, elapsed: now - this.t0,
      notes: NOTE_TRACES.map((t, slot) => (this.traces.includes(t) ? this.seq[slot] : null)),
    };
  }

  near(p, o, r = REACH) { return Math.hypot(p.x - o.x, p.z - o.z) <= r && Math.abs(p.y - (o.y ?? height(o.x, o.z))) < 3; }
  awardAll(a) { for (const id of this.players.keys()) this.emit({ e: 'award', ...a }, id); }
  sync(now) { this.emit({ e: 'state', state: this.state(now) }); }

  act(id, a, now) {
    const p = this.players.get(id);
    if (!p || !a) return;
    const i = a.i;
    switch (a.type) {
      case 'scan':
        if (now - (p.scanAt ?? -9) < 1.5) return;
        p.scanAt = now; return this.emit({ e: 'scan', id, x: p.x, y: p.y, z: p.z });
      case 'emote':
        if (!Number.isInteger(i) || i < 0 || i >= EMOTES || now - (p.emoteAt ?? -9) < 0.8) return;
        p.emoteAt = now; return this.emit({ e: 'emote', id, i });
      case 'trace':
        if (!TRACES[i] || this.traces.includes(i) || !this.near(p, TRACES[i])) return;
        this.traces.push(i); this.sync(now); this.emit({ e: 'trace', id, i });
        return this.awardAll({ xp: XP.trace, trace: i });
      case 'pylon': {
        if (!PYLONS[i] || !this.near(p, PYLONS[i]) || now - (p.pylonAt ?? -9) < 0.25) return;
        p.pylonAt = now; this.emit({ e: 'pylon', id, i });
        if (this.door) return;
        this.progress.push(i);
        if (this.progress.length === PYLONS.length) {
          const ok = this.progress.every((v, k) => v === this.seq[k]);
          this.progress = [];
          if (ok) { this.door = true; this.emit({ e: 'door' }); this.awardAll({ xp: XP.door }); } else this.emit({ e: 'wrong' });
        }
        return this.sync(now);
      }
      case 'race':
        if (!this.near(p, RELAY) || p.race) return;
        p.race = { t0: now, next: 0 };
        return this.emit({ e: 'raceStart', id }, id);
      case 'raceStop':
        if (p.race) { p.race = null; this.emit({ e: 'raceEnd', id, time: null }, id); }
        return;
      case 'core':
        if (this.done || !this.door || !this.cell || !this.near(p, CORE)) return;
        this.done = true;
        { const run = now - this.t0; this.sync(now); this.emit({ e: 'done', id, run }); this.awardAll({ xp: XP.core, run }); }
        return;
      case 'restart':
        if (!this.done) return;
        this.reset(now); this.emit({ e: 'reset' }); return this.sync(now);
    }
  }

  // Joylashuvni qabul qilish; false — noto'g'ri harakat (server o'yinchini qaytaradi)
  move(id, m, now) {
    const p = this.players.get(id);
    if (!p || ![m.x, m.y, m.z, m.yaw].every(Number.isFinite)) return false;
    const dt = Math.max(0, now - (p.at ?? now));
    p.at = now; p.budget = Math.min(16, (p.budget ?? 16) + dt * 9);
    const d = Math.hypot(m.x - p.x, m.z - p.z);
    if (d > p.budget || m.y > 14 || m.y < -30 || Math.hypot(m.x, m.z) > 70 || (!this.door && insideLab(m.x, m.z) && m.y < LAB.h - 0.5)) return false;
    p.budget -= d; p.x = m.x; p.y = m.y; p.z = m.z; p.yaw = m.yaw;
    return true;
  }

  tick(now) {
    for (const p of this.players.values()) {
      const r = p.race;
      if (!r) continue;
      const time = now - r.t0, g = GATES[r.next];
      if (time > RACE_LIMIT) { p.race = null; this.emit({ e: 'raceEnd', id: p.id, time: null }, p.id); continue; }
      if (Math.hypot(p.x - g.x, p.z - g.z) > GATE_R) continue;
      r.next++;
      if (r.next < GATES.length) { this.emit({ e: 'gate', id: p.id, next: r.next }, p.id); continue; }
      p.race = null;
      const m = medal(time), first = !p.raced; p.raced = true;
      this.emit({ e: 'raceEnd', id: p.id, time, medal: m });
      this.emit({ e: 'award', xp: first ? XP.race + (XP[m] || 0) : XP.raceAgain, race: time }, p.id);
      if (!this.cell) { this.cell = true; this.emit({ e: 'cell', id: p.id }); this.sync(now); }
    }
  }
}
