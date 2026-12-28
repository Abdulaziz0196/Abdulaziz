// ECHOBOUND serveri: sahifani tarqatadi va 1–4 kishilik xonalarni boshqaradi.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Session, applyAward, newProfile } from '../shared/session.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILES = {
  '/': ['dist/index.html', 'text/html; charset=utf-8'],
  '/manifest.webmanifest': ['client/manifest.webmanifest', 'application/manifest+json'],
  '/icon.svg': ['client/icon.svg', 'image/svg+xml'],
};
const MAX_PLAYERS = 4, MAX_ROOMS = 200, GRACE = 45, COLORS = 12;
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';

class Profiles {
  constructor(file) {
    this.file = file; this.data = {};
    if (file && fs.existsSync(file)) this.data = JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  get(token) { const k = crypto.createHash('sha256').update(token).digest('hex'); return (this.data[k] ??= newProfile()); }
  save() { this.timer ??= setTimeout(() => this.flush(), 1000); }
  flush() {
    clearTimeout(this.timer); this.timer = null;
    if (!this.file) return;
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    fs.writeFileSync(this.file + '.tmp', JSON.stringify(this.data)); fs.renameSync(this.file + '.tmp', this.file);
  }
}

export function createServer({ dataFile = null, grace = GRACE } = {}) {
  const profiles = new Profiles(dataFile), rooms = new Map();
  const clock = () => performance.now() / 1000;

  const server = http.createServer((req, res) => {
    const url = req.url.split('?')[0];
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (url === '/health') { res.setHeader('Content-Type', 'application/json'); res.setHeader('Access-Control-Allow-Origin', '*'); return res.end(JSON.stringify({ game: 'echobound', rooms: rooms.size })); }
    const f = Object.hasOwn(FILES, url) && FILES[url];
    if (!f) { res.statusCode = 404; return res.end('404'); }
    fs.readFile(path.join(ROOT, f[0]), (err, buf) => {
      if (err) { res.statusCode = 500; return res.end('Avval "npm run build" ni ishga tushiring'); }
      res.setHeader('Content-Type', f[1]); res.setHeader('Cache-Control', 'no-cache'); res.end(buf);
    });
  });
  const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 2048 });

  const send = (ws, m) => { if (ws?.readyState === 1) ws.send(JSON.stringify(m)); };
  const broadcast = (room, m) => { const s = JSON.stringify(m); for (const c of room.members.values()) if (c.ws?.readyState === 1) c.ws.send(s); };
  const roster = room => [...room.members.values()].map(m => ({ id: m.id, name: m.name, color: m.color, online: !!m.ws }));

  function createRoom() {
    let code; do code = Array.from({ length: 4 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join(''); while (rooms.has(code));
    const room = { code, members: new Map(), nextId: 1 };
    room.session = new Session((e, to) => {
      if (e.e === 'award') {
        const m = room.members.get(to);
        if (m) { applyAward(m.profile, e); profiles.save(); }
      }
      if (to) send(room.members.get(to)?.ws, e); else broadcast(room, e);
    });
    room.session.reset(clock());
    rooms.set(code, room);
    return room;
  }

  function join(ws, m) {
    const fail = code => { send(ws, { e: 'error', code }); ws.close(); };
    if (typeof m.token !== 'string' || !/^[\w-]{16,64}$/.test(m.token)) return fail('token');
    const name = String(m.name ?? '').replace(/[^\p{L}\p{N} _'‘’.-]/gu, '').trim().slice(0, 14) || 'Tadqiqotchi';
    const color = Number.isInteger(m.color) && m.color >= 0 && m.color < COLORS ? m.color : 0;
    let room;
    if (m.room) { room = rooms.get(String(m.room).toUpperCase()); if (!room) return fail('room'); }
    else { if (rooms.size >= MAX_ROOMS) return fail('busy'); room = createRoom(); }

    let me = [...room.members.values()].find(x => x.token === m.token);
    if (me) { const old = me.ws; me.ws = ws; if (old) { send(old, { e: 'error', code: 'replaced' }); old.close(); } me.name = name; me.color = color; }
    else {
      if (room.members.size >= MAX_PLAYERS) return fail('full');
      me = { id: 'p' + room.nextId++, token: m.token, name, color, ws, profile: profiles.get(m.token) };
      room.members.set(me.id, me); room.session.add(me.id, { name, color });
    }
    me.left = null;
    const p = room.session.players.get(me.id), now = clock();
    p.at = now; p.budget = 16;
    send(ws, { e: 'welcome', id: me.id, room: room.code, pos: [p.x, p.y, p.z], state: room.session.state(now), profile: me.profile, race: p.race && { elapsed: now - p.race.t0, next: p.race.next } });
    broadcast(room, { e: 'players', list: roster(room) });
    return { room, me };
  }

  function drop(room, me) {
    room.members.delete(me.id); room.session.remove(me.id);
    if (room.members.size) broadcast(room, { e: 'players', list: roster(room) }); else rooms.delete(room.code);
  }

  wss.on('connection', ws => {
    let ctx = null, tokens = 80, last = clock();
    ws.alive = true; ws.on('pong', () => { ws.alive = true; });
    ws.on('error', () => {});
    const hello = setTimeout(() => { if (!ctx) ws.close(); }, 8000);
    ws.on('message', raw => {
      const now = clock();
      tokens = Math.min(80, tokens + (now - last) * 40); last = now;
      if (--tokens < 0) return ws.close(1008);
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (!m || typeof m !== 'object') return;
      if (!ctx) { if (m.type === 'join') ctx = join(ws, m) || null; return; }
      if (ctx.me.ws !== ws) return;
      const { session } = ctx.room;
      if (m.type === 'move') {
        if (!session.move(ctx.me.id, m, now)) { const p = session.players.get(ctx.me.id); send(ws, { e: 'fix', pos: [p.x, p.y, p.z] }); }
      } else if (m.type === 'ping') send(ws, { e: 'pong', t: m.t });
      else if (m.type === 'leave') { drop(ctx.room, ctx.me); ws.close(); }
      else session.act(ctx.me.id, m, now);
    });
    ws.on('close', () => {
      clearTimeout(hello);
      if (!ctx || ctx.me.ws !== ws || !ctx.room.members.has(ctx.me.id)) return;
      ctx.me.ws = null; ctx.me.left = clock(); // qayta ulanish uchun joyi saqlanadi
      broadcast(ctx.room, { e: 'players', list: roster(ctx.room) });
    });
  });

  const loop = setInterval(() => {
    const now = clock();
    for (const room of [...rooms.values()]) {
      for (const m of [...room.members.values()]) if (!m.ws && now - m.left > grace) drop(room, m);
      room.session.tick(now);
      broadcast(room, { e: 'snap', p: [...room.session.players.values()].map(p => [p.id, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.yaw.toFixed(2)]) });
    }
  }, 80);
  const beat = setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 15000);

  return {
    server, rooms, profiles,
    listen: port => new Promise(r => server.listen(port, () => r(server.address().port))),
    close: () => { clearInterval(loop); clearInterval(beat); profiles.flush(); for (const ws of wss.clients) ws.terminate(); return new Promise(r => server.close(r)); },
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const app = createServer({ dataFile: process.env.DATA_FILE || path.join(ROOT, 'data/profiles.json') });
  const port = await app.listen(Number(process.env.PORT) || 8080);
  console.log(`ECHOBOUND: http://localhost:${port}`);
  for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => app.close().then(() => process.exit(0)));
}
