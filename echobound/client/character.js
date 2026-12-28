import * as THREE from 'three';
import { makeCloth } from './textures.js';
import binM from './assets/human-m.bin';
import binF from './assets/human-f.bin';
import skinM from './assets/skin-m.webp';
import skinF from './assets/skin-f.webp';
import browM from './assets/brow-m.webp';
import browF from './assets/brow-f.webp';
import eyesT from './assets/eyes.webp';
import bootsT from './assets/boots.webp';

// Kurtka ranglari; rang raqami: 0–5 erkak, 6–11 ayol
export const COLORS = [0x9c3a20, 0x2a5260, 0x9a7430, 0x4a3a5e, 0x465640, 0x858b93];
const SEAM = Math.PI * 2;

function read(bytes) {
  const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), g = new THREE.BufferGeometry();
  const kinds = { position: [Int16Array, 3], normal: [Int8Array, 3], uv: [Int16Array, 2], color: [Uint8Array, 3], skinIndex: [Uint8Array, 4], skinWeight: [Uint8Array, 4], index: [Uint16Array, 1] };
  for (const [k, off, len] of h.arrays) {
    const [T, size] = kinds[k], a = new T(buf, 4 + n + off, len);
    if (k === 'index') g.setIndex(new THREE.BufferAttribute(a, 1));
    else if (k === 'position') g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(a, v => v / 16000), size));
    else if (k === 'uv') g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(a, v => v / 4096), size));
    else if (k === 'normal') g.setAttribute(k, new THREE.BufferAttribute(Float32Array.from(a, v => v / 127), size));
    else if (k === 'color') { const c = new THREE.Color(), f = new Float32Array(len); for (let i = 0; i < len; i += 3) { c.setRGB(a[i] / 255, a[i + 1] / 255, a[i + 2] / 255, THREE.SRGBColorSpace); f.set([c.r, c.g, c.b], i); } g.setAttribute(k, new THREE.BufferAttribute(f, 3)); }
    else g.setAttribute(k, new THREE.BufferAttribute(a, size, k === 'skinWeight'));
  }
  h.groups.forEach(([, start, count], i) => g.addGroup(start, count, i));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 1.6);
  return { h, g };
}
const img = (src, alpha) => { const t = new THREE.TextureLoader().load(src); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 16; return t; };
let lib = null;
function library() {
  if (lib) return lib;
  const cloth = makeCloth(), jackets = new Map(), eyes = new THREE.MeshStandardMaterial({ map: img(eyesT), roughness: .12 }), boots = new THREE.MeshStandardMaterial({ map: img(bootsT), vertexColors: true, roughness: .62 }),
    gear = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .82, normalMap: cloth.weaveN, normalScale: new THREE.Vector2(.8, .8) }), fur = new THREE.MeshStandardMaterial({ map: cloth.fur, alphaTest: .32, side: THREE.DoubleSide, roughness: 1, color: 0xd8c6a8 });
  const jacket = i => { if (!jackets.has(i)) jackets.set(i, new THREE.MeshStandardMaterial({ color: COLORS[i], map: cloth.quilt, vertexColors: true, normalMap: cloth.quiltN, normalScale: new THREE.Vector2(1.1, 1.1), roughness: .58 })); return jackets.get(i); };
  const body = (bin, skin, brow) => ({ ...read(bin), skin: new THREE.MeshStandardMaterial({ map: img(skin), vertexColors: true, roughness: .55, color: 0xe6cdbf }), brow: new THREE.MeshStandardMaterial({ map: img(brow), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, roughness: .9, color: 0x5a4638 }) });
  return lib = { bodies: [body(binM, skinM, browM), body(binF, skinF, browF)], mats: (b, c) => [jacket(c), gear, b.skin, eyes, b.brow, boots, fur] };
}

// ECHO sharpalari haqiqiy odam siluetidan olinadi
export function silhouette(n, rand, female) { const p = library().bodies[female ? 1 : 0].g.attributes.position, out = []; for (let i = 0; i < n; i++) { const k = Math.floor(rand() * p.count); out.push(p.getX(k), p.getY(k), p.getZ(k)); } return out; }

// Yurish tahlilidagi (gait analysis) o'rtacha bo'g'im burchaklari, gradusda: [sikl %, burchak]
const curve = pts => { const t = new Float32Array(101); const P = [...pts, [pts[0][0] + 100, pts[0][1]]], n = pts.length, at = i => P[(i + n) % n][1]; for (let i = 0; i < 100; i++) { let k = 0; while (i >= P[k + 1][0]) k++; const a = P[k], b = P[k + 1], w = b[0] - a[0], u = (i - a[0]) / w; const x = [k - 1, k + 2].map(q => ({ t: P[(q + n) % n][0] + 100 * Math.floor(q / n), v: at(q) })), m0 = (b[1] - x[0].v) / (b[0] - x[0].t) * w, m1 = (x[1].v - a[1]) / (x[1].t - a[0]) * w, u2 = u * u, u3 = u2 * u; t[i] = ((2 * u3 - 3 * u2 + 1) * a[1] + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * b[1] + (u3 - u2) * m1) * Math.PI / 180; } t[100] = t[0]; return p => { const q = ((p % 1) + 1) % 1 * 100, i = q | 0; return t[i] + (t[i + 1] - t[i]) * (q - i); }; };
const WALK = { hip: curve([[0, 28], [12, 23], [30, 5], [50, -11], [62, -4], [75, 18], [87, 31]]), knee: curve([[0, 4], [13, 17], [38, 5], [50, 12], [62, 40], [72, 61], [86, 27], [96, 3]]), ank: curve([[0, 1], [8, -6], [28, 6], [46, 11], [56, -3], [64, -17], [76, -1], [88, 2]]), sho: curve([[0, -20], [50, 16]]), elb: curve([[0, 16], [50, 34]]) };
const RUN = { hip: curve([[0, 38], [14, 26], [34, -8], [44, -13], [60, 12], [78, 54], [90, 51]]), knee: curve([[0, 17], [13, 42], [32, 17], [40, 20], [55, 72], [68, 104], [82, 72], [94, 20]]), ank: curve([[0, 4], [13, 21], [33, -20], [46, -16], [65, 1], [85, 6]]), sho: curve([[0, -48], [50, 30]]), elb: curve([[0, 78], [50, 98]]) };
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Character {
  constructor(color) {
    this.group = new THREE.Group(); this.phase = Math.random(); this.emote = null; this.k = {}; this.yaw = 0; this.seed = Math.random() * 50; this.setColor(color);
  }
  setColor(c) {
    const L = library(), sex = c >= 6 ? 1 : 0, b = L.bodies[sex]; c = c % 6 || 0;
    if (this.sex !== sex) {
      if (this.mesh) { this.group.remove(this.mesh); this.mesh.skeleton.dispose(); }
      const j = b.h.joints, bones = {}, par = { hips: null, spine: 'hips', chest: 'spine', neck: 'chest', head: 'neck' }; for (const s of 'LR') Object.assign(par, { ['clav' + s]: 'chest', ['up' + s]: 'clav' + s, ['lo' + s]: 'up' + s, ['hand' + s]: 'lo' + s, ['thigh' + s]: 'hips', ['shin' + s]: 'thigh' + s, ['foot' + s]: 'shin' + s });
      for (const n in j) { const o = bones[n] = new THREE.Bone(), p = par[n]; o.position.set(...j[n]); if (p) { o.position.x -= j[p][0]; o.position.y -= j[p][1]; o.position.z -= j[p][2]; bones[p].add(o); } }
      const m = this.mesh = new THREE.SkinnedMesh(b.g, L.mats(b, c)); m.add(bones.hips); m.updateMatrixWorld(true); m.bind(new THREE.Skeleton(Object.values(bones))); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.group.add(m);
      this.b = bones; this.j = j; this.th = j.thighL[1] - j.shinL[1]; this.sh = j.shinL[1] - j.footL[1]; this.fh = j.footL[1]; this.sex = sex; this.hipOff = j.hips[1] - j.thighL[1];
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(.014, 8, 6), new THREE.MeshBasicMaterial({ color: 0x9dffe0 })); lamp.position.set(b.h.lamp[0] - j.chest[0], b.h.lamp[1] - j.chest[1], b.h.lamp[2] - j.chest[2]); bones.chest.add(lamp);
    }
    this.mesh.material = L.mats(b, c);
  }
  play(i) { this.emote = { i, t: 0 }; }
  update(dt, speed, air, time) {
    const prev = this.phase, run = ease(2.2, 4.2, speed), move = ease(.05, 1.1, speed), sprint = ease(4.4, 7.6, speed), tt = time + this.seed;
    const len = (1.05 + .3 * Math.min(1, speed / 1.6)) * (1 - run) + (2.5 + 1.35 * sprint) * run; this.phase += speed > .05 ? speed * dt / len : 0;
    const T = {}, ph = this.phase, w = (1 - run) * move, amp = .55 + .45 * Math.min(1, speed / 1.5), rAmp = .74 + .26 * sprint, mix = (k, p) => (WALK[k](p) * w * amp + RUN[k](p) * run * rAmp);
    const S = Math.sin(ph * SEAM), C = Math.cos(ph * SEAM), sway = Math.sin(tt * .42) * (1 - move), br = Math.sin(tt * 1.7);
    for (const [s, o, q] of [['L', 0, -1], ['R', .5, 1]]) {
      const p = ph + o; T['h' + s] = mix('hip', p); T['k' + s] = -mix('knee', p) - .05 * (1 - move) - .05 * (1 - move) * Math.max(0, sway * q); T['f' + s] = mix('ank', p) + .03 * (1 - move);
      T['a' + s] = mix('sho', p) + (1 - move) * (.03 + br * .008) ; T['e' + s] = mix('elb', p) + (1 - move) * .14; T['z' + s] = q * (.07 + run * .1 + (1 - move) * .015 * br); T['y' + s] = -q * run * .35; T['w' + s] = -q * .02 + sway * .012;
    }
    T.lean = -(.03 * w + (.12 + .13 * sprint) * run); T.py = C * (.07 * w + .12 * run); T.pz = S * .045 * w + S * .05 * run + sway * .02; T.cy = -C * (.12 * w + .24 * run); T.hx = -T.lean * .75 + .02 * Math.sin(tt * .3) * (1 - move); T.hy = -T.py - T.cy + (1 - move) * (ease(.55, .95, Math.sin(tt * .23)) - ease(.6, .95, Math.sin(tt * .19 + 2))) * .55; T.br = br * .012 * (1 + run); T.sx = sway * .012; T.fly = 0;
    if (air) { Object.assign(T, { hL: .75, kL: -1.15, fL: -.25, hR: -.1, kR: -.55, fR: -.45, aL: .5, aR: -.35, eL: .8, eR: .7, zL: -.75, zR: .75, lean: -.14 }); }
    const e = this.emote;
    if (e) {
      e.t += dt; const on = ease(0, .3, e.t), D = [2.4, 4.4, 2.2, 2.6][e.i], off = 1 - ease(D - .35, D, e.t), k = on * off, set = (n, v) => { T[n] = T[n] * (1 - k) + v * k; };
      if (e.t > D || (speed > 1.2 && e.t > .3)) this.emote = null;
      else if (e.i === 0) { set('aR', 2.5); set('zR', .55 + Math.sin(e.t * 9) * .1); set('eR', .55 + Math.sin(e.t * 9 + .6) * .4); set('hy', .1); set('cy', -.08); }
      else if (e.i === 1) { const b = e.t * 6.2, s = Math.sin(b), d = Math.max(0, s), g = Math.max(0, -s); set('hL', d * .55); set('kL', -d * .9 - .15); set('hR', g * .55); set('kR', -g * .9 - .15); set('aL', .9 + s * .5); set('aR', .9 - s * .5); set('eL', 1.7); set('eR', 1.7); set('cy', s * .35); set('py', -s * .2); set('hx', -.1 * Math.cos(b * 2)); }
      else if (e.i === 2) { set('aR', 1.45); set('eR', .08); set('zR', .08); set('cy', .15); set('hy', -.1); }
      else { const s = Math.abs(Math.sin(e.t * 7)); set('aL', 2.75); set('aR', 2.75); set('zL', -.3); set('zR', .3); set('eL', .25 + s * .3); set('eR', .25 + s * .3); set('kL', -.3 * (1 - s)); set('kR', -.3 * (1 - s)); set('hL', .15 * (1 - s)); set('hR', .15 * (1 - s)); set('fly', s * .1); set('hx', .15); }
    }
    const f = 1 - Math.exp(-dt * (air ? 9 : 22)), k = this.k; for (const n in T) k[n] = (k[n] ?? T[n]) + (T[n] - (k[n] ?? T[n])) * f;
    const b = this.b, base = k.lean * .3;
    b.hips.rotation.set(base, k.py, k.pz); b.spine.rotation.set(k.lean * .4 + k.br, k.cy * .5, -k.pz * .9); b.chest.rotation.set(k.lean * .3 - k.br, k.cy * .6, -k.pz * .3); b.neck.rotation.set(k.hx * .4, k.hy * .4, 0); b.head.rotation.set(k.hx * .6, k.hy * .6, 0);
    let low = 1e9; for (const s of 'LR') {
      const h = k['h' + s] - base, a1 = k['h' + s], a2 = a1 + k['k' + s], a3 = a2 + k['f' + s]; b['thigh' + s].rotation.set(h, -k.py * .8, k['w' + s] - k.pz); b['shin' + s].rotation.x = k['k' + s]; b['foot' + s].rotation.x = k['f' + s];
      const ay = -this.th * Math.cos(a1) - this.sh * Math.cos(a2); for (const z of [.055, -.17]) low = Math.min(low, ay - this.fh * Math.cos(a3) - z * Math.sin(a3));
      b['clav' + s].rotation.set(0, 0, Math.max(0, Math.abs(k['a' + s]) - 1.2) * (s === 'L' ? -.18 : .18)); b['up' + s].rotation.set(k['a' + s], k['y' + s], k['z' + s]); b['lo' + s].rotation.set(k['e' + s], 0, 0); b['hand' + s].rotation.set(.12 + run * .1, 0, 0);
    }
    // Tovon doim yerda: tos balandligi oyoqlardan hisoblanadi, yugurishda qisqa uchish fazasi
    const flight = run * Math.max(0, Math.sin(ph * SEAM * 2 - 2.6)) * (.035 + .05 * sprint); b.hips.position.set(this.j.hips[0] + k.sx, air ? this.j.hips[1] - .03 : -low + this.hipOff + flight + k.fly, this.j.hips[2]);
    return !air && speed > .4 && Math.floor(prev * 2) !== Math.floor(this.phase * 2);
  }
}
