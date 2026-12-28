// Dvigatel ovozi: haqiqiy mashina yozuvlari (snd/, manbalar snd/MANBA.md). Har aylanish uchun alohida halqa, gaz bor va gaz yo'q holatlari, haqiqiy glushitel portlashlari.
const cl = (x, a, b) => Math.min(b, Math.max(a, x));
export const VOICES = {
  bmw: { name: 'BMW', vol: 1, pop: 1.2, load: () => import('./snd/bmw.js') },
  merc: { name: 'Mercedes S63 AMG', vol: 1, pop: 1.2, load: () => import('./snd/merc.js') },
  ferrari: { name: 'Ferrari 360', vol: 1, pop: .8, load: () => import('./snd/ferrari.js') },
  bmw320: { name: 'BMW 320 (1988)', vol: 1, pop: .9, load: () => import('./snd/bmw320.js') },
  gego: { name: 'GEGO superkar', vol: 1, pop: 1, load: () => import('./snd/gego.js') },
};
const KEY = 'gegoSound2';
export const getVoice = () => { try { return VOICES[localStorage[KEY]] ? localStorage[KEY] : 'bmw'; } catch { return 'bmw'; } };
export const saveVoice = v => { try { localStorage[KEY] = v; } catch { } };
const raw = {}, get = (k, f) => raw[k] ??= f().then(m => { const s = atob(m.default.mp3), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i); return { ...m.default, b }; }).catch(e => { delete raw[k]; throw e; });
const dec = (x, b) => new Promise((ok, no) => { const p = x.decodeAudioData(b.slice().buffer, ok, no); p?.catch?.(no); });

export function makeEngine(x, dst, id = getVoice()) {
  const sr = x.sampleRate, G = () => x.createGain(), out = G(), post = G(), lp = x.createBiquadFilter(), low = x.createBiquadFilter(), pb = G(), dl = x.createDelay(.5), dg = G(), set = (p, v, k = .03) => p.setTargetAtTime(v, x.currentTime, k);
  lp.type = 'lowpass'; lp.Q.value = .4; lp.frequency.value = 6000; low.type = 'lowshelf'; low.frequency.value = 140; low.gain.value = 3; post.gain.value = 0; post.connect(low).connect(lp).connect(out).connect(dst);
  pb.connect(out); pb.connect(dl); dl.delayTime.value = .085; dg.gain.value = .15; dl.connect(dg).connect(out);
  let L = [], D = null, V = VOICES[id], want = 0, pops = null;
  const build = v => { id = v; V = VOICES[v]; const n = ++want; return get(v, V.load).then(async d => { const b = await dec(x, d.b); if (n !== want) return; for (const l of L) { set(l.g.gain, 0, .02); l.s.stop(x.currentTime + .15); } D = d;
    L = d.loops.map(([r, at, len, on]) => { const s = x.createBufferSource(), g = G(); s.buffer = b; s.loop = true; s.loopStart = at; s.loopEnd = at + len; g.gain.value = 0; s.connect(g).connect(post); s.start(0, at + Math.random() * len); return { s, g, r, on }; }); L.on = L.filter(l => l.on); L.off = L.filter(l => !l.on); }).catch(e => console.warn('ovoz', e)); };
  const ready = Promise.all([build(id), get('pops', () => import('./snd/pops.js')).then(async d => { pops = { b: await dec(x, d.b), m: d.pops }; }).catch(e => console.warn('ovoz', e))]);
  const hit = (a, r, at) => { if (!pops) return; const [t, n] = pops.m[Math.random() * pops.m.length | 0], s = x.createBufferSource(), g = G(); s.buffer = pops.b; s.playbackRate.value = r; g.gain.value = a; s.connect(g).connect(pb); s.start(x.currentTime + at, t, n); };
  let heat = 0, run = 0, nxt = 0, last = 0, load = 0, stab = 0, inside = false; const api = { id, ready, onPop: null, pops: 0,
    pop(a, at = 0) { api.pops++; const r = .85 + Math.random() * .3; a *= inside ? .5 : 1; hit(a, r, at); hit(a * .8, r * .55, at); setTimeout(() => api.onPop?.(a), at * 1000); },
    voice(v) { if (v !== id) build(v); api.id = v; }, mute(v) { set(out.gain, v ? 0 : 1, .05); },
    // o: {shift: uzatma almashdi, cut: gaz uzildi, hold: tormoz bilan gaz, ins: salon ichida}
    tick(dt, rpm, thr, o = {}) {
      inside = !!o.ins; const u = cl(rpm / 8500, 0, 1), k = cl((rpm - 900) / 7600, -.15, 1.05); load += ((o.cut ? 0 : thr) - load) * Math.min(1, dt * 14);
      if (D) { const r = D.idle + (D.red - D.idle) * k, mix = (A, w) => { if (!A.length) return; let i = 0; while (i < A.length - 2 && r > A[i + 1].r) i++; const n = A[i + 1], q = n ? cl(Math.log(r / A[i].r) / Math.log(n.r / A[i].r), 0, 1) : 0; A.forEach((l, j) => { set(l.s.playbackRate, cl(r / l.r, .3, 3)); set(l.g.gain, w * (j === i ? Math.cos(q * 1.5708) : j === i + 1 ? Math.sin(q * 1.5708) : 0)); }); }, has = L.off.length;
        mix(L.on, has ? Math.sin(load * 1.5708) : 1); mix(L.off, Math.cos(load * 1.5708)); }
      set(post.gain, V.vol * (.42 + .75 * load + .35 * u) * (inside ? .75 : 1)); set(lp.frequency, cl(inside ? 700 + 1500 * load + 700 * u : 2600 + 9000 * load + 3500 * u, 200, sr * .45), .05);
      heat = cl(heat + (thr > .55 ? dt * u * 2.2 : -dt * .3), 0, 1); stab -= dt;
      if (last - thr > .02 && thr < .35 && heat > .15 && u > .34 && !run) { run = (.45 + heat * 1.1) * V.pop; nxt = .04; heat *= .35; }
      if (thr > .4 && !run && last < .4 && stab < 0 && u > .16) { stab = .7; const n = 1 + Math.round(Math.random() * 2 * V.pop); for (let j = 0; j < n; j++) api.pop(.22 + Math.random() * .25, .02 + j * (.055 + Math.random() * .05)); }
      if (run) { run = Math.max(0, run - dt); if (thr > .5 || u < .2) run = 0; nxt -= dt; if (nxt <= 0 && run) { api.pop((Math.random() < .22 ? .75 : .25 + Math.random() * .3) * Math.min(1, .5 + run)); nxt = Math.random() < .55 ? .04 + Math.random() * .04 : (.09 + Math.random() * .16) / V.pop; } }
      if (o.shift && u > .5) { api.pop(.7); if (V.pop > 1) api.pop(.4, .06); } if ((o.hold && thr > .7) || u > .992) { nxt -= dt; if (nxt <= 0) { api.pop(.35 + Math.random() * .3); nxt = .08 + Math.random() * .08; } }
      last = thr > last ? thr : Math.max(thr, last - dt * 4);
    } }; return api;
}
// Turgan joyida gaz berish ssenariysi (zal uchun)
export function blipper() { let t = 0, rpm = 900; return { reset() { t = 0; }, step(dt, hot) { t += dt; const P = hot ? [[.5, .9], [1.3, 1.55], [1.9, 2.15], [2.5, 3.9]] : [[.5, .85], [1.7, 2.25]], T = hot ? 6.2 : 6, q = t % T, thr = P.some(([a, b]) => q > a && q < b) ? 1 : 0; const to = thr ? 8450 : 900; rpm += (to - rpm) * (1 - Math.exp(-dt * (thr ? 4.2 : 1.9))); return { rpm: Math.max(900, rpm), thr }; } }; }
