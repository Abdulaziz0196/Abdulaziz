// Sensor joystik, klaviatura/sichqoncha va gamepad bitta holatga yig'iladi.
export class Input {
  constructor(canvas, settings) {
    this.s = settings; this.x = this.y = 0; this.keys = new Set(); this.lookX = this.lookY = 0; this.pressed = new Set(); this.sprintOn = false; this.enabled = false;
    this.touch = matchMedia('(pointer:coarse)').matches; this.canvas = canvas; this.moved = 0; this.looked = 0; this.pad = {};
    const joy = document.getElementById('joy'), knob = joy.firstElementChild; let jid = null, lid = null, jx = 0, jy = 0, lx = 0, ly = 0;
    const R = 52, set = (x, y) => { const d = Math.hypot(x, y), k = d > R ? R / d : 1; knob.style.transform = `translate(${x * k}px,${y * k}px)`; const m = Math.min(1, d / R), f = m < .15 ? 0 : m; this.jx = d ? x / d * f : 0; this.jy = d ? y / d * f : 0; };
    this.jx = this.jy = 0;
    const home = () => { joy.style.left = joy.style.top = ''; joy.classList.remove('on'); set(0, 0); };
    canvas.addEventListener('pointerdown', e => {
      if (!this.enabled) return;
      if (e.pointerType !== 'touch') { if (document.pointerLockElement !== canvas) { try { canvas.requestPointerLock()?.catch?.(() => {}); } catch { } } lid = e.pointerId; lx = e.clientX; ly = e.clientY; return; }
      this.setTouch(true); try { canvas.setPointerCapture(e.pointerId); } catch { }
      const left = e.clientX < innerWidth * .42, moveSide = this.s.mirror ? e.clientX > innerWidth * .58 : left;
      if (moveSide && jid === null) { jid = e.pointerId; jx = e.clientX; jy = e.clientY; joy.style.left = jx + 'px'; joy.style.top = jy + 'px'; joy.classList.add('on'); set(0, 0); }
      else if (lid === null) { lid = e.pointerId; lx = e.clientX; ly = e.clientY; }
    });
    addEventListener('pointermove', e => {
      if (!this.enabled) return;
      if (document.pointerLockElement === canvas) return this.look(e.movementX, e.movementY, .0023);
      if (e.pointerId === jid) set(e.clientX - jx, e.clientY - jy);
      else if (e.pointerId === lid) { this.look(e.clientX - lx, e.clientY - ly, e.pointerType === 'touch' ? .0062 : .005); lx = e.clientX; ly = e.clientY; }
    });
    const up = e => { if (e.pointerId === jid) { jid = null; home(); } if (e.pointerId === lid) lid = null; };
    addEventListener('pointerup', up); addEventListener('pointercancel', up);
    this.release = () => { jid = lid = null; home(); this.keys.clear(); this.pressed.clear(); this.lookX = this.lookY = 0; };
    addEventListener('blur', this.release);
    const MAP = { KeyE: 'use', KeyF: 'use', Space: 'jump', KeyQ: 'scan', KeyT: 'emote', Tab: 'journal', KeyJ: 'journal' };
    addEventListener('keydown', e => { if (!this.enabled || e.target.matches?.('input')) return; this.setTouch(false); this.keys.add(e.code); if (MAP[e.code]) { e.preventDefault(); if (!e.repeat) this.pressed.add(MAP[e.code]); } });
    addEventListener('keyup', e => this.keys.delete(e.code));
    for (const b of document.querySelectorAll('[data-act]')) b.addEventListener('pointerdown', e => { e.preventDefault(); e.stopPropagation(); if (!this.enabled) return; if (b.dataset.act === 'sprint') { this.sprintOn = !this.sprintOn; b.setAttribute('aria-pressed', this.sprintOn); } else this.pressed.add(b.dataset.act); });
    this.setTouch(this.touch);
  }
  setTouch(v) { this.touch = v; document.body.classList.toggle('touch', v); }
  look(dx, dy, k) { k *= this.s.sens; this.lookX += dx * k; this.lookY += dy * k * (this.s.invert ? -1 : 1); this.looked += Math.abs(dx * k); }
  poll(dt) {
    const k = c => this.keys.has(c) ? 1 : 0; let x = this.jx + k('KeyD') + k('ArrowRight') - k('KeyA') - k('ArrowLeft'), y = this.jy + k('KeyS') + k('ArrowDown') - k('KeyW') - k('ArrowUp'), sprint = this.sprintOn || k('ShiftLeft') || k('ShiftRight');
    const g = this.enabled && [...(navigator.getGamepads?.() ?? [])].find(Boolean);
    if (g) { const d = v => Math.abs(v) < .16 ? 0 : v; x += d(g.axes[0]); y += d(g.axes[1]); this.look(d(g.axes[2] || 0) * dt * 900, d(g.axes[3] || 0) * dt * 700, .003); [['jump', 0], ['use', 2], ['scan', 3], ['emote', 1], ['journal', 8]].forEach(([n, i]) => { const on = g.buttons[i]?.pressed; if (on && !this.pad[n]) this.pressed.add(n); this.pad[n] = on; }); sprint ||= g.buttons[10]?.pressed || g.buttons[7]?.pressed; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return { x, y, sprint: !!sprint };
  }
  take(n) { return this.pressed.delete(n); }
}
