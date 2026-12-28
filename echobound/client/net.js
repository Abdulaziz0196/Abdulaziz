import { Session } from '../shared/session.js';

// Bir xil interfeys: solo (qurilmada) va onlayn (serverda)
export class Solo {
  constructor(onEvent, info) {
    this.id = 'me'; this.clock = 0; this.q = []; this.onEvent = onEvent;
    this.session = new Session(e => this.q.push(e)); this.session.add('me', info); this.q = [{ e: 'state', state: this.session.state(0) }];
  }
  act(a) { this.session.act('me', a, this.clock); }
  move(p, yaw) { Object.assign(this.session.players.get('me'), { x: p.x, y: p.y, z: p.z, yaw }); }
  update(dt) { this.clock += dt; this.session.tick(this.clock); const q = this.q; this.q = []; for (const e of q) this.onEvent(e); }
  close() { this.q = []; }
}

export class Online {
  constructor(url, join, onEvent, onStatus) { Object.assign(this, { url, join, onEvent, onStatus, room: join.room, tries: 0, acc: 0, ping: 0 }); this.open(); }
  open() {
    let ws; try { ws = this.ws = new WebSocket(this.url); } catch { this.dead = true; return setTimeout(() => this.onStatus('fail', 'net')); }
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', ...this.join, room: this.room }));
    ws.onmessage = m => {
      let e; try { e = JSON.parse(m.data); } catch { return; }
      if (e.e === 'error') { this.dead = true; return this.onStatus('fail', e.code); }
      if (e.e === 'pong') { this.ping = Math.round(performance.now() - e.t); return; }
      if (e.e === 'welcome') { this.id = e.id; this.room = e.room; this.tries = 0; this.live = true; this.onStatus('ok'); }
      this.onEvent(e);
    };
    ws.onclose = () => {
      const was = this.live; this.live = false; if (this.dead) return;
      if (!this.id || ++this.tries > 8) { this.dead = true; return this.onStatus('fail', 'net'); }
      this.onStatus('wait', was); this.timer = setTimeout(() => this.open(), Math.min(5000, 500 * this.tries ** 1.5));
    };
  }
  send(m) { if (this.live && this.ws.readyState === 1) this.ws.send(JSON.stringify(m)); }
  act(a) { this.send(a); }
  move(p, yaw) { this.last = { type: 'move', x: +p.x.toFixed(3), y: +p.y.toFixed(3), z: +p.z.toFixed(3), yaw: +yaw.toFixed(2) }; }
  update(dt) { this.acc += dt; this.pt = (this.pt ?? 3) + dt; if (this.acc >= .08 && this.last) { this.acc = 0; this.send(this.last); } if (this.pt > 3) { this.pt = 0; this.send({ type: 'ping', t: performance.now() }); } }
  close() { this.send({ type: 'leave' }); this.dead = true; clearTimeout(this.timer); this.ws?.close(); }
}
