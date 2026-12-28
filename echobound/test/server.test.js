import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createServer } from '../server/index.js';
import { PYLONS } from '../shared/world.js';

function client(port, join) {
  const ws = new WebSocket(`ws://localhost:${port}/ws`), log = [], waits = [];
  ws.on('open', () => ws.send(JSON.stringify({ type: 'join', ...join })));
  ws.on('message', d => { const m = JSON.parse(d); log.push(m); for (const w of [...waits]) if (w.f(m)) { waits.splice(waits.indexOf(w), 1); w.r(m); } });
  return {
    ws, log, send: m => ws.send(JSON.stringify(m)),
    wait: f => { const hit = log.find(f); return hit ? Promise.resolve(hit) : new Promise((r, x) => { waits.push({ f, r }); setTimeout(() => x(new Error('kutish vaqti tugadi: ' + f)), 3000).unref(); }); },
  };
}
const tok = c => c.repeat(20);

test('ikki o‘yinchi, sinxron harakat, limit, qayta ulanish, saqlash', async t => {
  const dataFile = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'eb-')), 'p.json');
  const app = createServer({ dataFile }); const port = await app.listen(0);
  t.after(() => app.close());
  const a = client(port, { token: tok('a'), name: '<b>Ali</b>', color: 1 });
  const wa = await a.wait(m => m.e === 'welcome');
  const b = client(port, { token: tok('b'), name: 'Vali', color: 2, room: wa.room.toLowerCase() });
  const wb = await b.wait(m => m.e === 'welcome');
  assert.notEqual(wa.id, wb.id);
  const list = await a.wait(m => m.e === 'players' && m.list.length === 2);
  assert.equal(list.list[0].name, 'bAlib'); assert.ok(!JSON.stringify(b.log).includes(tok('a')));

  a.send({ type: 'move', x: -3, y: 0, z: 40, yaw: 1 });
  await b.wait(m => m.e === 'snap' && m.p.some(p => p[0] === wa.id && p[1] === -3 && p[3] === 40));
  a.send({ type: 'move', x: 60, y: 0, z: -20, yaw: 1 }); await a.wait(m => m.e === 'fix');

  a.send({ type: 'trace', i: 0 });
  await b.wait(m => m.e === 'trace' && m.i === 0); await b.wait(m => m.e === 'award' && m.xp === 40);

  // Hamkorlikda jumboq
  const s = app.rooms.get(wa.room).session;
  for (const [n, i] of s.seq.entries()) {
    const [c, id] = n % 2 ? [b, wb.id] : [a, wa.id];
    Object.assign(s.players.get(id), { x: PYLONS[i].x, z: PYLONS[i].z + 2, y: 0, pylonAt: -9 });
    c.send({ type: 'pylon', i }); await new Promise(r => setTimeout(r, 60));
  }
  await a.wait(m => m.e === 'door'); await b.wait(m => m.e === 'state' && m.state.door);

  a.ws.terminate(); await b.wait(m => m.e === 'players' && m.list.some(p => !p.online));
  const a2 = client(port, { token: tok('a'), name: 'Ali', color: 1, room: wa.room });
  const w2 = await a2.wait(m => m.e === 'welcome');
  assert.equal(w2.id, wa.id); assert.ok(w2.state.door); assert.equal(w2.profile.xp, 190);

  for (const c of ['c', 'd']) await client(port, { token: tok(c), room: wa.room }).wait(m => m.e === 'welcome');
  assert.equal((await client(port, { token: tok('e'), room: wa.room }).wait(m => m.e === 'error')).code, 'full');
  assert.equal((await client(port, { token: tok('e'), room: 'QQQQQ' }).wait(m => m.e === 'error')).code, 'room');
  const junk = client(port, { token: tok('f') }); await junk.wait(m => m.e === 'welcome');
  junk.ws.send('{bad'); junk.ws.send('null'); junk.send({ type: 'pylon', i: '__proto__' }); junk.send({ type: 'trace', i: -1 }); junk.send({ type: 'move' }); await junk.wait(m => m.e === 'fix');

  app.profiles.flush();
  const again = createServer({ dataFile }); assert.equal(again.profiles.get(tok('a')).xp, 190); again.server.listen(0, () => {}); await again.close();
});
