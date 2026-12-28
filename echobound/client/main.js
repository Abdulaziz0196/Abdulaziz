import * as THREE from 'three';
import { TREES, CORE, FALL_Y, GATES, NOTE_TRACES, PYLONS, RACE_LIMIT, RELAY, SOLIDS, SPAWN, TRACES, clamp, height, insideLab } from '../shared/world.js';
import { groundAt, isSolid, step } from '../shared/physics.js';
import { applyAward, levelOf, newProfile, xpFor } from '../shared/session.js';
import { Dust, Footprints, buildWorld, label, updateWorld, wave } from './scene.js';
import { COLORS, Character } from './character.js';
import { Input } from './input.js';
import { Sound } from './audio.js';
import { Online, Solo } from './net.js';
import { EMOTES, ERR, LOGS, MEDAL } from './text.js';

const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const secs = t => t == null ? '—' : t < 100 ? t.toFixed(1) + ' s' : `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const lerpA = (a, b, k) => a + (((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI) * k;

// ---------- Saqlash ----------
const store = { get(k, d) { try { return { ...d, ...JSON.parse(localStorage.getItem('echobound.' + k)) }; } catch { return { ...d }; } }, set(k, v) { try { localStorage.setItem('echobound.' + k, JSON.stringify(v)); } catch { } } };
const mobile = matchMedia('(pointer:coarse)').matches;
const settings = store.get('settings', { q: mobile ? 'med' : 'high', fps: 60, sens: 1, vol: .8, size: 1, mirror: false, invert: false, subs: true });
const profile = store.get('profile', newProfile());
const me = store.get('me', { name: 'Tadqiqotchi', color: 0, token: '', tutorial: false });
if (!/^[\w-]{16,64}$/.test(me.token)) me.token = [...crypto.getRandomValues(new Uint8Array(20))].map(b => b.toString(16).padStart(2, '0')).join('');
const save = () => { store.set('settings', settings); store.set('profile', profile); store.set('me', me); };

// ---------- Sahna ----------
const canvas = $('c');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); }
catch { $('load').lastElementChild.textContent = 'Bu qurilmada 3D (WebGL) ishlamayapti. Boshqa brauzerda ochib ko‘ring.'; throw new Error('WebGL'); }
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 1, .1, 600);
const W = buildWorld(scene, renderer), sound = new Sound(), input = new Input(canvas, settings);

let ratio = 1, calm = 0;
function resize() {
  const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, { low: 1.25, med: 2, high: 3 }[settings.q]) * ratio); renderer.setSize(w, h, false);
  camera.aspect = w / h; camera.fov = w < h ? 76 : 62; camera.updateProjectionMatrix();
  const px = renderer.domElement.height / (2 * Math.tan(camera.fov * Math.PI / 360));
  W.glowMat.uniforms.uPx.value = px; W.snowMat.uniforms.uPx.value = renderer.getPixelRatio(); for (const g of W.ghosts) g.m.uniforms.uPx.value = px;
}
function applySettings() {
  const q = settings.q, sh = q !== 'low'; ratio = 1; calm = 0;
  if (renderer.shadowMap.enabled !== sh) { renderer.shadowMap.enabled = sh; scene.traverse(o => { if (o.material) o.material.needsUpdate = true; }); }
  const size = q === 'high' ? 3072 : 2048; if (W.sun.shadow.mapSize.x !== size) { W.sun.shadow.mapSize.set(size, size); W.sun.shadow.map?.dispose(); W.sun.shadow.map = null; }
  W.snow.geometry.setDrawRange(0, { low: 350, med: 800, high: 1500 }[q]);
  document.body.classList.toggle('mirror', settings.mirror); document.documentElement.style.setProperty('--bs', settings.size); sound.setVolume(settings.vol); resize();
}
addEventListener('resize', resize);

// ---------- Holat ----------
let game = null, st = null, mode = 'menu', time = 0, dlg = null;
const p = { x: SPAWN.x, y: 0, z: SPAWN.z, vx: 0, vy: 0, vz: 0, ground: true }, safe = { x: SPAWN.x, y: 0, z: SPAWN.z };
const prints = new Footprints(scene), dust = new Dust(scene, W.glow);
const surface = (x, y, z) => insideLab(x, z) || (y > height(x, z) + .06 && !(Math.abs(x - 47) < 4 && Math.abs(z + 2) < 5)) ? 'metal' : Math.abs(x - 47) < 4 && Math.abs(z + 2) < 5 ? 'ice' : Math.hypot(x, z - 50.5) < 5.6 ? 'metal' : 'snow';
const onFoot = (x, y, z, a, ph, sp, vx, vz, far) => { const s = surface(x, y, z); if (s === 'snow') { prints.add(x, y, z, a, Math.floor(ph * 2) % 2 ? -1 : 1); if (sp > 3) dust.puff(x, y, z, vx, vz, sp > 5.5 ? 5 : 2); } sound.step(sp, s, far && { x, y, z }); };
 const hero = new Character(me.color); scene.add(hero.group);
let yaw = 0, pitch = .16, camD = 4.6, hint = null, race = null, target = null, walkT = 0;
const others = new Map(), revealed = new Set(), waves = [];
let tut = null;
const TUT = [
  ['Yuring', () => input.touch ? 'Ekranning chap tomonini bosib suring.' : 'W A S D tugmalari.', () => walkT > 3],
  ['Atrofga qarang', () => input.touch ? 'O‘ng tomonni suring.' : 'Sichqonchani suring.', () => input.looked > 1.2],
  ['Yuguring', () => input.touch ? 'Ikki strelkali tugmani bosing va yuring.' : 'Shift ni bosib yuring.', () => Math.hypot(p.vx, p.vz) > 6],
  ['Sakrang', () => input.touch ? 'Eng katta tugma.' : 'Space.', () => p.jumped],
  ['ECHO skanerini yoqing', () => input.touch ? 'Yashil tugma. To‘lqin yashirin ovoz izlarini ko‘rsatadi.' : 'Q. To‘lqin yashirin ovoz izlarini ko‘rsatadi.', () => revealed.has(0) || st.traces.includes(0)],
  ['Sharpaga yaqinlashib, izni yozib oling', () => 'Xavfsiz: u faqat o‘tmishdagi ovoz.', () => st.traces.includes(0)],
];

const freshState = () => ({ traces: [], progress: [], notes: [null, null, null, null], door: false, cell: false, done: false, elapsed: 0 });
st = freshState();

function resetRun(pos) {
  Object.assign(p, { x: pos?.[0] ?? SPAWN.x, y: pos?.[1] ?? 0, z: pos?.[2] ?? SPAWN.z, vx: 0, vy: 0, vz: 0, ground: true, jumped: false }); Object.assign(safe, { x: p.x, y: p.y, z: p.z });
  revealed.clear(); hint = null; seek = null; wrongs = 0; race = null; waves.length = 0; wave.uWave.value.w = -1; yaw = 0; pitch = .16; for (const g of W.ghosts) g.k = 0;
}
function start(g) {
  sound.start(); game = g; mode = 'play'; $('menu').hidden = true; $('hud').hidden = false; closeDlg(); input.enabled = true; hero.setColor(me.color);
  tut = me.tutorial ? null : 0; walkT = 0; input.looked = 0; canvas.focus?.();
}
function quit(msg) {
  document.exitPointerLock?.(); game?.close(); game = null; mode = 'menu'; input.enabled = false; input.release(); st = freshState(); resetRun(); for (const id of [...others.keys()]) dropOther(id);
  $('hud').hidden = true; $('menu').hidden = false; $('wheel').hidden = true; closeDlg(); drawProfile(); if (msg) coopDlg(msg);
}
function dropOther(id) { const o = others.get(id); if (o) { scene.remove(o.ch.group, o.tag); others.delete(id); } }

// ---------- Hodisalar ----------
let toastT, subT;
const toast = (t, ms = 2200) => { $('toast').textContent = t; $('toast').classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), ms); };
function subtitle(i) { if (!settings.subs) return; $('sub').replaceChildren(el('b', { textContent: LOGS[i].title }), LOGS[i].text); $('sub').classList.add('on'); clearTimeout(subT); subT = setTimeout(() => $('sub').classList.remove('on'), 7500); }
const who = id => id === game.id ? null : others.get(id)?.name ?? 'Do‘stingiz';

function onEvent(e) {
  if (!game) return;
  switch (e.e) {
    case 'welcome':
      st = e.state; if (!game.joined) { resetRun(e.pos); game.joined = true; } race = e.race ? { t0: time - e.race.elapsed, next: e.race.next } : null;
      profile.xp = Math.max(profile.xp, e.profile.xp); profile.runs = Math.max(profile.runs, e.profile.runs); for (const k of ['best', 'bestRun']) profile[k] = Math.min(profile[k] ?? Infinity, e.profile[k] ?? Infinity); if (!Number.isFinite(profile.best)) profile.best = null; if (!Number.isFinite(profile.bestRun)) profile.bestRun = null; profile.log = [...new Set([...profile.log, ...e.profile.log])]; save(); break;
    case 'players': {
      const ids = new Set(e.list.map(q => q.id)); for (const id of [...others.keys()]) if (!ids.has(id)) dropOther(id);
      for (const q of e.list) {
        if (q.id === game.id) continue; let o = others.get(q.id);
        if (!o) { o = { ch: new Character(q.color), buf: [], x: SPAWN.x, y: 0, z: SPAWN.z, yaw: 0, sp: 0 }; others.set(q.id, o); scene.add(o.ch.group); toast(`${q.name} qo‘shildi`); }
        if (o.name !== q.name) { if (o.tag) scene.remove(o.tag); o.name = q.name; o.tag = label(q.name, 0xffffff); o.tag.scale.setScalar(.55); scene.add(o.tag); }
        o.ch.setColor(q.color); o.ch.group.visible = o.tag.visible = q.online;
      } break;
    }
    case 'snap': for (const [id, x, y, z, a] of e.p) { const o = others.get(id); if (o) { o.buf.push({ t: time, x, y, z, a }); if (o.buf.length > 12) o.buf.shift(); } } break;
    case 'fix': Object.assign(p, { x: e.pos[0], y: e.pos[1], z: e.pos[2], vx: 0, vy: 0, vz: 0 }); break;
    case 'state': st = e.state; for (const i of st.traces) W.ghosts[i].k = 0; break;
    case 'scan': waves.push({ x: e.x, y: e.y + 1, z: e.z, r: 0, own: e.id === game.id }); sound.scan(e.id === game.id ? null : e); break;
    case 'trace': {
      const i = e.i, slot = NOTE_TRACES.indexOf(i); if (hint === i) hint = null; W.ghosts[i].k = 0; subtitle(i); sound.tone(520, { dur: .5, gain: .12, to: 1040 });
      if (slot >= 0) setTimeout(() => sound.note(st.notes[slot] ?? 0), 350); toast(who(e.id) ? `${who(e.id)} iz topdi` : slot >= 0 ? `${slot + 1}-nota yozib olindi` : 'Iz yozib olindi'); break;
    }
    case 'pylon': W.pylons[e.i].pulse = 1; sound.note(e.i, { pos: { ...PYLONS[e.i], y: 2 } }); break;
    case 'wrong': wrongs++; sound.wrong(); toast('Ohang mos kelmadi. Qaytadan.'); break;
    case 'door': sound.door(); toast('Laboratoriya ochildi', 3000); break;
    case 'raceStart': race = { t0: time, next: 0 }; sound.gate(); toast('Yuguring!', 1200); break;
    case 'gate': if (race) race.next = e.next; sound.gate(); break;
    case 'raceEnd':
      if (e.id === game.id) race = null;
      if (!e.time) { toast('Signal so‘ndi. Ustundan qayta boshlang.', 2800); sound.wrong(); }
      else { toast(`${who(e.id) ? who(e.id) + ': ' : ''}${secs(e.time)} · ${MEDAL[e.medal]}`, 3200); if (e.id === game.id) sound.win(); } break;
    case 'cell': setTimeout(() => toast('Yadro quvvat oldi', 2600), 3300); break;
    case 'emote': { const c = e.id === game.id ? hero : others.get(e.id)?.ch; c?.play(e.i < 4 ? e.i : [2, 0, 3, 2][e.i - 4]); if (e.i > 3 || e.id !== game.id) toast(`${who(e.id) ?? me.name}: ${EMOTES[e.i]}`, 1600); break; }
    case 'award': { const l = levelOf(profile.xp); applyAward(profile, e); save(); if (levelOf(profile.xp) > l) setTimeout(() => toast(`${levelOf(profile.xp)}-daraja!`), 2400); break; }
    case 'done': sound.core(); input.release(); toast('Yadro uyg‘ondi', 4000); { const g = game; setTimeout(() => { if (game === g && st.done) doneDlg(e.run); }, 5200); } break;
    case 'reset': resetRun(); closeDlg(); tut = null; toast('Yangi ekspeditsiya'); break;
  }
}

// ---------- Kamera ----------
const v3 = new THREE.Vector3();
function cameraUpdate(dt) {
  const px = p.x, py = p.y + 1.55, pz = p.z, cp = Math.cos(pitch), dx = Math.sin(yaw) * cp, dy = Math.sin(pitch), dz = Math.cos(yaw) * cp, sx = Math.cos(yaw) * .5, sz = -Math.sin(yaw) * .5;
  const want = insideLab(px, pz) ? 3.4 : 4.6, near = TREES.filter(t => Math.abs(t.x - px) < 8 && Math.abs(t.z - pz) < 8); let d = .5;
  for (; d < want; d += .12) { const x = px + sx * Math.min(1, d) + dx * d, y = py + dy * d, z = pz + sz * Math.min(1, d) + dz * d; if (y < height(x, z) + .25 || SOLIDS.some(s => s.kind !== 'tree' && s.kind !== 'pylon' && s.kind !== 'relay' && isSolid(s, st.door) && y > s.y0 - .2 && y < s.y1 + .2 && Math.abs(x - s.x) < s.w / 2 + .22 && Math.abs(z - s.z) < s.d / 2 + .22)) break; }
  for (const t of near) { const f = k => { const y = py + dy * k - height(t.x, t.z); return Math.hypot(px + sx + dx * k - t.x, pz + sz + dz * k - t.z) < Math.max(.4, 1.9 * t.s * (1 - y / (6.6 * t.s))) && y > .7 * t.s; }; for (let k = .8; k < d; k += .2) if (f(k)) { d = k; break; } }
  d = Math.max(.6, d - .12); camD += (d - camD) * (d < camD ? 1 : 1 - Math.exp(-dt * 5)); const m = Math.min(1, camD);
  camera.position.set(px + sx * m + dx * camD, py + dy * camD, pz + sz * m + dz * camD); camera.lookAt(px + sx * m, py, pz + sz * m); hero.group.visible = camD > 1;
}

// ---------- O'yin qadami ----------
let acc = 0, landedV = 0;
function play(dt) {
  const inp = input.poll(dt), free = !dlg && $('wheel').hidden && !st.done;
  yaw -= input.lookX; pitch = clamp(pitch + input.lookY, -.55, 1.15); input.lookX = input.lookY = 0;
  if (dlg) { input.pressed.clear(); }
  const c = Math.cos(yaw), s = Math.sin(yaw), mv = free ? { x: inp.x * c + inp.y * s, z: -inp.x * s + inp.y * c, sprint: inp.sprint } : { x: 0, z: 0 };
  let jump = input.take('jump') && free; if (jump && p.ground) sound.jump(surface(p.x, p.y, p.z)); acc = Math.min(acc + dt, .25);
  while (acc >= 1 / 60) { step(p, { ...mv, jump }, 1 / 60, st.door); jump = false; acc -= 1 / 60; if (p.landed) landedV = Math.max(landedV, p.landed); if (p.y < FALL_Y) { Object.assign(p, { ...safe, vx: 0, vy: 0, vz: 0 }); toast('Yoriqqa tushib ketdingiz'); } }
  if (p.ground && p.y > -.6) { const k = Math.abs(p.x - 47) < 14 && Math.abs(p.z + 2) < 9.5; if (!k || Math.abs(p.z + 2) > 8.3) Object.assign(safe, { x: p.x, y: p.y, z: p.z }); }
  if (landedV > 3) { const s = surface(p.x, p.y, p.z); sound.land(landedV, s); if (s === 'snow') dust.puff(p.x, p.y, p.z, 0, 0, 14); } landedV = 0;
  const sp = Math.hypot(p.vx, p.vz); walkT += sp * dt; if (sp > .4) hero.yaw = lerpA(hero.yaw, Math.atan2(-p.vx, -p.vz), 1 - Math.exp(-dt * 12));
  hero.group.position.set(p.x, p.y, p.z); hero.group.rotation.y = hero.yaw;
  if (hero.update(dt, sp, !p.ground, time)) onFoot(p.x, p.y, p.z, hero.yaw, hero.phase, sp, p.vx, p.vz);
  game.move(p, hero.yaw); game.update(dt); if (!game) return;
  st.elapsed += dt;

  if (input.take('scan') && free) game.act({ type: 'scan' });
  if (input.take('emote') && !dlg) { $('wheel').hidden = !$('wheel').hidden; if (!$('wheel').hidden) document.exitPointerLock?.(); }
  if (input.take('journal')) dlg ? closeDlg() : journalDlg();
  seekUpdate(dt); target = free ? findTarget() : null; if (input.take('use') && target) game.act(target.act);
  if (tut != null && !st.done) { while (tut != null && TUT[tut][2]()) { tut++; if (tut >= TUT.length) { tut = null; me.tutorial = true; save(); } else sound.tone(880, { dur: .2, gain: .08 }); } }
  if (race && time - race.t0 > RACE_LIMIT + 3) race = null;
  sound.listen(p, yaw); sound.inside(insideLab(p.x, p.z));
}

function wavesUpdate(dt) {
  for (const w of [...waves]) {
    const r0 = w.r; w.r += dt * 24; if (w.own || !waves.some(q => q.own)) wave.uWave.value.set(w.x, w.y, w.z, w.r);
    TRACES.forEach((t, i) => {
      if (st.traces.includes(i)) return; const d = Math.hypot(t.x - w.x, t.z - w.z); if (d < r0 || d >= w.r) return;
      if (d < 26) { if (!revealed.has(i)) { revealed.add(i); W.ghosts[i].k = 1; } sound.ping({ x: t.x, y: 1.5, z: t.z }, 0); }
    });
    if (w.r > 62) { waves.splice(waves.indexOf(w), 1); if (!waves.length) wave.uWave.value.w = -1; if (w.own) { // eng yaqin izning aks-sadosi yo'nalishni beradi
      const c = TRACES.map((t, i) => ({ i, d: Math.hypot(t.x - p.x, t.z - p.z) + (t.note ? 0 : 60) })).filter(q => !st.traces.includes(q.i)).sort((a, b) => a.d - b.d)[0]; if (c) { hint = c.i; const t = TRACES[c.i]; sound.ping({ x: t.x, y: 1.5, z: t.z }, 0); } } }
  }
}

// Navbatdagi nota: eng yaqini tanlanadi va topilguncha almashmaydi. Yashil ustun va belgi doim yo'l ko'rsatadi
let seek = null, seekPing = 0, wrongs = 0;
const beam = new THREE.Mesh(new THREE.CylinderGeometry(.22, .5, 60, 12, 1, true).translate(0, 30, 0), new THREE.MeshBasicMaterial({ color: 0x1fe8a0, transparent: true, opacity: 0, depthWrite: false, toneMapped: false, fog: false })); scene.add(beam);
function seekUpdate(dt) {
  const left = tut != null || st.door ? [] : NOTE_TRACES.filter(i => !st.traces.includes(i)), far = i => Math.hypot(TRACES[i].x - p.x, TRACES[i].z - p.z);
  if (!left.includes(seek)) seek = left.length ? left.reduce((a, b) => far(b) < far(a) ? b : a) : null;
  beam.visible = seek != null; if (seek == null) return;
  const t = TRACES[seek], d = far(seek); beam.position.set(t.x, height(t.x, t.z), t.z); beam.material.opacity = clamp((d - 3) / 12) * (.5 + .12 * Math.sin(time * 2.5));
  if (d < 14 && !revealed.has(seek)) { revealed.add(seek); W.ghosts[seek].k = 1; }
  seekPing -= dt; if (seekPing <= 0 && d < 45) { seekPing = clamp(d / 12, .9, 3.2); sound.ping({ x: t.x, y: 1.5, z: t.z }, 0); }
}

function findTarget() {
  const at = (o, r) => Math.hypot(p.x - o.x, p.z - o.z) < r && Math.abs(p.y - (o.y ?? height(o.x, o.z))) < 2.6, out = [], add = (o, text, act) => out.push({ d: Math.hypot(p.x - o.x, p.z - o.z), text, act });
  TRACES.forEach((t, i) => { if (revealed.has(i) && !st.traces.includes(i) && at(t, 3)) add(t, 'Izni yozib olish', { type: 'trace', i }); });
  PYLONS.forEach((t, i) => { if (at(t, 2.4)) add(t, 'Rezonatorni chalish', { type: 'pylon', i }); });
  if (!race && at(RELAY, 3)) add(RELAY, 'Estafetani boshlash', { type: 'race' });
  if (st.door && at(CORE, 3.6) && !st.done && st.cell) add(CORE, 'Yadroni uyg‘otish', { type: 'core' });
  return out.sort((a, b) => a.d - b.d)[0] ?? null;
}

// ---------- HUD ----------
const SHAPE = { triangle: '<path d="M12 3 22 20H2z"/>', circle: '<circle cx="12" cy="12" r="9"/>', square: '<path d="M3 3h18v18H3z"/>', diamond: '<path d="m12 1 8 11-8 11-8-11z"/>' };
const icon = i => `<svg viewBox="0 0 24 24" fill="${PYLONS[i].color}" role="img" aria-label="${PYLONS[i].shape}">${SHAPE[PYLONS[i].shape]}</svg>`;
function goal() {
  if (st.done) return ['Yadro uyg‘ondi', '', []];
  if (race) return ['Darvozalardan o‘ting', race.next === 2 || race.next === 3 ? 'Yoriq ustidan yugurib sakrang.' : '', [[GATES[race.next], `${race.next + 1}/${GATES.length}`]]];
  if (tut != null) return [TUT[tut][0], TUT[tut][1](), tut >= 4 && (revealed.has(0)) ? [[TRACES[0], 'ECHO', 1]] : []];
  const n = st.notes.filter(x => x != null).length, marks = seek != null ? [[TRACES[seek], `${n + 1}-nota`, 1]] : hint != null && !st.traces.includes(hint) ? [[TRACES[hint], 'ECHO', 1]] : [];
  if (!st.door && n < 4) return [`Ohang notalarini toping: ${n}/4`, 'Yashil nur tomon yuring.', marks];
  if (!st.door) return ['Ohangni rezonatorlarda chaling', wrongs ? 'Belgi ko‘rsatgan ustunni chaling.' : 'Yuqoridagi belgilarni chapdan o‘ngga tartibda chaling.', [wrongs ? [PYLONS[st.notes[st.progress.length]], `${st.progress.length + 1}-belgi`] : [{ x: 0, z: -13 }, 'Rezonatorlar']]];
  if (!st.cell) return ['Signal estafetasini yetkazing', `Quvvatni ${RACE_LIMIT} soniyada olib keling.`, [[RELAY, 'Estafeta'], ...marks]];
  return ['Yadroni uyg‘oting', 'Laboratoriya ichida.', [[CORE, 'Yadro']]];
}
const cache = {}; const put = (k, v, f) => { if (cache[k] !== v) { cache[k] = v; f(v); } };
function hud() {
  const [t, s, marks] = goal(); put('t', t, v => { $('goalT').textContent = v; }); put('s', s, v => { $('goalS').textContent = v; });
  put('n', JSON.stringify([st.notes, st.progress, st.door, tut]), () => { $('notes').hidden = st.door || tut != null; $('notes').innerHTML = st.notes.map((x, i) => `<i class="${i < st.progress.length ? 'hit' : i === st.progress.length && st.notes.every(q => q != null) ? 'next' : ''}">${x == null ? '?' : icon(x)}</i>`).join(''); });
  put('u', target?.text ?? '', v => { $('use').hidden = !v; $('use').lastElementChild.textContent = v; });
  $('race').hidden = !race; if (race) { $('raceT').textContent = (time - race.t0).toFixed(1); put('r', race.next, v => { $('raceS').textContent = `Darvoza ${v + 1}/${GATES.length}`; }); }
  put('net', game instanceof Online ? `${game.room ?? ''} · ${others.size + 1}/4${game.live ? ` · ${game.ping} ms` : ' · qayta ulanmoqda…'}` : '', v => { $('net').textContent = v; });
  const box = $('marks'); while (box.children.length < marks.length) box.append(el('div')); while (box.children.length > marks.length) box.lastChild.remove();
  const w = innerWidth, h = innerHeight; marks.forEach(([o, text, echo], i) => {
    const d = box.children[i]; v3.set(o.x, (o.y ?? height(o.x, o.z)) + 2.7, o.z).project(camera); let x = v3.x, y = v3.y; if (v3.z > 1) { x = -x; y = -1; }
    const m = Math.max(Math.abs(x) / .86, Math.abs(y) / .7); if (m > 1) { x /= m; y /= m; }
    d.className = echo ? 'echo' : ''; d.textContent = `${text} ${Math.round(Math.hypot(o.x - p.x, o.z - p.z))} m`; d.style.transform = `translate(${(x + 1) * w / 2}px,${(1 - y) * h / 2}px) translate(-50%,-50%)`;
  });
  W.gates.forEach((g, i) => { g.material.emissiveIntensity = race ? (i === race.next ? 1.6 + Math.sin(time * 8) * .4 : i > race.next ? .35 : .02) : .12; });
}

// ---------- Oynalar ----------
function openDlg(title, ...kids) { document.exitPointerLock?.(); input.release(); dlg = title; $('dlgB').replaceChildren(el('h2', { textContent: title }), ...kids); $('dlg').hidden = false; $('dlgB').querySelector('button,input')?.focus({ preventScroll: true }); }
function closeDlg() { dlg = null; $('dlg').hidden = true; }
$('dlgX').onclick = () => { closeDlg(); if (pending) { pending.close(); pending = null; } }; $('dlg').onclick = e => { if (e.target === $('dlg')) $('dlgX').click(); };
addEventListener('keydown', e => { if (e.key === 'Escape' && dlg) $('dlgX').click(); });
const btn = (t, f, c = '') => el('button', { textContent: t, onclick: f, className: c });
const row = (...k) => el('div', { className: 'row' }, ...k);

function journalDlg() {
  const list = el('ul', { className: 'log' }, ...LOGS.map((l, i) => profile.log.includes(i) ? el('li', {}, el('b', { textContent: l.title }), l.text) : el('li', { className: 'no', textContent: `${i + 1}-iz hali topilmagan` })));
  openDlg('Kundalik', ...(game instanceof Online ? [el('p', { textContent: 'Xona kodi. Do‘stingiz shu kod bilan qo‘shiladi.' }), el('div', { className: 'code', textContent: game.room })] : []), row(btn('Davom etish', closeDlg, 'go')), row(btn('Sozlamalar', settingsDlg), ...(tut != null ? [btn('O‘rgatishni o‘tkazib yuborish', () => { tut = null; me.tutorial = true; save(); closeDlg(); })] : []), btn('Chiqish', () => quit())), el('h2', { textContent: `Topilgan izlar: ${profile.log.length}/${LOGS.length}`, style: 'margin-top:22px;font-size:20px' }), list);
}
function doneDlg(run) {
  const r = (v, t) => el('div', {}, el('b', { textContent: v }), el('span', { textContent: t }));
  openDlg('Ekspeditsiya yakunlandi', el('p', { textContent: 'OUTPOST 09 yana ovoz chiqaryapti. Signalni kimdir eshitdi va javob yo‘lda.' }), el('div', { className: 'res' }, r(secs(run), 'umumiy vaqt'), r(`${st.traces.length}/${TRACES.length}`, 'topilgan iz'), r(secs(profile.best), 'poyga rekordi')), row(btn('Yana o‘ynash', () => game.act({ type: 'restart' }), 'go')), row(btn('Kundalik', journalDlg), btn('Bosh menyu', () => quit())));
}
function settingsDlg() {
  const ch = () => { save(); applySettings(); };
  const sel = (t, k, opts) => { const s = el('select', { id: 's-' + k, onchange: () => { settings[k] = isNaN(s.value) ? s.value : +s.value; ch(); } }, ...opts.map(([v, n]) => el('option', { value: v, textContent: n }))); s.value = settings[k]; return el('div', {}, el('label', { htmlFor: s.id, textContent: t }), s); };
  const rng = (t, k, min, max) => { const s = el('input', { type: 'range', id: 's-' + k, min, max, step: .05, oninput: () => { settings[k] = +s.value; ch(); } }); s.value = settings[k]; return el('div', {}, el('label', { htmlFor: s.id, textContent: t }), s); };
  const chk = (t, k) => { const s = el('input', { type: 'checkbox', checked: settings[k], onchange: () => { settings[k] = s.checked; ch(); } }); return el('label', { className: 'chk' }, s, t); };
  openDlg('Sozlamalar', el('div', { className: 'set' }, sel('Grafika', 'q', [['low', 'Past (eski telefon)'], ['med', 'O‘rta'], ['high', 'Yuqori']]), sel('Kadr limiti', 'fps', [[30, '30 FPS'], [60, '60 FPS'], [0, 'Cheklovsiz']]), rng('Ovoz', 'vol', 0, 1), rng('Kamera tezligi', 'sens', .3, 2.5), rng('Tugmalar o‘lchami', 'size', .8, 1.3), el('div', {}, chk('Subtitrlar', 'subs'), chk('Chapaqay uchun joylashuv', 'mirror'), chk('Kamera Y o‘qini teskari qilish', 'invert'))), row(btn('Tayyor', () => game ? journalDlg() : closeDlg(), 'go')), row(btn('O‘rgatishni qayta ko‘rish', () => { me.tutorial = false; save(); toast('Keyingi o‘yinda boshlanadi'); closeDlg(); })));
}

// ---------- Onlayn ----------
let pending = null;
const IN_ARTIFACT = !!window.claude || self.origin === 'null' && location.protocol !== 'file:' || /claude/.test(location.hostname);
const query = new URLSearchParams(location.search);
const HOST = 'echobound-wev7.onrender.com'; // rasmiy server
const defaultServer = () => query.get('server') || store.get('server', { url: '' }).url || (sameOrigin ? '' : HOST);
const toWs = u => { u = u.trim().replace(/\/+$/, ''); if (!u) return null; if (!/^\w+:\/\//.test(u)) u = 'https://' + u; try { const x = new URL(u); return `${/^(https|wss):$/.test(x.protocol) ? 'wss' : 'ws'}://${x.host}${x.pathname.replace(/\/(ws)?$/, '')}/ws`; } catch { return null; } };
let sameOrigin = false; if (/^https?:$/.test(location.protocol)) fetch(new URL('health', location.href)).then(r => r.json()).then(j => { sameOrigin = j.game === 'echobound'; if (sameOrigin && query.get('room') && mode === 'menu') coopDlg(); }).catch(() => { });
function coopDlg(msg = '') {
  if (IN_ARTIFACT) return openDlg('Do‘stlar bilan', el('p', { textContent: 'Bu sahifada faqat yolg‘iz rejim ishlaydi: artefakt tashqi serverga ulana olmaydi. 1–4 kishilik rejim o‘yin serverida ochiladi:' }), el('p', {}, el('a', { href: 'https://' + HOST, target: '_blank', rel: 'noopener', textContent: HOST, style: 'color:inherit' })), row(btn('Yolg‘iz boshlash', () => $('solo').click(), 'go')));
  const err = el('div', { className: 'err', role: 'alert', textContent: msg }), code = el('input', { id: 'code', maxLength: 4, placeholder: 'ABCD', autocomplete: 'off', style: 'text-transform:uppercase' }), srv = el('input', { id: 'srv', placeholder: HOST, value: defaultServer(), autocomplete: 'off' }); code.value = query.get('room') ?? '';
  const go = room => {
    const url = sameOrigin && !srv.value ? `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws` : toWs(srv.value); if (!url) { err.textContent = 'Server manzilini yozing.'; return srv.focus(); }
    sound.start(); store.set('server', { url: srv.value }); err.textContent = 'Ulanmoqda… Server uxlab qolgan bo‘lsa, 1 daqiqagacha kuting.'; pending?.close();
    const g = pending = new Online(url, { token: me.token, name: me.name, color: me.color, room }, e => { if (game === g) onEvent(e); }, (s, x) => { if (s === 'ok') { if (pending === g) { pending = null; start(g); toast(`Xona: ${g.room}`, 4000); } } else if (s === 'fail') { if (game === g) quit(ERR[x] ?? ERR.net); else if (pending === g) { pending = null; err.textContent = ERR[x] ?? ERR.net; } } });
  };
  openDlg('Do‘stlar bilan', el('p', { textContent: 'Bitta xonada 4 kishigacha. Izlar, jumboq va yadro hammaga umumiy.' }), row(btn('Yangi xona ochish', () => go(''), code.value ? '' : 'go')), el('label', { htmlFor: 'code', textContent: 'Yoki do‘stingizning xona kodi', style: 'margin-top:16px' }), el('div', { className: 'joinr' }, code, btn('Qo‘shilish', () => code.value.trim().length === 4 ? go(code.value.trim().toUpperCase()) : (err.textContent = 'Kod 4 harfdan iborat.'), code.value ? 'go' : '')), ...(sameOrigin ? [] : [el('label', { htmlFor: 'srv', textContent: 'O‘yin serveri manzili', style: 'margin-top:14px' }), srv]), err);
}

// ---------- Menyu ----------
function drawProfile() {
  const l = levelOf(profile.xp), a = xpFor(l), b = xpFor(l + 1), line = (t, v) => el('div', {}, t, el('b', { textContent: v })), bar = el('i'); bar.style.width = (profile.xp - a) / (b - a) * 100 + '%';
  $('stats').replaceChildren(el('div', { className: 'lv' }, el('b', { textContent: `${l}-daraja` }), `${profile.xp} XP`), el('div', { className: 'bar' }, bar), line('Ekspeditsiyalar', profile.runs), line('Topilgan izlar', `${profile.log.length}/${TRACES.length}`), line('Poyga rekordi', secs(profile.best)));
  const body = me.color >= 6 ? 6 : 0; $('body').replaceChildren(...['Erkak', 'Ayol'].map((t, i) => { const q = btn(t, () => { me.color = me.color % 6 + i * 6; hero.setColor(me.color); save(); drawProfile(); }); q.setAttribute('role', 'radio'); q.setAttribute('aria-checked', body === i * 6); return q; }));
  $('cols').replaceChildren(...COLORS.map((c, i) => { const q = el('button', { onclick: () => { me.color = i + body; hero.setColor(me.color); save(); drawProfile(); } }); q.style.backgroundColor = '#' + c.toString(16).padStart(6, '0'); q.setAttribute('role', 'radio'); q.setAttribute('aria-checked', i === me.color % 6); q.setAttribute('aria-label', `${i + 1}-rang`); return q; }));
}
$('name').value = me.name; $('name').oninput = e => { me.name = e.target.value.trim() || 'Tadqiqotchi'; save(); };
$('solo').onclick = () => { st = freshState(); resetRun(); start(new Solo(onEvent, { name: me.name, color: me.color })); };
$('coop').onclick = () => coopDlg(); $('opt').onclick = settingsDlg; $('raceX').onclick = () => game?.act({ type: 'raceStop' });
$('wheel').append(...EMOTES.map((t, i) => btn(t, () => { game?.act({ type: 'emote', i }); $('wheel').hidden = true; })));
canvas.tabIndex = -1;

// ---------- Asosiy sikl ----------
let last = performance.now(), slow = 0, frames = 0;
function frame(now) {
  requestAnimationFrame(frame);
  if (settings.fps && now - last < 1000 / settings.fps - 2) return;
  const raw = (now - last) / 1000, dt = Math.min(.1, raw); last = now; time += dt; frames++;
  if (raw < .5) { // telefon qiynalsa avval soya va qor kamayadi, tiniqlik eng oxirida va ko'pi bilan 36% ga pasayadi
    const lim = settings.fps === 30 ? 24 : 34; slow = raw > 1 / lim ? slow + raw : Math.max(0, slow - raw); if (slow > 4 && calm < 4) { calm++; slow = 0; if (calm === 1) { W.sun.shadow.mapSize.set(1024, 1024); W.sun.shadow.map?.dispose(); W.sun.shadow.map = null; W.snow.geometry.setDrawRange(0, 400); } else { ratio *= .86; resize(); } }
  }
  if (mode === 'play') { play(dt); if (mode === 'play') { wavesUpdate(dt); cameraUpdate(dt); hud(); } }
  if (mode === 'menu') { // bosh ekran: qahramon stansiyaga qarab turibdi
    const a = Math.sin(time * .08) * .1, wide = innerWidth > innerHeight; hero.group.visible = true; const hx = wide ? .55 : 1.2; hero.group.position.set(hx, height(hx, 27), 27); hero.group.rotation.y = wide ? 2.75 : 2.9; hero.update(dt, 0, false, time);
    camera.position.set(wide ? -1.2 + a * 6 : .2 + a * 4, 1.75, wide ? 31.5 : 32.5); camera.lookAt(wide ? -.6 : 1.4, wide ? 2.4 : .9, 20);
  }
  for (const o of others.values()) {
    const t = time - .16, b = o.buf; while (b.length > 2 && b[1].t < t) b.shift(); const px = o.x, pz = o.z;
    if (b.length > 1) { const [m, n] = b, k = clamp((t - m.t) / Math.max(.001, n.t - m.t)); o.x = m.x + (n.x - m.x) * k; o.y = m.y + (n.y - m.y) * k; o.z = m.z + (n.z - m.z) * k; o.yaw = lerpA(m.a, n.a, k); }
    o.sp += (Math.min(9, Math.hypot(o.x - px, o.z - pz) / dt) - o.sp) * Math.min(1, dt * 10); const air = o.y > groundAt(o.x, o.y, o.z, st.door) + .15;
    if (o.ch.update(dt, o.sp, air, time)) onFoot(o.x, o.y, o.z, o.yaw, o.ch.phase, o.sp, 0, 0, true); o.ch.group.position.set(o.x, o.y, o.z); o.ch.group.rotation.y = o.yaw; o.tag?.position.set(o.x, o.y + 2.25, o.z); o.tag?.quaternion.copy(camera.quaternion);
  }
  dust.update(dt); updateWorld(W, dt, time, st, camera, mode === 'play' ? p : { x: 0, y: 0, z: 18 });
  renderer.render(scene, camera);
}
addEventListener('visibilitychange', () => { last = performance.now(); if (document.hidden) sound.ctx?.suspend(); else sound.ctx?.resume(); });
addEventListener('pagehide', save);
drawProfile(); applySettings(); save();
if (query.has('debug')) window.eb = { p, sound, get st() { return st; }, get game() { return game; }, others, renderer, input, hero, look: (a, b) => { yaw = a; pitch = b ?? pitch; }, get frames() { return frames; }, get race() { return race; }, get mode() { return mode; }, W };
requestAnimationFrame(t => { last = t; frame(t); requestAnimationFrame(() => { $('load').hidden = true; }); });
