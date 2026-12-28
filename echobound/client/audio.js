import { PYLONS } from '../shared/world.js';

// Hamma tovush kodda sintez qilinadi, fayl yuklanmaydi.
export class Sound {
  constructor() { this.volume = 0.8; }
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC(); this.out = c.createGain(); this.out.gain.value = this.volume;
    const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const len = c.sampleRate * 3, b = this.noise = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    // Aks-sado (reverb)
    const ir = c.createBuffer(2, c.sampleRate * 2.4, c.sampleRate); for (const ch of [0, 1]) { const q = ir.getChannelData(ch); for (let i = 0; i < q.length; i++) q[i] = (Math.random() * 2 - 1) * (1 - i / q.length) ** 3; }
    this.verb = c.createConvolver(); this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = .5; this.verb.connect(vg).connect(this.out);
    this.makeSteps();
    // Shamol
    for (const [f, q, g, r] of [[260, .8, .1, .07], [700, 3, .035, .13]]) { const s = c.createBufferSource(); s.buffer = b; s.loop = true; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const gn = c.createGain(); gn.gain.value = g; const l = c.createOscillator(); l.frequency.value = r; const lg = c.createGain(); lg.gain.value = f * .45; l.connect(lg).connect(bp.frequency); s.connect(bp).connect(gn).connect(this.out); s.start(); l.start(); if (f === 260) this.wind = gn; }
    // Stansiya guvillashi
    for (const f of [55, 82.6]) { const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = f; const g = c.createGain(); g.gain.value = .025; o.connect(g).connect(this.out); o.start(); }
  }
  setVolume(v) { this.volume = v; if (this.out) this.out.gain.value = v; }
  inside(k) { if (this.wind) this.wind.gain.setTargetAtTime(k ? .02 : .1, this.ctx.currentTime, .4); }
  listen(p, yaw) {
    if (!this.ctx) return; const l = this.ctx.listener, x = -Math.sin(yaw), z = -Math.cos(yaw);
    if (l.positionX) { l.positionX.value = p.x; l.positionY.value = p.y + 1.6; l.positionZ.value = p.z; l.forwardX.value = x; l.forwardZ.value = z; l.forwardY.value = 0; } else { l.setPosition(p.x, p.y + 1.6, p.z); l.setOrientation(x, 0, z, 0, 1, 0); }
  }
  dest(pos, ref = 6) {
    if (!pos) return this.out;
    const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.refDistance = ref; p.rolloffFactor = 1; p.positionX ? (p.positionX.value = pos.x, p.positionY.value = pos.y ?? 1, p.positionZ.value = pos.z) : p.setPosition(pos.x, pos.y ?? 1, pos.z);
    p.connect(this.out); p.connect(this.verb); return p;
  }
  tone(hz, { t = 0, dur = .5, gain = .2, type = 'sine', to, pos, ref } = {}) {
    if (!this.ctx) return; const c = this.ctx, a = c.currentTime + t, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(hz, a); if (to) o.frequency.exponentialRampToValueAtTime(to, a + dur);
    g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(gain, a + .012); g.gain.exponentialRampToValueAtTime(.0001, a + dur); o.connect(g).connect(this.dest(pos, ref)); if (!pos) g.connect(this.verb); o.start(a); o.stop(a + dur + .05);
  }
  hiss(f, dur, gain, { t = 0, q = 1, pos, type = 'bandpass' } = {}) {
    if (!this.ctx) return; const c = this.ctx, a = c.currentTime + t, s = c.createBufferSource(); s.buffer = this.noise; const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; const g = c.createGain(); g.gain.setValueAtTime(gain, a); g.gain.exponentialRampToValueAtTime(.0001, a + dur); s.connect(b).connect(g).connect(this.dest(pos)); s.start(a, Math.random() * 2, dur + .05);
  }
  note(i, o = {}) { const hz = PYLONS[i].hz; this.tone(hz, { dur: 1.6, gain: .24, ...o }); this.tone(hz * 2.01, { dur: .9, gain: .07, ...o }); this.tone(hz * 3, { dur: .4, gain: .03, ...o }); }
// Qadamlar granulyar sintez bilan tayyorlanadi: tovon bosishi, keyin oyoq uchi. Har sirt uchun 6 xil variant.
  makeSteps() {
    const c = this.ctx, sr = c.sampleRate, make = (dur, fn) => Array.from({ length: 6 }, () => { const b = c.createBuffer(1, sr * dur, sr), d = b.getChannelData(0); fn(d); let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < d.length; i++) d[i] *= .9 / m; return b; });
    const R = Math.random, grain = (d, t, len, amp, f, q) => { // rezonansli shovqin donasi: qor kristalining sinishi
      let y1 = 0, y2 = 0; const w = 2 * Math.PI * f / sr, r = Math.exp(-w / (2 * q)), a1 = 2 * r * Math.cos(w), a2 = -r * r, s = t * sr | 0, n = len * sr | 0; for (let i = 0; i < n * 3 && s + i < d.length; i++) { const x = i < n ? (R() * 2 - 1) * (1 - i / n) : 0, y = x + a1 * y1 + a2 * y2; y2 = y1; y1 = y; d[s + i] += y * amp * (1 - r); } };
    const thud = (d, t, f, amp, k) => { const s = t * sr | 0; for (let i = 0; s + i < d.length; i++) { const x = i / sr; d[s + i] += Math.sin(2 * Math.PI * f * x * (1 - x * .8)) * Math.exp(-x * k) * amp; } };
    this.steps = {
      snow: make(.42, d => { thud(d, 0, 74 + R() * 14, .16, 34); for (let i = 0; i < 95; i++) { const heel = R() < .52, t = heel ? R() ** 1.5 * .1 : .13 + R() ** 1.3 * .17, e = heel ? 1 - t * 5 : 1 - (t - .13) * 4; grain(d, t, .002 + R() * .007, (.35 + R()) * Math.max(.1, e), 900 + R() ** 2 * 4600, 1.2 + R() * 3); } for (let i = 0; i < 12; i++) grain(d, .02 + R() * .2, .018, .5, 380 + R() * 320, 5); }),
      metal: make(.5, d => { thud(d, 0, 96 + R() * 16, .5, 20); thud(d, .004, 233 + R() * 30, .22, 16); thud(d, .004, 617 + R() * 60, .1, 22); thud(d, .11, 120, .2, 30); for (let i = 0; i < 20; i++) grain(d, R() * .13, .003, .5, 1500 + R() * 3000, 3); }),
      ice: make(.3, d => { thud(d, 0, 130 + R() * 30, .3, 40); thud(d, .002, 1900 + R() * 700, .1, 60); for (let i = 0; i < 34; i++) grain(d, R() ** 2 * .17, .0015 + R() * .003, .7 * R(), 2600 + R() * 4200, 5); }),
    };
  }
  play(buf, gain, { rate = 1, pos, wet = 0, t = 0 } = {}) { const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = buf; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g).connect(this.dest(pos, 3)); if (wet) { const w = c.createGain(); w.gain.value = wet; g.connect(w).connect(this.verb); } s.start(c.currentTime + t); }
  step(speed, surf, pos) {
    if (!this.ctx) return; const v = this.steps[surf], k = Math.min(1, speed / 7.6); this.si = ((this.si ?? 0) + 1 + (Math.random() * 4 | 0)) % 6;
    this.play(v[this.si], (.34 + .5 * k) * (surf === 'metal' ? .8 : 1), { rate: .9 + k * .16 + Math.random() * .1, pos, wet: surf === 'metal' ? .5 : .04 });
    if (pos) return;
    this.hiss(3200, .13, .012 + .035 * k, { t: .05, q: .8 }); // kiyim shitirlashi
    this.sc = (this.sc ?? 0) + 1; if (speed > 5.5 && this.sc % 4 === 0) { const inh = this.sc % 8 === 0; this.breath(inh); } // yugurganda nafas
  }
  breath(inhale) { const c = this.ctx, a = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.Q.value = 1.3; f.frequency.setValueAtTime(inhale ? 900 : 1500, a); f.frequency.linearRampToValueAtTime(inhale ? 1700 : 650, a + .42); g.gain.setValueAtTime(0, a); g.gain.linearRampToValueAtTime(inhale ? .035 : .06, a + .12); g.gain.linearRampToValueAtTime(0, a + .46); s.connect(f).connect(g).connect(this.out); s.start(a, Math.random() * 2, .5); }
  jump(surf) { if (!this.ctx) return; this.play(this.steps[surf][0], .5, { rate: 1.15 }); this.hiss(2600, .22, .05); this.breath(false); }
  land(v, surf) { if (!this.ctx) return; const k = Math.min(1, v / 8); this.play(this.steps[surf][1], .5 + .5 * k, { rate: .78 }); this.play(this.steps[surf][3], .5 * k, { rate: .86, t: .035 }); this.tone(70, { dur: .16, gain: .22 * k, to: 38 }); }
  scan(pos) { this.tone(180, { dur: 1.3, gain: .22, to: 1500, pos }); this.tone(1500, { t: .1, dur: 1, gain: .04, to: 300, pos }); }
  ping(pos, t) { this.tone(1180, { t, dur: .5, gain: .3, pos, ref: 14 }); this.tone(1770, { t: t + .07, dur: .4, gain: .12, pos, ref: 14 }); }
  gate() { this.tone(660, { dur: .18, gain: .18 }); this.tone(990, { t: .07, dur: .25, gain: .15 }); }
  wrong() { this.tone(150, { dur: .5, gain: .25, type: 'sawtooth', to: 80 }); }
  door() { this.hiss(240, 1.4, .5); [0, 1, 2, 3].forEach(i => this.note(i, { t: i * .09 })); }
  win() { [261.6, 329.6, 392, 523.3, 659.3, 784].forEach((h, i) => { this.tone(h, { t: i * .13, dur: 2.6, gain: .16 }); }); }
  core() { this.tone(40, { dur: 4, gain: .5, to: 160 }); this.hiss(500, 2.5, .25); this.win(); }
}
