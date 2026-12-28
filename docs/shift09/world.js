// Bunker sahnasi: xona, yadro, eshik, kapsula, personajlar. O'yin qoidalari game.js da.
import { SPOTS } from './ads.js';
import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkin } from 'three/addons/utils/SkeletonUtils.js';

export const SYM = [ // 24x24 belgilar: HTML (SVG) va 3D (canvas) uchun bitta manba
  'M12 3a5 5 0 1 0 0 10a5 5 0 1 0 0-10M12 13v8M8 17h8', 'M6 3h12L6 21h12L6 3',
  'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2',
  'M12 3l9 17H3zM12 10v5', 'M2 9q5-7 10 0t10 0M2 17q5-7 10 0t10 0',
  'M2 12q10-12 20 0q-10 12-20 0M12 9a3 3 0 1 0 0 6a3 3 0 1 0 0-6', 'M12 2l9 5v10l-9 5l-9-5V7zM12 7v10', 'M4 4l16 16M20 4L4 20M12 2v5M12 17v5'];

const TL = new T.TextureLoader(), tex = (n, srgb) => { const t = TL.load(`./assets/${n}.jpg`); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
const pbr = (n, o = {}) => { const r = tex(n + '_r'); return { map: tex(n + '_c', true), normalMap: tex(n + '_n'), roughnessMap: r, metalnessMap: r, roughness: 1, metalness: 1, ...o }; };
const METAL = pbr('metal');
export const paint = (color, o = {}) => new T.MeshStandardMaterial({ color, ...METAL, ...o }); // bo'yalgan metall
const plain = (color, roughness = .5, metalness = 0) => new T.MeshStandardMaterial({ color, roughness, metalness });
export const glow = (color, o = {}) => new T.MeshBasicMaterial({ color, toneMapped: false, ...o });
export const add = (color, opacity) => glow(color, { transparent: true, opacity, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
export function mesh(geo, mat, x = 0, y = 0, z = 0, line = true) {
  const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true;
  if (!line) m.castShadow = false; return m; }
const slab = (w, h, d) => new T.BoxGeometry(w, h, d); export const box = (w, h, d) => { const m = Math.min(w, h, d); return m < .05 ? slab(w, h, d) : new RoundedBoxGeometry(w, h, d, 2, Math.min(.035, m * .16)); };
export const cyl = (a, b, h, n = 20) => new T.CylinderGeometry(a, b, h, n);

export function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.redraw = d => { d(g, w, h); t.needsUpdate = true; }; if (draw) t.redraw(draw); return t; }
let seed = 9; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export const hazard = () => { const t = canvasTex(64, 64, g => { g.fillStyle = '#d9a02b'; g.fillRect(0, 0, 64, 64); g.fillStyle = '#1b2022'; for (const o of [-64, 0, 64]) { g.beginPath(); g.moveTo(o, 64); g.lineTo(o + 32, 64); g.lineTo(o + 96, 0); g.lineTo(o + 64, 0); g.fill(); } }); t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

function gearGeo(r, n, d) { const s = new T.Shape(), st = Math.PI * 2 / n;
  for (let i = 0; i < n; i++) for (const [f, q] of [[0, r], [.45, r], [.55, r * .86], [.95, r * .86]]) { const a = (i + f) * st; s[i || f ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  s.closePath(); for (let i = 0; i < 5; i++) { const a = i * Math.PI * .4, h = new T.Path(); h.absarc(Math.cos(a) * r * .5, Math.sin(a) * r * .5, r * .19, 0, 7); s.holes.push(h); }
  return new T.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 10 }); }

// ---------- odamlar: skeletli model + motion-capture animatsiya
let base; export async function loadHumans(onProgress) { base = await new GLTFLoader().loadAsync('./assets/soldier.glb', e => onProgress(e.loaded / 2160468)); }
const qa = new T.Quaternion(), qb = new T.Quaternion(), qc = new T.Quaternion(), UP = new T.Vector3(0, 1, 0), ax = new T.Vector3();
function rotW(bone, axis, ang) { bone.parent.getWorldQuaternion(qa); qb.setFromAxisAngle(axis, ang); qc.copy(qa).invert().multiply(qb).multiply(qa); bone.quaternion.premultiply(qc); bone.updateMatrixWorld(true); }
const wa = new T.Vector3(), wb = new T.Vector3(), wx = new T.Vector3();
// suyakni nishonga qaratadi: child nuqtasi target tomonda bo'ladi
function aimAt(bone, child, target) { bone.getWorldPosition(wx); child.getWorldPosition(wa).sub(wx).normalize(); wb.copy(target).sub(wx).normalize(); const c = T.MathUtils.clamp(wa.dot(wb), -1, 1); wx.crossVectors(wa, wb); if (wx.lengthSq() > 1e-8) rotW(bone, wx.normalize(), Math.acos(c)); }
export function makeHero(color, ghost = false) {
  const g = new T.Group(), m = cloneSkin(base.scene); m.rotation.y = Math.PI; g.add(m); const tint = { value: new T.Color(color) }, B = {};
  const ghostM = ghost && new T.MeshBasicMaterial({ color: 0x4fd8ee, transparent: true, opacity: ghost === 2 ? .42 : .16, blending: T.AdditiveBlending, depthWrite: false });
  m.traverse(o => { if (o.isBone) B[o.name.replace(/^mixamorig:?/, '')] = o; if (!o.isMesh) return; o.frustumCulled = false; if (ghost) { o.material = ghostM; return; } o.castShadow = o.receiveShadow = true; o.material = o.material.clone();
    if (/visor/i.test(o.name)) { Object.assign(o.material, { roughness: .08, metalness: .9 }); o.material.color.set(0x55aabb); return; } o.material.roughness = .62; o.material.metalness = .12; o.material.color.set(0xffffff);
    o.material.onBeforeCompile = s => { s.uniforms.uTint = tint; s.fragmentShader = 'uniform vec3 uTint;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      { float l = dot(diffuseColor.rgb, vec3(.3, .6, .1)); float k = smoothstep(.2, .42, l) * smoothstep(-.02, .08, diffuseColor.r - diffuseColor.b); diffuseColor.rgb = mix(diffuseColor.rgb, uTint * l * 1.75, k); }`); }; });
  const mix = new T.AnimationMixer(m), act = {}; for (const n of ['Idle', 'Walk', 'Run']) { act[n] = mix.clipAction(T.AnimationClip.findByName(base.animations, n)); act[n].play(); act[n].setEffectiveWeight(n === 'Idle' ? 1 : 0); }
  const dW = act.Walk.getClip().duration, dR = act.Run.getClip().duration; let ph = 0, sp = 0, arm = 0, look = 0, lookY = 0, lean = 0, pry = 0, nod = 0;
  const u = g.userData = { work: 0, lookAt: null, avert: 0, talk: false, grip: null, kick: 0, step: null, ph: 0, sp: 0, hand: new T.Vector3(), setColor: c => tint.value.set(c) };
  // Qadam uzunligi tezlikka mos: oyoq polda sirpanmaydi. Yurish va yugurish fazasi bitta, shuning uchun o'tish silliq.
  u.anim = (dt, v) => { sp += (v - sp) * Math.min(1, dt * 9); const run = T.MathUtils.smoothstep(sp, 2.1, 3.4), mv = T.MathUtils.smoothstep(sp, .05, .8); const stride = T.MathUtils.lerp(1.65 * dW, 4.1 * dR, run), p0 = ph; ph = (ph + sp * dt / stride) % 1; u.ph = ph; u.sp = sp;
    // tovon polga tekkan faza (kliplardan o'lchangan): yurishda .285, yugurishda .39, ikkinchi oyoq yarim aylanish keyin
    if (u.step && sp > .35) { const c = T.MathUtils.lerp(.285, .39, run), a = (p0 * 2 - c * 2 + 2) % 1, b = (ph * 2 - c * 2 + 2) % 1; if (b < a) u.step(sp); }
    act.Idle.setEffectiveWeight(1 - mv); act.Walk.setEffectiveWeight(mv * (1 - run)); act.Run.setEffectiveWeight(mv * run); act.Walk.time = ph * dW; act.Run.time = ph * dR; act.Walk.timeScale = act.Run.timeScale = 0; mix.update(dt); g.updateMatrixWorld(true);
    let dy = g.rotation.y - pry; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); pry = g.rotation.y; lean += (T.MathUtils.clamp(dy / Math.max(dt, .001) * sp * .018, -.16, .16) - lean) * Math.min(1, dt * 6); m.rotation.z = lean;
    if (ghost) return; u.work = Math.max(0, u.work - dt); arm += ((u.work > 0 ? 1 : 0) - arm) * Math.min(1, dt * 7); ax.set(1, 0, 0).applyAxisAngle(UP, g.rotation.y);
    if (arm > .01) { const w = Math.sin(performance.now() / 130) * .07 * arm; rotW(B.Spine1, ax, .16 * arm); rotW(B.RightArm, ax, -.85 * arm + w); rotW(B.RightForeArm, ax, -.55 * arm); rotW(B.LeftArm, ax, -.7 * arm - w); rotW(B.LeftForeArm, ax, -.6 * arm); }
    let ty = 0; if (u.lookAt) { ty = Math.atan2(u.lookAt.x - g.position.x, u.lookAt.z - g.position.z) - g.rotation.y; ty = Math.atan2(Math.sin(ty), Math.cos(ty)); ty = Math.abs(ty) > 2 ? 0 : T.MathUtils.clamp(ty, -1.1, 1.1); } if (u.avert) ty = u.avert * (.85 + .2 * Math.sin(performance.now() / 400));
    look += (ty - look) * Math.min(1, dt * 5); rotW(B.Neck, UP, look * .4); rotW(B.Head, UP, look * .6); nod += ((u.talk ? 1 : 0) - nod) * Math.min(1, dt * 5); if (nod > .01) { ax.set(1, 0, 0).applyAxisAngle(UP, g.rotation.y + look); rotW(B.Head, ax, (u.avert ? .22 : 0) * nod + Math.sin(performance.now() / 170) * .07 * nod); rotW(B.RightForeArm, ax, -(.55 + .3 * Math.sin(performance.now() / 260)) * nod * (1 - arm)); }
    // qo'l kurashi: tana oldinga egiladi, tirsak stolda, panja robot panjasida
    if (u.grip) { ax.set(1, 0, 0).applyAxisAngle(UP, g.rotation.y); rotW(B.Spine, ax, .3); rotW(B.Spine1, ax, .24); rotW(B.Neck, ax, -.36); aimAt(B.RightArm, B.RightForeArm, u.grip.e); aimAt(B.RightForeArm, B.RightHand, u.grip.h); aimAt(B.LeftArm, B.LeftForeArm, u.grip.e2); aimAt(B.LeftForeArm, B.LeftHand, u.grip.h2); B.RightHand.getWorldPosition(u.hand); B.RightForeArm.getWorldPosition(wa); u.hand.add(wa.sub(u.hand).normalize().multiplyScalar(-.09)); }
    // to'p tepish: oyoq orqaga, keyin oldinga
    if (u.kick > 0) { u.kick -= dt; const p = 1 - Math.max(0, u.kick) / .6, a = p < .22 ? p / .22 * .55 : p < .45 ? .55 - (p - .22) / .23 * 1.75 : -1.2 * (1 - (p - .45) / .55); ax.set(1, 0, 0).applyAxisAngle(UP, g.rotation.y); rotW(B.RightUpLeg, ax, a); rotW(B.RightLeg, ax, Math.max(0, a) * 1.1); rotW(B.Spine1, ax, -a * .22); rotW(B.LeftArm, ax, a * .7); rotW(B.RightArm, ax, -a * .5); } };
  return g; }

export function buildWorld(scene) {
  const W = { gears: [], lamps: [], solids: [], mirrors: [], barriers: [] }, hz = hazard();
  const mats = { wall: new T.MeshStandardMaterial({ color: 0xc4cbca, ...pbr('wall'), envMapIntensity: .8 }), floor: new T.MeshStandardMaterial({ color: 0xd2d6d4, ...pbr('floor') }), steel: paint(0x6f8087), dark: paint(0x39464b), rust: paint(0x9a6240), haz: new T.MeshStandardMaterial({ color: 0xbfb8a8, map: hz, roughnessMap: METAL.roughnessMap, normalMap: METAL.normalMap }), crate: paint(0x4a6b80), rubber: plain(0x15181a, .75), red: paint(0xa82a1e), lampC: glow(0xbdf6ff), lampO: glow(0xffb45c) }, bins = {};
  const S = (g, m, x, y, z, rx = 0, ry = 0, rz = 0) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(1, 1, 1))); (bins[m] ||= []).push(g); };
  const B = (m, w, h, d, x, y, z) => S((['wall', 'floor', 'haz'].includes(m) ? slab : box)(w, h, d), m, x, y, z);

  // pol, devorlar, shift
  B('floor', 16.6, .3, 12.6, 0, -.15, 0); B('wall', .4, 6, 12.6, -8.2, 3, 0); B('wall', .4, 6, 12.6, 8.2, 3, 0); B('wall', 16.6, 6, .4, 0, 3, 6.2);
  const nw = new T.Shape([[-8.3, 0], [8.3, 0], [8.3, 6], [-8.3, 6]].map(p => new T.Vector2(...p))), hole = new T.Path(); hole.moveTo(-.95, .02); hole.lineTo(-.95, .8); hole.absarc(0, 1.65, 1.28, Math.PI + .73, -.73, true); hole.lineTo(.95, .02); hole.closePath(); nw.holes.push(hole);
  S(new T.ExtrudeGeometry(nw, { depth: .5, bevelEnabled: false, curveSegments: 28 }), 'wall', 0, 0, -6.5);
  for (const [w, d, x, z] of [[16.6, 4.2, 0, 4.2], [16.6, 4.2, 0, -4.2], [6, 4.4, -5.3, 0], [6, 4.4, 5.3, 0]]) B('dark', w, .3, d, x, 6.1, z);
  // qovurg'a ustun va to'sinlar
  for (const z of [-5.7, -2, 2, 5.7]) for (const s of [-1, 1]) { B('steel', .35, 6, .45, s * 7.85, 3, z); B('steel', .5, .25, .65, s * 7.8, .14, z); S(box(.3, 1.8, .4), 'steel', s * 7.3, 5.4, z, 0, 0, s * .8); }
  for (const z of [-2, 2]) B('steel', 16, .4, .4, 0, 5.75, z); for (const x of [-2.4, 2.4]) B('steel', .4, .4, 12, x, 5.72, 0);
  for (const x of [-7.4, -2.6, 2.6, 7.4]) B('steel', .4, 6, .3, x, 3, -5.88); B('steel', 16, .28, .26, 0, 3.72, -5.88); B('steel', .26, .28, 12, -7.88, 4.1, 0); B('steel', .26, .28, 12, 7.88, 4.1, 0);
  // quvurlar
  for (const [x, y, r, m] of [[-7.5, 5.1, .13, 'rust'], [-7.55, 4.75, .08, 'steel'], [7.5, 5.1, .15, 'steel'], [7.55, 4.7, .07, 'rust']]) { S(cyl(r, r, 12, 12), m, x, y, 0, Math.PI / 2); for (const z of [-4, 0, 4]) S(cyl(r * 1.5, r * 1.5, .16, 12), 'dark', x, y, z, Math.PI / 2); }
  for (const x of [-6.7, -6.4]) S(cyl(.07, .07, 6, 10), 'rust', x, 3, -5.8); S(cyl(.1, .1, 15.6, 12), 'steel', 0, 5.3, 5.8, 0, 0, Math.PI / 2);
  // panjara, yashiklar, yo'l chizig'i
  for (const x of [-7, -5, -3]) { B('steel', .07, 1, .07, x, .5, 5.2); } B('steel', 4.2, .07, .07, -5, 1, 5.2); B('steel', 4.2, .05, .05, -5, .55, 5.2);
  const solid = (x, z, w, d) => W.solids.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2]);
  const crate = (x, z, w, h, d, y = 0) => { B('crate', w, h, d, x, y + h / 2, z); B('dark', w + .05, .08, d + .05, x, y + h * .72, z); for (const s of [-1, 1]) B('haz', .08, h * .5, d + .03, x + s * w * .32, y + h * .3, z); if (!y) solid(x, z, w, d); };
  crate(-6.7, -2.3, 1.2, .85, .9); crate(6.7, 2.2, 1.2, .85, .9); crate(6.8, 5.2, 1.5, .9, 1); crate(6.9, 5.3, .8, .6, .7, .9); crate(-7, -5.1, 1.1, .8, .8); crate(7, -5.1, 1, 1.1, .9); solid(-5, 5.2, 4.2, .2);
  for (const [w, d, x, z] of [[4.6, .22, 0, 2.3], [4.6, .22, 0, -2.3], [.22, 4.8, 2.3, 0], [.22, 4.8, -2.3, 0]]) B('haz', w, .012, d, x, .006, z);
  // eshik ramkasi va reys
  S(new T.TorusGeometry(1.62, .2, 8, 36), 'steel', 0, 1.65, -5.9); B('dark', 6.4, .1, .5, 1.6, .05, -5.65);
  // kapsula xonasi
  B('floor', 6.6, .3, 6.2, 0, -.15, -9.5); B('wall', .3, 4.4, 6.2, -3.2, 2.2, -9.5); B('wall', .3, 4.4, 6.2, 3.2, 2.2, -9.5); B('wall', 6.6, 4.4, .3, 0, 2.2, -12.5); B('dark', 6.6, .3, 6.2, 0, 4.4, -9.5);
  for (const s of [-1, 1]) for (const z of [-8, -11]) B('steel', .3, 4.4, .4, s * 3, 2.2, z); B('haz', 3.2, .012, .22, 0, .008, -9.2);
  // chiroqlar
  for (const [x, z] of [[-5, -3], [5, -3], [-5, 3], [5, 3]]) { B('dark', 1.9, .12, .3, x, 5.9, z); B('lampC', 1.7, .07, .14, x, 5.81, z); }
  B('dark', 1.6, .2, .16, 0, 3.55, -5.7); B('lampO', 1.4, .1, .06, 0, 3.52, -5.6);
  for (const z of [-3.7, 3.7]) for (const s of [-1, 1]) B('lampC', .06, 1.1, .1, s * 7.97, 2.2, z);
  // eski derazalar
  for (const s of [-1, 1]) { B('steel', 3.6, 1.9, .14, s * 5, 2.35, 5.98); }
  // hayotiy mayda-chuyda: kabel, bochka, o't o'chirgich, quti, panjara
  const cable = (pts, r = .035, m = 'rubber') => S(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(p => new T.Vector3(...p))), 40, r, 7), m, 0, 0, 0);
  cable([[-6.2, .05, .7], [-5.4, .04, 1.5], [-3.9, .04, 1.1], [-3.1, .04, 2.1], [-1.4, .05, .9]]); cable([[6.2, .05, -.5], [5.3, .04, -1.6], [3.4, .04, -1.2], [2.6, .04, -.2], [1.4, .05, -.5]]); cable([[-6.2, .05, .5], [-5, .04, .6], [-3.6, .04, -.5], [-1.4, .05, -.4]], .022, 'red'); cable([[2, .04, 5.9], [2.6, .04, 4.9], [4.2, .04, 5], [4.6, .04, 5.8]]);
  for (const [x, z, a] of [[-6, 3.4, .5], [2.9, -3, .4], [3.4, 1.6, .7]]) cable([[x, 6, z], [x + .1, 5.3 - a, z + .4], [x + .4, 5.1 - a, z + 1.1], [x + .7, 5.9, z + 1.8]], .03);
  for (const [x, z, m] of [[7.1, 3.6, 'red'], [6.6, 4.1, 'crate'], [-7.1, -4, 'rust']]) { S(cyl(.3, .3, .88, 24), m, x, .44, z); for (const y of [.02, .3, .58, .87]) S(new T.TorusGeometry(.3, .018, 6, 24), m, x, y, z, Math.PI / 2); solid(x, z, .6, .6); }
  S(cyl(.09, .09, .5, 16), 'red', -7.45, 1.1, 2.6); S(cyl(.04, .05, .1, 10), 'dark', -7.45, 1.4, 2.6);
  for (const [x, y, z] of [[-7.85, 1.5, -1.1], [7.85, 1.7, 1.2], [7.85, 1.3, -4.75], [-7.85, 1.8, 4.75]]) { B('steel', .18, .6, .45, x, y, z); cable([[x, y + .3, z], [x * .995, y + 1, z + .1], [x * .995, 3.9, z]], .02); }
  for (const x of [-1.9, 1.9]) { B('dark', .5, .5, .1, x, 1.3, -5.93); B('steel', .34, .06, .12, x, 1.42, -5.9); B('steel', .34, .06, .12, x, 1.2, -5.9); }
  for (let i = 0; i < 7; i++) B('dark', 1.3, .03, .05, 0, .012, 4.2 + i * .14);
  for (const k in bins) { const g = mergeGeometries(bins[k].map(q => { for (const n in q.attributes) if (!['position', 'normal', 'uv'].includes(n)) q.deleteAttribute(n); return q; })), p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, sc = k === 'haz' ? 1.6 : .25;
    for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)); u.setXY(i, (a > .7 ? p.getZ(i) : p.getX(i)) * sc, (b > .7 ? p.getZ(i) : p.getY(i)) * sc); }
    const m = new T.Mesh(g, mats[k]); m.receiveShadow = true; m.castShadow = k === 'crate'; scene.add(m); }
  // burchaklardagi yumshoq soyalar (pishirilgan AO o'rnida, telefon uchun arzon)
  const aoT = canvasTex(4, 64, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#0000'); a.addColorStop(1, '#000000c8'); g.fillStyle = a; g.fillRect(0, 0, w, h); }), aoM = new T.MeshBasicMaterial({ map: aoT, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const ao = (w, h, x, y, z, rx, ry, rz = 0) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), aoM); m.position.set(x, y, z); m.rotation.set(rx, ry, rz, 'YXZ'); scene.add(m); };
  ao(16, 1.5, 0, .012, 5.25, -Math.PI / 2, 0); ao(16, 1.5, 0, .012, -5.25, -Math.PI / 2, Math.PI); ao(12, 1.5, -7.25, .013, 0, -Math.PI / 2, -Math.PI / 2); ao(12, 1.5, 7.25, .013, 0, -Math.PI / 2, Math.PI / 2);
  for (const s of [-1, 1]) { ao(12, 1.6, s * 7.985, .8, 0, 0, -s * Math.PI / 2); ao(12, 2, s * 7.985, 5, 0, 0, -s * Math.PI / 2, Math.PI); } ao(16, 1.6, 0, .8, 5.985, 0, Math.PI); ao(16, 2, 0, 5, 5.985, 0, Math.PI, Math.PI); ao(16, 2, 0, 5, -5.985, 0, 0, Math.PI);
  W.lamps.push(mats.lampC);
  const winT = canvasTex(256, 128, (g, w, h) => { const a = g.createLinearGradient(0, 0, 0, h); a.addColorStop(0, '#2f6f78'); a.addColorStop(1, '#12323a'); g.fillStyle = a; g.fillRect(0, 0, w, h); g.fillStyle = '#0d252c'; for (let i = 0; i < 9; i++) g.fillRect(i * 31, 40 + rnd() * 50, 22, 99); g.fillStyle = '#ffb45c'; for (let i = 0; i < 14; i++) g.fillRect(rnd() * w, 60 + rnd() * 60, 4, 3); g.fillStyle = '#ffffff18'; g.beginPath(); g.moveTo(40, 0); g.lineTo(90, 0); g.lineTo(30, h); g.lineTo(-20, h); g.fill(); });
  for (const s of [-1, 1]) { const m = new T.Mesh(new T.PlaneGeometry(3.3, 1.6), glow(0xffffff, { map: winT })); m.position.set(s * 5, 2.35, 5.9); m.rotation.y = Math.PI; scene.add(m); }

  // tishli g'ildiraklar
  const gm = paint(0x5b6a6b), gr = paint(0x7c5e42); for (const [x, y, r, n, m, s] of [[-5, 4.9, 1, 20, gm, 1], [-3.55, 4.55, .52, 11, gr, -1.8], [5, 4.85, .95, 19, gr, -1], [3.7, 4.6, .45, 10, gm, 2]]) { const q = mesh(gearGeo(r, n, .16), m, x, y, -5.95); q.add(mesh(cyl(r * .2, r * .2, .34), mats.dark, 0, 0, .1)); q.children.at(-1).rotation.x = Math.PI / 2; q.userData.s = s; q.castShadow = false; scene.add(q); W.gears.push(q); }

  // yadro
  const core = W.core = new T.Group(); scene.add(core); core.add(mesh(cyl(1.35, 1.5, .28, 32), mats.dark, 0, .14, 0), mesh(cyl(1.02, 1.15, .24, 32), mats.steel, 0, .38, 0)); W.solids.push({ x: 0, z: 0, r: 1.5, no: 2 });
  W.coreRing = mesh(new T.TorusGeometry(1.08, .035, 8, 40), glow(0xffa64d), 0, .45, 0, false); W.coreRing.rotation.x = Math.PI / 2; core.add(W.coreRing);
  for (let i = 0; i < 4; i++) { const p = new T.Group(); p.rotation.y = i * Math.PI / 2 + Math.PI / 4; const q = mesh(box(.42, .85, .5), mats.steel, 0, .5, 1.25); q.rotation.x = -.28; q.add(mesh(box(.24, .1, .02), glow(0xffa64d), 0, .2, .26, false), mesh(box(.24, .1, .02), glow(0x5fe3f0), 0, 0, .26, false)); p.add(q); core.add(p); }
  const spin = W.spin = new T.Group(); spin.position.y = 1.75; core.add(spin); spin.add(mesh(cyl(.25, .62, .2, 28), mats.steel, 0, .1, 0), mesh(cyl(.85, .85, .07, 32), paint(0x6d8288), 0, 0, 0), mesh(cyl(.5, .2, .22, 28), mats.steel, 0, -.14, 0), mesh(cyl(.13, .2, .34), glow(0xa8f6ff), 0, .35, 0, false));
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; spin.add(mesh(box(.12, .04, .05), glow(0xffa64d), Math.cos(a) * .84, 0, Math.sin(a) * .84, false)); }
  W.beamM = add(0x4fdcf0, .2); const bm = new T.Mesh(new T.CylinderGeometry(.42, .75, 5, 28, 1, true), W.beamM); bm.position.y = 3; core.add(bm); const bi = new T.Mesh(new T.CylinderGeometry(.1, .16, 5.2, 12, 1, true), add(0x9ff0fa, .3)); bi.position.y = 3; core.add(bi); W.beamI = bi;
  const dotT = canvasTex(32, 32, g => { const a = g.createRadialGradient(16, 16, 0, 16, 16, 16); a.addColorStop(0, '#fff'); a.addColorStop(.4, '#fffc'); a.addColorStop(1, '#fff0'); g.fillStyle = a; g.fillRect(0, 0, 32, 32); }); const N = 90, pp = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const a = rnd() * 7, r = .2 + rnd() * .5; pp.set([Math.cos(a) * r, .5 + rnd() * 4.8, Math.sin(a) * r], i * 3); }
  const pg = new T.BufferGeometry(); pg.setAttribute('position', new T.BufferAttribute(pp, 3)); W.dots = new T.Points(pg, new T.PointsMaterial({ color: 0xd6fdff, size: .1, map: dotT, transparent: true, opacity: .9, depthWrite: false })); W.dots.frustumCulled = false; core.add(W.dots);
  // oqim yo'nalishini uzoqdan ham o'qisa bo'ladigan uchta uchli halqa
  const am = add(0x9ff0fa, .55), arr = [0, 1, 2].map(i => { const a = new T.Mesh(new T.ConeGeometry(.6, .34, 28, 1, true), am); a.position.y = 2.3 + i; core.add(a); return a; });
  W.flow = (dir, dt) => { for (const a of arr) { let y = a.position.y + dir * dt * .9; if (y > 5.1) y -= 3; if (y < 2.1) y += 3; a.position.y = y; a.rotation.x = dir > 0 ? 0 : Math.PI; const k = Math.min(1, (y - 2.1) * 3, (5.1 - y) * 3); a.scale.setScalar(Math.max(.01, k)); } for (let i = 0; i < N; i++) { let y = pp[i * 3 + 1] + dir * dt * 1.7; if (y > 5.4) y = .5; if (y < .5) y = 5.4; pp[i * 3 + 1] = y; } pg.attributes.position.needsUpdate = true; };
  W.cell = mesh(cyl(.16, .16, .5), glow(0x8dffcf), 0, .85, 1.02); W.cell.visible = false; core.add(W.cell);
  scene.add(mesh(cyl(1.1, 1.3, .5, 28), mats.dark, 0, 5.75, 0)); const top = mesh(new T.TorusGeometry(.85, .08, 8, 36), glow(0xbdf6ff), 0, 5.48, 0, false); top.rotation.x = Math.PI / 2; scene.add(top);

  // chastota pulti
  const con = W.console = new T.Group(); con.position.set(-6.5, 0, 0); con.rotation.y = Math.PI / 2; scene.add(con); con.add(mesh(box(.5, .95, .4), mats.steel, 0, .48, 0), mesh(box(.8, .1, .6), mats.dark, 0, .05, 0)); const dk = mesh(box(1.15, .12, .7), paint(0x6b7d80), 0, 1.02, 0); dk.rotation.x = .38; dk.add(mesh(box(.95, .02, .5), glow(0x37b9cc), 0, .07, 0, false)); con.add(dk);
  W.holo = canvasTex(256, 128); W.holoM = new T.Mesh(new T.PlaneGeometry(1.5, .75), add(0xffffff, .9)); W.holoM.material.map = W.holo; W.holoM.position.set(0, 1.62, -.15); con.add(W.holoM); solid(-6.5, 0, .9, 1.3);
  // chiroq richagi
  const lv = new T.Group(); lv.position.set(6.6, 0, 0); scene.add(lv); lv.add(mesh(box(.8, .5, .9), mats.steel, 0, .25, 0), mesh(cyl(.34, .34, .5), paint(0x9a7a35), 0, .62, 0)); lv.children[1].rotation.x = Math.PI / 2; W.lever = new T.Group(); W.lever.position.y = .62; W.lever.add(mesh(cyl(.045, .045, .9), mats.dark, 0, .45, 0), mesh(new T.SphereGeometry(.11, 12, 10), paint(0xd8452f), 0, .92, 0)); lv.add(W.lever); solid(6.6, 0, .8, .9);

  // devor ekranlari
  const panel = (w, h, x, y, z, ry, pw = 512) => { const t = canvasTex(pw, Math.round(pw * h / w)), g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.add(mesh(box(w + .2, h + .2, .12), mats.dark, 0, 0, 0)); const p = new T.Mesh(new T.PlaneGeometry(w, h), glow(0xffffff, { map: t })); p.position.z = .07; g.add(p); scene.add(g); return t; };
  W.screen = panel(3.6, .95, 0, 4.4, -5.72, 0); W.rule = panel(1.9, 1.5, -4.4, 2.45, -5.85, 0); W.clueA = panel(2.6, 1.15, -7.8, 2.9, 0, Math.PI / 2); W.clueB = panel(2.6, 1.15, 7.8, 2.9, 0, -Math.PI / 2);
  // reklama plakatlari: xona yorug'ida turadi, qorong'ida zo'rg'a ko'rinadi
  W.ads = SPOTS.map(([w, h, x, y, z, ry]) => { const t = canvasTex(w > h ? 1024 : 768, Math.round((w > h ? 1024 : 768) * h / w)), f = new T.Group(); f.position.set(x, y, z); f.rotation.y = ry; f.add(mesh(box(w + .12, h + .12, .05), mats.dark, 0, 0, 0)); const q = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: .16, roughness: .62 })); q.position.z = .03; f.add(q); scene.add(f); return t; });
  W.echo = canvasTex(512, 256); const ec = new T.Mesh(new T.PlaneGeometry(2.6, 1.3), new T.MeshBasicMaterial({ map: W.echo, transparent: true, depthWrite: false })); ec.position.set(4.8, 2.3, -5.97); scene.add(ec);

  // qulf eshigi
  const door = W.door = new T.Group(); door.position.set(0, 1.65, -5.62); scene.add(door); const dd = mesh(cyl(1.5, 1.5, .3, 44), paint(0x63767c)); dd.rotation.x = Math.PI / 2; door.add(dd);
  const dt = canvasTex(512, 512, (g, w) => { g.translate(256, 256); for (let i = 0; i < 8; i++) { g.save(); g.rotate(i * Math.PI / 4); g.fillStyle = i % 2 ? '#24363d' : '#2c4149'; g.beginPath(); g.arc(0, 0, 250, -Math.PI / 2 - .385, -Math.PI / 2 + .385); g.arc(0, 0, 150, -Math.PI / 2 + .385, -Math.PI / 2 - .385, true); g.fill(); g.translate(0, -200); g.scale(2.7, 2.7); g.translate(-12, -12); g.strokeStyle = '#ffc070'; g.lineWidth = 1.9; g.stroke(new Path2D(SYM[i])); g.restore(); }
    g.strokeStyle = '#ffa64d'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 128, .3, 2.4); g.stroke(); g.beginPath(); g.arc(0, 0, 128, 3.4, 5.6); g.stroke(); g.strokeStyle = '#5fe3f0'; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); });
  const face = new T.Mesh(new T.CircleGeometry(1.42, 44), new T.MeshStandardMaterial({ map: dt, emissiveMap: dt, emissive: 0xffffff, emissiveIntensity: .75, transparent: true, roughness: .5, metalness: .5 })); face.position.z = .155; door.add(face); const hub = mesh(cyl(.42, .5, .2, 24), mats.steel, 0, 0, .2); hub.rotation.x = Math.PI / 2; door.add(hub);

  // kapsula
  const cp = W.capsule = new T.Group(); cp.position.set(0, 0, -11); scene.add(cp); const shell = paint(0xc3cfcf, { side: T.DoubleSide }); cp.add(mesh(cyl(1.25, 1.4, .3, 32), mats.dark, 0, .15, 0));
  const sh = new T.Mesh(new T.CylinderGeometry(1.1, 1.2, 2.5, 32, 1, true, .68, Math.PI * 2 - 1.36), shell); sh.position.y = 1.5; const dm = mesh(new T.SphereGeometry(1.1, 28, 12, 0, 7, 0, Math.PI / 2), shell, 0, 2.75, 0, false); dm.scale.y = .6; cp.add(sh, dm, mesh(cyl(.85, .85, .06, 24), glow(0x9ff4ff), 0, 2.72, 0, false), mesh(cyl(1, 1, .04, 24), glow(0x2f8c97), 0, .32, 0, false));
  for (const s of [-1, 1]) { const f = mesh(box(.14, 2.6, .2), mats.haz, s * .76, 1.55, .92); cp.add(f); } W.capDoor = new T.Mesh(new T.CylinderGeometry(1.13, 1.13, 2.4, 20, 1, true, -.68, 1.36), new T.MeshStandardMaterial({ color: 0x9fe6f0, transparent: true, opacity: .35, roughness: .05, metalness: .2, side: T.DoubleSide })); W.capDoor.position.y = 3.9; W.capDoor.visible = false; cp.add(W.capDoor); W.solids.push({ x: 0, z: -11, r: 1.25 });
  W.seat = [-.4, .4].map(x => { const l = mesh(new T.SphereGeometry(.09, 10, 8), glow(0x8dffcf), x, 2.98, 1.0, false); cp.add(l); return l; });

  // oynalar va lazer
  const mm = new T.MeshStandardMaterial({ color: 0xeafcff, roughness: .04, metalness: 1, envMapIntensity: 1.6 }); for (const [x, z] of [[-4.5, 4], [-4.5, -4], [4.5, -4], [4.5, 4]]) { const g = new T.Group(); g.position.set(x, 0, z); g.add(mesh(cyl(.3, .38, .22), mats.dark, 0, .11, 0), mesh(cyl(.08, .08, .9), mats.steel, 0, .6, 0)); const h = new T.Group(); h.position.y = 1.3; h.add(mesh(box(1.06, .66, .05), mats.steel), mesh(box(.94, .54, .09), mm, 0, 0, 0, false)); g.add(h); const led = mesh(new T.SphereGeometry(.06, 8, 6), glow(0x39474a), 0, .28, .3, false); g.add(led); scene.add(g); W.solids.push({ x, z, r: .42, s: [1] }); W.mirrors.push({ x, z, g, h, led, k: 0 }); }
  const em = c => { const g = new T.Group(); g.position.y = 1.3; const a = mesh(cyl(.2, .28, .5), mats.steel); a.rotation.z = Math.PI / 2; g.add(mesh(box(.2, .8, .8), mats.dark), a, g.userData.l = mesh(new T.SphereGeometry(.13, 12, 10), glow(c), 0, 0, 0, false)); scene.add(g); return g; };
  W.emit = em(0xff5148); W.emit.position.x = -7.8; W.emit.userData.l.position.x = .28; W.recv = em(0x4a2320); W.recv.position.x = 7.8; W.recv.userData.l.position.x = -.28;
  W.laser = Array.from({ length: 5 }, () => { const g = new T.Group(), a = new T.Mesh(box(1, .035, .035), glow(0xffd0cb)), b = new T.Mesh(box(1, .13, .13), add(0xff3b30, .45)); g.add(a, b); g.visible = false; scene.add(g); return g; });

  // jihozlar
  const sc = W.scanner = new T.Group(); sc.position.set(-6.7, .98, -2.3); sc.add(mesh(box(.42, .2, .18), paint(0xd9e2e0)), mesh(box(.1, .22, .12), mats.dark, -.1, -.16, 0), mesh(cyl(.1, .1, .08), glow(0x5fe3f0), .25, 0, 0, false)); sc.children[2].rotation.z = Math.PI / 2; scene.add(sc);
  const tk = W.toolkit = new T.Group(); tk.position.set(6.7, 1.02, 2.2); tk.add(mesh(box(.5, .26, .28), paint(0xc93f2f)), mesh(box(.26, .05, .05), mats.dark, 0, .19, 0)); scene.add(tk);
  const ky = W.key = new T.Group(); ky.position.set(0, 1, 1.55); ky.add(mesh(new T.TorusGeometry(.12, .035, 8, 18), paint(0xffc04d), 0, .1, 0), mesh(box(.06, .32, .05), paint(0xffc04d), 0, -.16, 0), mesh(box(.12, .05, .05), paint(0xffc04d), .06, -.28, 0)); ky.visible = false; scene.add(ky);

  // guvohlar sektori: to'rtta terminal
  W.terms = [[-4.5, 4], [-4.5, -4], [4.5, -4], [4.5, 4]].map(([x, z]) => { const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = Math.atan2(-x, -z); g.add(mesh(box(.7, .14, .6), mats.dark, 0, .07, 0), mesh(box(.3, 1.1, .22), mats.steel, 0, .6, -.05), mesh(box(1.5, 1.05, .14), mats.dark, 0, 1.6, 0)); const tx = canvasTex(512, 344), p = new T.Mesh(new T.PlaneGeometry(1.36, .91), glow(0xffffff, { map: tx })); p.position.set(0, 1.6, .078); g.add(p); g.visible = false; scene.add(g); W.solids.push({ x, z, r: .55, s: [3] }); return { x, z, g, tx }; });
  W.pads = W.terms.slice(0, 3).map(t => { const m = mesh(cyl(.45, .5, .08, 28), glow(0x2f8c97), t.x * 1.28, .04, t.z * 1.2); m.visible = false; scene.add(m); return m; });
  // 4-sektor: ko'r yo'l plitalari va tugma
  const C = .87, X0 = -2.8, Z0 = 1.95; W.grid = new T.InstancedMesh(box(C - .06, .05, C - .06), new T.MeshStandardMaterial({ color: 0xffffff, roughness: .35, metalness: .6, emissive: 0xffffff, emissiveIntensity: 0 }), 40); W.grid.receiveShadow = true; const gm4 = new T.Matrix4(); for (let i = 0; i < 40; i++) { gm4.setPosition(X0 + ((i >> 2) + .5) * C, .015, Z0 + (i % 4 + .5) * C); W.grid.setMatrixAt(i, gm4); W.grid.setColorAt(i, new T.Color(0x44575e)); } W.grid.visible = false; scene.add(W.grid);
  W.cell4 = (x, z) => { const c = Math.floor((x - X0) / C), q = Math.floor((z - Z0) / C); return c >= 0 && c < 10 && q >= 0 && q < 4 ? c * 4 + q : -1; }; W.tile = (i, c) => { W.grid.setColorAt(i, new T.Color(c)); W.grid.instanceColor.needsUpdate = true; };
  const ped = W.ped = new T.Group(); ped.position.set(6.5, 0, 3.15); ped.add(mesh(cyl(.2, .28, .95), mats.steel, 0, .48, 0), mesh(cyl(.17, .17, .1), glow(0xff5148), 0, 1, 0)); ped.visible = false; scene.add(ped); W.solids.push({ x: 6.5, z: 3.15, r: .3, s: [4] });
  W.show = (sec, inv = {}) => { for (const m of W.mirrors) m.g.visible = sec === 1; for (const o of [W.emit, W.recv]) o.visible = sec === 1; if (sec !== 1) W.laser.forEach(l => l.visible = false); W.scanner.visible = sec === 1 && !inv.scanner; W.toolkit.visible = sec === 1 && !inv.toolkit; W.terms.forEach(t => t.g.visible = sec === 3); W.pads.forEach(p => p.visible = sec === 3); W.grid.visible = W.ped.visible = sec === 4; };

  // SHIFT paytida poldan chiqadigan to'siqlar (balandligi lazerdan past)
  for (const [x, z, w, d, set] of [[-3.1, 1.6, .3, 2.4, 1], [3.1, -1.6, .3, 2.4, 1], [2.2, 3.2, 2.6, .3, 2], [-2.2, -3.1, 2.6, .3, 2]]) { const m = mesh(box(w, .85, d), mats.steel, x, -.5, z); m.add(mesh(box(w + .03, .12, d + .03), mats.haz, 0, .3, 0, false)); scene.add(m); W.barriers.push({ m, set, up: 0, box: [x - w / 2, x + w / 2, z - d / 2, z + d / 2] }); }

  // chang va bug' zarralari
  const soft = canvasTex(64, 64, g => { const a = g.createRadialGradient(32, 32, 0, 32, 32, 32); a.addColorStop(0, '#fff'); a.addColorStop(1, '#fff0'); g.fillStyle = a; g.fillRect(0, 0, 64, 64); });
  const M = 130, mp = new Float32Array(M * 3); for (let i = 0; i < M; i++) mp.set([(rnd() - .5) * 15, rnd() * 5, (rnd() - .5) * 11], i * 3); const mg = new T.BufferGeometry(); mg.setAttribute('position', new T.BufferAttribute(mp, 3)); const motes = new T.Points(mg, new T.PointsMaterial({ map: soft, color: 0xcfe6e8, size: .035, transparent: true, opacity: .5, depthWrite: false })); scene.add(motes);
  W.steam = [[-7.4, 4.6, 2.2, 1], [7.4, 4.6, -2.4, -1], [-6.6, .3, -5.6, 1]].map(([x, y, z, s]) => Array.from({ length: 9 }, (_, i) => { const p = new T.Sprite(new T.SpriteMaterial({ map: soft, color: 0xb9c8ca, transparent: true, opacity: 0, depthWrite: false })); p.userData = { x, y, z, s, t: i / 9 }; scene.add(p); return p; })).flat();
  W.air = (dt, t) => { for (let i = 0; i < M; i++) { mp[i * 3] += Math.sin(t * .3 + i) * dt * .06; mp[i * 3 + 1] += (Math.sin(t * .2 + i * 2) * .05 - .015) * dt; if (mp[i * 3 + 1] < 0) mp[i * 3 + 1] = 5; } mg.attributes.position.needsUpdate = true; for (const p of W.steam) { const u = p.userData; u.t = (u.t + dt * .32) % 1; p.position.set(u.x + u.s * u.t * 1.1, u.y + u.t * .9, u.z + Math.sin(u.t * 5) * .15); p.scale.setScalar(.25 + u.t * 1.3); p.material.opacity = Math.sin(u.t * Math.PI) * .1 * (.4 + .6 * Math.max(0, Math.sin(t * .5 + u.z))); } };

  // yorug'lik
  W.hemi = new T.HemisphereLight(0xb9dce4, 0x2c241d, .35); W.sun = new T.SpotLight(0xdcf3ff, 260, 18, .95, .75, 1.7); W.sun.position.set(.8, 7.6, 1.6); W.sun.castShadow = true; W.sun.shadow.mapSize.set(1024, 1024); W.sun.shadow.camera.near = 1; W.sun.shadow.bias = -.0006; W.sun.shadow.normalBias = .03; W.sun.shadow.radius = 4;
  W.cl = new T.PointLight(0x55e2f5, 16, 8, 1.7); W.cl.position.y = 2; W.dl = new T.PointLight(0xffa04a, 20, 8, 1.6); W.dl.position.set(0, 3.3, -4.5); W.vl = new T.PointLight(0xc8f6ff, 16, 9, 1.5); W.vl.position.set(0, 3.4, -8.6);
  W.fl = [-5, 5].map(x => { const l = new T.PointLight(0xcfeeff, 30, 11, 1.6); l.position.set(x, 4.6, 0); scene.add(l); return l; });
  W.torch = new T.SpotLight(0xfff0d8, 0, 13, .48, .55, 1.4); scene.add(W.torch, W.torch.target, W.hemi, W.sun, W.cl, W.dl, W.vl);
  return W; }
