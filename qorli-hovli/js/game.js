// O'yinchi, asboblar, vazifalar, saqlash, kamera va asosiy sikl
const G = { name: '', money: 60000, wood: 3, tool: 1, warm: 100, view: 3, started: false, armed: {}, done: {}, seasonKey: '', sound: true, jobs: {} };
const P = { x: 2, y: 0, z: 14, vy: 0, ry: Math.PI, yaw: Math.PI, pitch: .16, spd: 0, use: -1, roof: false, h: null, climb: null };
const IN = { f: 0, s: 0, run: false, use: false, keys: {}, mx: 0, my: 0 };
const SAVE = 'qorli-hovli-1';
const siteClear = () => !field.mesh.visible || field.stat(HX - house.W / 2 - .2, HX + house.W / 2 + .2, HZ - house.D / 2 - .2, HZ + house.D / 2 + .2, .08).clear > .82;

// --- Sirt va to'siqlar
function surfaceY(x, z, y) {
  let g = terrainH(x, z); const d = field.at(x, z); if (Math.max(Math.abs(x), Math.abs(z)) >= FIELD - .1 || d < 0) g += W.depth * (Math.abs(z - ROADZ) < 3.3 ? .12 : .5); else g += d * .5;
  for (const s of house.surfs) if (x > s.x0 && x < s.x1 && z > s.z0 && z < s.z1 && y > s.y - .62) g = Math.max(g, s.y);
  if (house.porch && house.surfs.some(s => s.x0 === house.porch.x0) && x > house.porch.x0 + .4 && x < house.porch.x1 - .4 && z >= house.porch.z1 && z < house.porch.z1 + .7) g = Math.max(g, lerp(.36, .1, (z - house.porch.z1) / .7));
  if (house.roofField && Math.abs(x - HX) < house.W / 2 + OVX && Math.abs(z - HZ) < house.halfZ) { const r = house.roofY(z); if (y > r - .9) g = r + Math.max(0, house.roofField.at(x, z)) * .5; }
  for (const s of OPEN_SURF) if (x + ORG > s.x0 && x + ORG < s.x1 && z > s.z0 && z < s.z1 && y > s.y - 1.4) g = Math.max(g, s.y); if (g < SEAY - 1.2 && Math.max(Math.abs(x), Math.abs(z)) > 238) g = SEAY - 1.25;
  const pd = Math.hypot(x - POND.x, z - POND.z); if (pd < POND.r) g = Math.max(g, U.uCover.value > .4 ? POND.y + .02 : POND.y - .7); return g;
}
const _r = [0, 0];
function pushBox(c, x, z, y, r) { if (y > c.y1 - .05 || y + 1.6 < c.y0) return false; const s = Math.sin(c.ry), k = Math.cos(c.ry), dx = _r[0] - c.x, dz = _r[1] - c.z; let u = dx * k - dz * s, v = dx * s + dz * k; const ox = c.hx + r - Math.abs(u), oz = c.hz + r - Math.abs(v); if (ox <= 0 || oz <= 0) return false; if (ox < oz) u += u < 0 ? -ox : ox; else v += v < 0 ? -oz : oz; _r[0] = c.x + u * k + v * s; _r[1] = c.z - u * s + v * k; return true; }
let NBOX = null;
function collide(x, z, y, r, skipDecor) {
  if (!NBOX) NBOX = NEIGH.map(h => ({ x: h[0], z: h[1], hx: 6, hz: 3.9, ry: 0, y0: -5, y1: 12 })); _r[0] = x; _r[1] = z;
  for (let it = 0; it < 2; it++) {
    if (y < house.eave) { for (const c of house.cols) pushBox(c, x, z, y, r); for (const c of house.doorCols()) pushBox(c, x, z, y, r); }
    if (!skipDecor) for (const d of decor) if (d.col && Math.abs(d.x - x) < 4 && Math.abs(d.z - z) < 4) pushBox(d.col, x, z, y, r);
    for (const c of NBOX) if (Math.abs(c.x - x) < 9 && Math.abs(c.z - z) < 7) pushBox(c, x, z, y, r);
    for (const t of W.trees) { if (!t.up) continue; const dx = _r[0] - t.x, dz = _r[1] - t.z, R = .2 * t.s + r; if (Math.abs(dx) < R && Math.abs(dz) < R) { const l = Math.hypot(dx, dz); if (l < R && l > .001) { _r[0] = t.x + dx / l * R; _r[1] = t.z + dz / l * R; } } }
    for (const t of NEARW) { const dx = _r[0] - t.x, dz = _r[1] - t.z, R = .2 * t.s + r; if (Math.abs(dx) < R && Math.abs(dz) < R) { const l = Math.hypot(dx, dz); if (l < R && l > .001) { _r[0] = t.x + dx / l * R; _r[1] = t.z + dz / l * R; } } }
    for (const c of OPEN_COL) if (Math.abs(c.x - x) < c.hx + c.hz + 3 && Math.abs(c.z - z) < c.hx + c.hz + 3) pushBox(c, x, z, y, r);
    const F = PLOT + .65; for (const s of [-1, 1]) { pushBox({ x: s * F, z: 0, hx: .08, hz: F, ry: 0, y0: -1, y1: 1.5 }, x, z, y, r); if (s < 0) pushBox({ x: 0, z: -F, hx: F, hz: .08, ry: 0, y0: -1, y1: 1.5 }, x, z, y, r); } pushBox({ x: -11.4, z: F, hx: 7.2, hz: .08, ry: 0, y0: -1, y1: 1.5 }, x, z, y, r); pushBox({ x: 10.8, z: F, hx: 7.8, hz: .08, ry: 0, y0: -1, y1: 1.5 }, x, z, y, r);
  }
  return [_r[0], _r[1]];
}
function stepKind(dep) { if (P.roof) return 'step'; if (P.y > terrainH(P.x, P.z) + .3 && inFoot(P.x, P.z, 2)) return 'stepw'; if (dep > .03) return 'step'; return Math.abs(P.z - ROADZ) < 3.6 || Math.abs(P.x - house.doorX) < 1.2 && P.z > HZ ? 'stepg' : W.depth > .05 ? 'stepg' : 'stepgr'; }
function trample(x, z, dt) { if (field.at(x, z) > .05) { field.each(x, z, .34, (i, q) => { if (field.d[i] > .05) field.d[i] = Math.max(.045, field.d[i] - field.d[i] * dt * 1.6 * (1 - q)); }); field.dirty = true; } }

// --- Ish amallari (o'yinchi, sherik va onlayn do'stlar uchun bir xil)
function doShovel(px, pz, tx, tz, roof, r, remote) {
  let v = 0; const a = Math.atan2(tx - px, tz - pz);
  if (roof) { const f = house.roofField; if (!f) return 0; v = f.dig(tx, tz, r, .4); if (v > .003) { const s = tz > HZ ? 1 : -1, ez = HZ + s * (house.halfZ + .7); field.drop(tx, ez, 1, v * .8); for (let i = 0; i < 22; i++) puff(tx + (Math.random() - .5), house.roofY(tz) + .4, tz, (Math.random() - .5) * .8, 1.2 + Math.random(), s * (2 + Math.random() * 2.5), .2 + Math.random() * .2, 1.5, .85, 1, 5.5); } }
  else { v = field.dig(tx, tz, r, .42); if (v > .003) { const rx = Math.cos(a), rz = -Math.sin(a); let s = 1; const q = d => { const x = tx + rx * 2.3 * d, z = tz + rz * 2.3 * d, k = field.idx(x, z); return k < 0 || !field.mask[k] ? 9 : field.d[k] + (Math.abs(x - house.doorX) < 1.3 && z > HZ ? 1.5 : 0) + (inFoot(x, z, .2) && house.built.size < house.pieces.length ? 2 : 0); }; if (q(-1) < q(1)) s = -1; const D = inFoot(tx, tz, .2) ? 2.6 : 2.3; field.drop(tx + rx * D * s, tz + rz * D * s, .9, v * .8); for (let i = 0; i < 20; i++) puff(tx + (Math.random() - .5) * .5, terrainH(tx, tz) + .5, tz + (Math.random() - .5) * .5, rx * s * (2.2 + Math.random() * 1.6), 2 + Math.random() * 1.2, rz * s * (2.2 + Math.random() * 1.6), .16 + Math.random() * .22, 1, .9, 1, 7); } }
  if (v > .003) sfx('shovel', tx, tz); if (!remote && v > .003) act('s', +px.toFixed(2), +pz.toFixed(2), +tx.toFixed(2), +tz.toFixed(2), roof ? 1 : 0, r); return v;
}
function doRoofRake(x, s, r, remote) {
  const f = house.roofField; if (!f) return 0; let v = 0; for (let z = .3; z < house.halfZ; z += .45) v += f.dig(x, HZ + s * z, r + .1, .3); if (v < .003) return 0; const ez = HZ + s * (house.halfZ + .55); field.drop(x, ez, .9, v * .75);
  for (let i = 0; i < 40; i++) puff(x + (Math.random() - .5) * 1.2, house.eave + .1 + Math.random() * .8, ez - s * Math.random() * .8, (Math.random() - .5) * .5, -.4, s * Math.random() * .8, .2 + Math.random() * .3, 1.2, .85, 1, 6); sfx('shovel', x, ez); if (!remote) act('r', +x.toFixed(2), s); return v;
}
function doLeaves(x, z, r, remote) { let n = 0; for (const l of groundLeaves) if (l.on && Math.hypot(l.x - x, l.z - z) < r) { l.on = false; n++; } if (n) { drawLeaves(); sfx('rustle', x, z); if (!remote) act('l', +x.toFixed(2), +z.toFixed(2)); } return n; }
function buildPiece(id, remote) { const p = house.pieces[id], c = COST[p.stage], r = house.complete(id); if (!r) return; if (!remote) { G.money -= c; act('b', id); } if (r === 2) { ui.toast(house.done ? T('houseDone') : T('stageDone') + ': ' + T('st' + p.stage)); sfx('done'); if (P.y < house.eave - 1 && inFoot(P.x, P.z, .2)) P.y = Math.max(P.y, FLOOR); } relight(); ui.dirty(); }
function setStyle(s, remote) { house.style = Object.assign(house.style, s); house.refresh(); relight(); if (!remote) act('y', house.style); }
let falling = [], balls = [];
function fellTree(t, remote) { if (!t.up) return; t.up = false; falling.push({ t, a: 0, v: .25, d: Math.random() * 6.28 }); sfx('crack', t.x, t.z); if (!remote) { G.wood += 5; act('t', W.trees.indexOf(t)); ui.dirty(); } }
let ballG;
function throwBall(x, y, z, vx, vy, vz, remote) { if (!ballG) ballG = new THREE.SphereGeometry(.055, 10, 8); const m = new THREE.Mesh(ballG, SnowField.mat2 || (SnowField.mat2 = new THREE.MeshStandardMaterial({ color: 0xf2f6fb, roughness: .8 }))); m.castShadow = true; scene.add(m); balls.push({ m, x, y, z, vx, vy, vz, mine: !remote }); if (!remote) act('n', ...[x, y, z, vx, vy, vz].map(v => +v.toFixed(2))); }
function updateFx(dt) {
  falling = falling.filter(f => { f.v += dt * 1.6 * (.2 + f.a); f.a = Math.min(1.5, f.a + f.v * dt); setTree(f.t, f.a, f.d); if (f.a >= 1.5) { f.w = (f.w || 0) + dt; if (f.w < dt * 1.5) { sfx('thud', f.t.x, f.t.z); for (let i = 0; i < 30; i++) puff(f.t.x + Math.sin(f.d) * -i * .2 + Math.random(), f.t.y + .3, f.t.z + Math.random() * 2, Math.random() - .5, .6, Math.random() - .5, .6, 1.6, .4, .95, .2, .6); } if (f.w > 2.5) { f.t.back = 420; setTree(f.t); return false; } } return true; });
  for (const t of W.trees) if (t.back) { t.back -= dt; if (t.back <= 0) { t.back = 0; t.up = true; t.hp = 4; setTree(t); } }
  balls = balls.filter(b => { b.vy -= 9.8 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.m.position.set(b.x, b.y, b.z); let hit = b.y < surfaceY(b.x, b.z, b.y) || (Math.abs(b.x - HX) < house.W / 2 + .15 && Math.abs(b.z - HZ) < house.D / 2 + .15 && b.y < house.eave && house.has(2) && !(P.y > .3 && inFoot(P.x, P.z))); for (const n of NPCS) if (Math.hypot(n.x - b.x, n.z - b.z) < .4 && b.y > n.y && b.y < n.y + 1.8) { hit = true; if (b.mine) { n.h.wave = 1.2; const a = Math.atan2(P.x - n.x, P.z - n.z); n.ry = a; setTimeout(() => throwBall(n.x + Math.sin(a) * .5, n.y + 1.6, n.z + Math.cos(a) * .5, Math.sin(a) * 9, 2.2, Math.cos(a) * 9, true), 900); } } if (!b.mine && Math.hypot(P.x - b.x, P.z - b.z) < .4 && b.y > P.y && b.y < P.y + 1.8) { hit = true; G.warm = Math.max(5, G.warm - 2); } if (hit) { for (let i = 0; i < 16; i++) puff(b.x, b.y, b.z, (Math.random() - .5) * 2.5, Math.random() * 2, (Math.random() - .5) * 2.5, .1 + Math.random() * .1, .7, .9, 1, 6); sfx('splat', b.x, b.z); scene.remove(b.m); } return !hit; });
}

// --- Nishon va amal
let ctx = null, placing = null;
function findCtx() {
  if (placing) return null; if (RIDE) return { k: 'aLeave' }; const rv = rideNear(); if (rv) return { k: 'aRide', v: rv }; const fx = Math.sin(P.ry), fz = Math.cos(P.ry), L = []; const near = (x, z, r) => Math.hypot(P.x + fx * .5 - x, P.z + fz * .5 - z) < r;
  if (house.roofField) { const l = house.ladder; if (P.roof && Math.abs(P.x - l.x) < 1.2 && Math.abs(P.z - (HZ - house.halfZ)) < 1.5) return { k: 'aDown' }; if (!P.roof && Math.hypot(P.x - l.x, P.z - l.z) < 1.5) return { k: 'aUp' }; }
  if (P.roof) return null;
  for (const d of house.doors) if (near(d.x, d.z, 1.25)) return { k: 'aDoor', d };
  if (house.stoveOn && near(house.stove.x, house.stove.z + .5, 1.4)) return { k: 'aStove' };
  for (let i = 0; i < 8; i++) { const b = BEDS[i]; if (near(b.x, b.z, .95)) return { k: b.s >= 1 ? 'aHarvest' : !b.s ? 'aPlant' : b.w ? null : 'aWater', i }; }
  for (const d of decor) if (near(d.x, d.z, Array.isArray(ITEMS[d.k].r) ? 1.7 : 1.1)) { if (G.tool !== 0 && ITEMS[d.k].act) return { k: ITEMS[d.k].act, d }; if (G.tool === 0) return { k: 'aMove', d }; }
  return null;
}
function doCtx() {
  if (!ctx || !ctx.k) return; const k = ctx.k; if (k === 'aRide') { rideEnter(ctx.v); ctx = null; return; } if (k === 'aLeave') { rideLeave(); ctx = null; return; }
  if (k === 'aDoor') { ctx.d.want = ctx.d.want ? 0 : 1; act('o', ctx.d.id, ctx.d.want); sfx('door'); }
  if (k === 'aUp' || k === 'aDown') { const l = house.ladder, up = k === 'aUp', zr = HZ - house.halfZ + .75; P.climb = { t: 0, a: up ? [l.x, 0, l.z - .25] : [l.x, house.roofY(zr), zr], b: up ? [l.x, house.roofY(zr), zr] : [l.x, 0, l.z - .5], up }; }
  if (k === 'aStove') { if (G.wood < 1) return ui.toast(T('noWood')); G.wood--; house.fire = Math.min(600, Math.max(0, house.fire) + 240); act('f'); relight(); sfx('door'); ui.dirty(); }
  if (k === 'aSleep') { ui.fade(() => { if (!net.guest && !W.clock) W.tod = 7.6; G.warm = 100; }); }
  if (k === 'aTea') { G.warm = Math.min(100, G.warm + 25); sfx('tea'); P.h.wave = .6; }
  if (k === 'aMove') { const d = ctx.d; startPlace(d.k, d); }
  if (k === 'aPlant') { const m = Math.floor(W.month); if (m < 3 || m > 8) return ui.toast(T('noPlant')); const b = BEDS[ctx.i]; b.s = .1; b.w = 0; G.planted = (G.planted || 0) + 1; sfx('shovel'); }
  if (k === 'aWater') { BEDS[ctx.i].w = 1; sfx('water'); for (let i = 0; i < 24; i++) puff(BEDS[ctx.i].x + (Math.random() - .5) * .8, 1, BEDS[ctx.i].z + (Math.random() - .5) * .8, 0, -.4, 0, .06, .8, .6, .8, 5); }
  if (k === 'aHarvest') { BEDS[ctx.i].s = 0; G.harv = (G.harv || 0) + 1; G.money += 1200; sfx('done'); }
  if (/Plant|Water|Harvest/.test(k)) { const b = BEDS[ctx.i]; act('g', ctx.i, b.s, b.w); drawGarden(); ui.dirty(); } ctx = null;
}
function startPlace(k, from) {
  const it = ITEMS[k]; if (!from && G.money < it.c) return ui.toast(T('nomoney')); if (it.snow && W.depth < .05) return ui.toast(T('needSnow')); cancelPlace(); const g = itemMesh(k); g.traverse(o => { if (o.isMesh) { o.material = MAT.ghostHi; o.castShadow = false; } }); scene.add(g); placing = { k, g, ry: from ? from.ry - P.yaw : Math.PI, from }; if (from) { removeDecor(from.id); act('x', from.id); } ui.place(true, !!from);
}
function cancelPlace(sell) { if (!placing) return; disposeGroup(placing.g); const f = placing.from; if (f && !sell) { const d = addDecor(f.k, f.x, f.y, f.z, f.ry); if (d) act('d', d.k, d.x, d.y, d.z, d.ry, d.id); } else if (f) G.money += ITEMS[f.k].c * .7 | 0; placing = null; ui.place(false); ui.dirty(); }
function confirmPlace() { if (!placing) return; const p = placing, it = ITEMS[p.k]; if (!p.from) { G.money -= it.c; if (it.snow) field.dig(p.x, p.z, 1.6, .3); } disposeGroup(p.g); placing = null; const d = addDecor(p.k, +p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2), +p.r.toFixed(3)); if (d) act('d', d.k, d.x, d.y, d.z, d.ry, d.id); sfx('thud'); ui.place(false); ui.dirty(); save(); }
const DUR = [.5, .62, .95, 1, .8, .7, .55];
function toolHit() {
  const fx = Math.sin(P.ry), fz = Math.cos(P.ry), t = G.tool; let v = 0;
  if (t === 1) { v = doShovel(P.x, P.z, P.x + fx * 1.05, P.z + fz * 1.05, P.roof ? 1 : 0, .78); }
  if (t === 2) { if (!house.roofField) return ui.toast(T('noRoof')); if (P.roof) return; const s = P.z > HZ ? 1 : -1, d = Math.abs(P.z - HZ) - house.halfZ; if (d > -.8 && d < 4 && Math.abs(P.x - HX) < house.W / 2 + 1) v = doRoofRake(clamp(P.x + fx * .3, HX - house.W / 2 - .4, HX + house.W / 2 + .4), s, .5); }
  if (v) { G.money += v * 400 * (t === 2 ? 1.5 : 1); ui.dirty(); }
  if (t === 4) { const q = nearTree(); if (q) { q.hp--; sfx('chop', q.x, q.z); for (let i = 0; i < 8; i++) puff(q.x - fx * .2, q.y + .8, q.z - fz * .2, (Math.random() - .5) * 2, 1 + Math.random(), (Math.random() - .5) * 2, .06, .6, 1, .55, 6); if (W.depth > .05) for (let i = 0; i < 14; i++) puff(q.x + (Math.random() - .5) * 2, q.y + 3 + Math.random() * 2, q.z + (Math.random() - .5) * 2, 0, -.5, 0, .3, 1.6, .7, 1, 1.5); if (q.hp <= 0) fellTree(q); } }
  if (t === 5) doLeaves(P.x + fx, P.z + fz, 1.2);
  if (t === 6) { if (W.depth < .03) return ui.toast(T('needSnow')); const c = Math.cos(P.pitch * .8); throwBall(P.x + fx * .4, P.y + 1.55, P.z + fz * .4, fx * 13 * c, 3.2 - Math.sin(P.pitch) * 11, fz * 13 * c); sfx('whoosh'); }
}
function nearTree() { let b = null, bd = 2; for (const t of W.trees) if (t.up) { const d = Math.hypot(t.x - P.x - Math.sin(P.ry) * .4, t.z - P.z - Math.cos(P.ry) * .4); if (d < bd) { bd = d; b = t; } } return b; }

function updatePlayer(dt) {
  const h = P.h; if (P.climb) { const c = P.climb; c.t += dt / 1.8; const t = clamp(c.t), a = c.a, b = c.b, hy = t < .8 === c.up || !c.up && t > .2 ? 1 : 0; const u = c.up ? clamp(t / .8) : clamp((t - .2) / .8), v = c.up ? clamp((t - .8) / .2) : clamp(t / .2); P.y = lerp(a[1], b[1], u); P.x = a[0]; P.z = c.up ? lerp(a[2], b[2], u * .22 + v * .78) : lerp(a[2], b[2], v * .78 + u * .22); P.ry = 0; h.g.position.set(P.x, P.y, P.z); h.g.rotation.y = 0; h.update(dt, 1.6, -1); if (c.t >= 1) { P.roof = c.up; P.climb = null; P.vy = 0; } return; }
  let mx = IN.s, mz = IN.f, ml = Math.hypot(mx, mz), sp = 0; if (ml > 1) { mx /= ml; mz /= ml; ml = 1; }
  if (ml > .08) {
    const dep = P.roof ? .15 : Math.max(0, field.at(P.x, P.z) < 0 ? W.depth * .7 : field.at(P.x, P.z)); sp = (IN.run ? 5.2 : 2.7) * ml * (1 - Math.min(.5, dep * .75)) * (G.warm < 15 ? .6 : 1); if (P.use >= 0) sp *= .35;
    const sy = Math.sin(P.yaw), cy = Math.cos(P.yaw), dx = sy * mz - cy * mx, dz = cy * mz + sy * mx; P.x += dx * sp * dt / ml * ml; P.z += dz * sp * dt; if (P.use < 0 || G.view === 1) P.ry = angLerp(P.ry, G.view === 1 ? P.yaw : Math.atan2(dx, dz), dt * 11);
    trample(P.x, P.z, dt); const foot = Math.floor(P.h.ph / Math.PI - .5); if (foot !== P.foot && P.ground) { P.foot = foot; sfx(stepKind(dep), P.x, P.z); if (dep > .06) for (let i = 0; i < 5; i++) puff(P.x, P.y + .1, P.z, (Math.random() - .5) * .8, .7, (Math.random() - .5) * .8, .1, .5, .8, 1, 4); }
  }
  if (P.use >= 0 || IN.use) if (G.view === 3 && ml < .08 || G.view === 1) P.ry = angLerp(P.ry, P.yaw, dt * 12);
  if (!P.roof || P.y < house.eave - .2) { const c = collide(P.x, P.z, P.y, .27); P.x = c[0]; P.z = c[1]; }
  const gy = surfaceY(P.x, P.z, P.y + (P.vy > 0 ? 0 : .1)); P.vy -= 13 * dt; P.y += P.vy * dt; if (P.y <= gy) { if (P.vy < -7) { sfx('thud'); if (W.depth > .1) { field.dig(P.x, P.z, .6, .25); for (let i = 0; i < 30; i++) puff(P.x, gy + .1, P.z, (Math.random() - .5) * 3, 1 + Math.random() * 2, (Math.random() - .5) * 3, .25, 1, .9, 1, 5); } } P.y = P.y < gy - .02 ? lerp(P.y, gy, clamp(dt * 14)) : gy; if (gy - P.y > .5) P.y = gy; P.vy = 0; P.ground = true; } else P.ground = P.y - gy < .06;
  P.roof = house.roofField && P.y > house.eave && Math.abs(P.x - HX) < house.W / 2 + OVX && Math.abs(P.z - HZ) < house.halfZ; if (P.roof && Math.abs(house.roofY(P.z) - P.y) > 1.2 && P.y < house.roofY(P.z)) P.roof = false;
  // asbob
  let pc = null; if (G.tool === 3 && house.stage < 7) pc = house.nearest(P.x + Math.sin(P.ry) * .8, P.z + Math.cos(P.ry) * .8, 4); house.highlight(pc);
  if (IN.use && P.use < 0 && !placing) { if (G.tool === 0) { if (!IN.used) { IN.used = true; doCtx(); } } else if (G.tool === 3 && !pc) { } else { if (G.tool === 3 && house.stage === 0 && !house.built.size && !siteClear()) { if (!IN.used) ui.toast(T('needClear')); IN.used = true; } else if (G.tool === 3 && G.money < COST[pc.stage]) { if (!IN.used) ui.toast(T('nomoney')); IN.used = true; } else { P.use = 0; P.hit = 0; P.pc = pc; } } }
  if (!IN.use) IN.used = false;
  if (P.use >= 0) { const o = P.use; P.use += dt / DUR[G.tool]; if (G.tool === 3) { const q = o * 3 | 0; if ((P.use * 3 | 0) !== q) { sfx('hammer', P.x, P.z); if (P.pc) puff(P.pc.x, P.y + 1, P.pc.z, 0, .4, 0, .2, .5, .3, .7); } if (P.pc && P.use < 1) ui.prog(P.use); if (!IN.use) { P.use = -1; ui.prog(0); } } else if (o < .45 && P.use >= .45) toolHit(); if (P.use >= 1) { P.use = -1; ui.prog(0); if (G.tool === 3 && P.pc && !house.built.has(P.pc.id)) buildPiece(P.pc.id); } }
  P.spd = sp; h.setTool(placing ? 0 : G.tool); h.look = G.view === 1 ? 0 : clamp(P.pitch * .4, -.4, .4); h.g.position.set(P.x, P.y, P.z); h.g.rotation.y = P.ry; h.update(dt, sp, P.use); h.j.head.visible = G.view === 3;
  // issiqlik
  const ins = house.uHRin = U.uHR.value.w > .5 && inFoot(P.x, P.z, -.4) && P.y < house.eave - 1, nf = lampPool.some(l => l.color.g < .35 && l.intensity > 2 && l.position.distanceTo(h.g.position) < 3.5); const env = ins ? W.temp + 6 + (house.fire > 0 ? 20 : 0) : W.temp - U.uWind.value * 3; let dw = env > 14 || nf ? 3 : env < 8 ? -(8 - env) * .022 * (sp > 3 || P.use >= 0 ? .35 : 1) : .3; const ow = G.warm; G.warm = clamp(G.warm + dw * dt, 0, 100); if (ow >= 15 && G.warm < 15) ui.toast(T('tired'));
}
const CAM = { d: 3.4 };
function updateCamera(dt) {
  if (RIDE) return rideCamera(dt);
  const cy = Math.cos(P.pitch), sy = Math.sin(P.pitch), fx = Math.sin(P.yaw) * cy, fz = Math.cos(P.yaw) * cy, fy = -sy; if (G.view === 1) { const b = P.ground && P.spd > .3 ? Math.sin(P.h.ph * 2) * .025 : 0; camera.position.set(P.x + Math.sin(P.yaw) * .13, P.y + 1.64 + b, P.z + Math.cos(P.yaw) * .13); camera.lookAt(camera.position.x + fx, camera.position.y + fy, camera.position.z + fz); return; }
  const ins = U.uHR.value.w > .5 && inFoot(P.x, P.z, -.3) && P.y < house.eave - 1, ox = -Math.cos(P.yaw) * (ins ? .25 : .42), oz = Math.sin(P.yaw) * (ins ? .25 : .42), hx = P.x + ox, hy = P.y + 1.62, hz = P.z + oz, D = ins ? 2.4 : 3.6; let d = .3;
  for (; d < D; d += .12) { const x = hx - fx * d, y = hy - fy * d, z = hz - fz * d; if (y < surfaceY(x, z, y) + .18) break; if (ins && (Math.abs(x - HX) > house.W / 2 - .28 || Math.abs(z - HZ) > house.D / 2 - .28 || y > house.eave - .15)) break; let hit = false; for (const c of house.cols) if (y < c.y1 && Math.abs(x - c.x) < c.hx + .14 && Math.abs(z - c.z) < c.hz + .14) { hit = true; break; } if (!ins && !hit && U.uHR.value.w > .5 && Math.abs(x - HX) < house.W / 2 + .3 && Math.abs(z - HZ) < house.D / 2 + .3 && y < house.roofY(z) + .2 && y > FLOOR) hit = true; if (hit) break; }
  d = Math.max(.35, d - .12); CAM.d = d < CAM.d ? lerp(CAM.d, d, clamp(dt * 18)) : lerp(CAM.d, d, clamp(dt * 4)); camera.position.set(hx - fx * CAM.d, hy - fy * CAM.d, hz - fz * CAM.d); camera.lookAt(hx + fx * 4, hy + fy * 4, hz + fz * 4); P.h.g.visible = CAM.d > .6;
}
function updatePlacing() { if (!placing) return; const p = placing, R = ITEMS[p.k].r, far = 1.5 + (Array.isArray(R) ? Math.max(...R) : R); p.x = clamp(P.x + Math.sin(P.yaw) * far, -23.5, 23.5); p.z = clamp(P.z + Math.cos(P.yaw) * far, -23.5, 23.5); p.y = surfaceY(p.x, p.z, P.y + .4); if (!inFoot(p.x, p.z, 0)) p.y = Math.min(p.y, terrainH(p.x, p.z) + .02) + (p.y > house.eave ? 99 : 0); if (p.y > 50) p.y = surfaceY(p.x, p.z, P.y); p.r = P.yaw + p.ry; p.g.position.set(p.x, p.y, p.z); p.g.rotation.y = p.r; }

// --- Vazifalar
function tasks() {
  const L = [], s = seasonOf(W.month), add = (k, v, g, r, fmt) => L.push({ k, v, g, r, fmt }); const winter = W.depth > .04 || field.mesh.visible && s === 0;
  if (house.stage < 7) { if (house.stage === 0 && !house.built.size && field.mesh.visible) add('kClear', Math.min(1, field.stat(HX - house.W / 2 - .2, HX + house.W / 2 + .2, HZ - house.D / 2 - .2, HZ + house.D / 2 + .2, .08).clear / .82), 1, 3000, '%'); add('kBuild', house.built.size, house.pieces.length, 10000); }
  if (winter) add('kPath', Math.min(1, field.stat(house.doorX - 1, house.doorX + 1, HZ + house.D / 2 + 2.4, 18, .08).clear / .9), 1, 4000, '%');
  if (house.stage >= 7) { if (winter && house.roofField) add('kRoof', Math.min(1, house.roofField.stat(-99, 99, -99, 99, .06).clear / .88), 1, 6000, '%'); if (s === 0) { add('kStove', house.fire > 0 ? 1 : 0, 1, 1000); add('kSnowman', Math.min(1, decor.filter(d => d.k === 'snowman').length), 1, 2500); } add('kDecor', Math.min(6, decor.length), 6, 5000); }
  if (s === 1 || s === 2) add('kPlant', Math.min(8, BEDS.filter(b => b.s > 0).length + (G.harv || 0)), 8, 3000); if (s === 2) add('kHarvest', Math.min(8, G.harv || 0), 8, 5000); if (s === 3) { add('kLeaves', Math.max(0, (G.lmax || 1) - W.leavesOn), G.lmax || 1, 4000); add('kWood', Math.min(20, G.wood), 20, 4000); } return L;
}
function checkTasks() { const key = seasonOf(W.month) + ''; if (key !== G.seasonKey) { G.seasonKey = key; G.done = {}; G.armed = {}; G.harv = 0; } for (const t of tasks()) { const q = t.v / t.g; if (q < .55) { G.armed[t.k] = 1; if (/Path|Roof|Stove/.test(t.k) && q < .4) delete G.done[t.k]; } if (q >= 1 && G.armed[t.k] && !G.done[t.k]) { G.done[t.k] = 1; G.armed[t.k] = 0; G.money += t.r; ui.toast(T('reward') + ': ' + T(t.k) + ' +' + money(t.r)); sfx('done'); } } }
const money = v => Math.round(v).toString().replace(/\B(?=(\d{3})+$)/g, ' ') + ['ming', ' тыс.', 'K'][LANG].replace(/^m/, ' m') + ' ' + T('sum');

// --- Saqlash
function saveData() { return { v: 1, ts: Date.now(), plan: house.plan, built: house.code(), style: house.style, decor: decor.map(d => [d.k, d.x, d.y, d.z, d.ry, d.id]), money: Math.round(G.money), wood: G.wood, w: [W.month, W.tod, W.mode, W.clock, W.force, W.depth, W.want], field: field.save(), roof: house.roofField ? house.roofField.save() : '', beds: BEDS.map(b => [b.s, b.w]), p: [P.x, P.z], fire: house.fire, done: G.done, armed: G.armed, sk: G.seasonKey, harv: G.harv || 0, jobs: NPCS.map(n => n.job), ...saveMore() }; }
function save() { if (!G.started) return; try { const j = JSON.stringify(saveData()); localStorage.setItem(SAVE, j); cloudSave(j); } catch (e) { } }
function clearWorld() { while (decor.length) removeDecor(decor[0].id); if (house) house.destroy(); field.d.fill(0); BEDS.forEach(b => { b.s = b.w = 0; }); }
function applySave(s, remote) {
  if (!s || s.v !== 1 || !PLANS[s.plan]) return false; cancelPlace(); clearWorld(); const w = Array.isArray(s.w) ? s.w : []; W.month = num(w[0], 0, 12, 11.5); W.tod = num(w[1], 0, 24, 10); if (!remote) { W.mode = ['real', 'fast', 'hold'].includes(w[2]) ? w[2] : 'real'; W.clock = !!w[3]; W.force = num(w[4], -1, 3, -1) | 0; } W.depth = num(w[5], 0, 1); W.want = num(w[6], 0, 3) | 0;
  house = new House(s.plan, String(s.built || ''), cleanStyle(s.style || {})); coverNow(); field.load(String(s.field)); if (house.roofField && s.roof) house.roofField.load(String(s.roof)); if (Array.isArray(s.decor)) s.decor.slice(0, 150).forEach(d => Array.isArray(d) && addDecor(String(d[0]), num(d[1], -80, 80), num(d[2], -5, 20), num(d[3], -80, 80), num(d[4], -100, 100), String(d[5] || '').slice(0, 12)));
  if (Array.isArray(s.beds)) s.beds.slice(0, 8).forEach((b, i) => { BEDS[i].s = num(b[0], 0, 1); BEDS[i].w = b[1] ? 1 : 0; }); drawGarden(); house.fire = num(s.fire, 0, 900); if (!remote) { G.money = num(s.money, -1e9, 1e9, 60000); G.wood = num(s.wood, 0, 9999); if (Array.isArray(s.p)) { P.x = num(s.p[0], -1e5, 1e5); P.z = num(s.p[1], -1e5, 1e5); } G.done = s.done || {}; G.armed = s.armed || {}; G.seasonKey = s.sk || ''; G.harv = num(s.harv, 0, 999); if (Array.isArray(s.jobs)) NPCS.forEach((n, i) => { if (JOBS.includes(s.jobs[i])) n.job = s.jobs[i]; }); } else { P.x = 1 + Math.random() * 2; P.z = 15; }
  if (!remote) loadMore(s); P.y = Math.max(1, surfaceY(P.x, P.z, 400)); P.roof = false; P.climb = null; NPCS.forEach(n => { n.task = 'idle'; n.piece = null; n.use = -1; }); seedLeaves(); applySeason(); relight(); return true;
}
function loadGame(d) { try { return applySave(d || JSON.parse(localStorage.getItem(SAVE)), false); } catch (e) { return false; } }
function newGame(plan) { clearWorld(); loadMore({}); W.mode = 'real'; W.clock = false; W.force = -1; const n = new Date(); W.month = n.getMonth() + (n.getDate() - .5) / 31; W.tod = 10.2; const cold = mlerp(TEMPS, W.month) < 1.5; W.want = cold ? 2 : 0; W.cloud = cold ? .8 : .1; W.prec = cold ? .4 : 0; W.nextW = 90; house = new House(plan); setDepth(mlerp(DEPTH, W.month)); Object.assign(G, { money: [48000, 62000, 86000][plan], wood: 3, warm: 100, done: {}, armed: {}, seasonKey: '', harv: 0, tool: 1 }); Object.assign(P, { x: house.doorX + 1, y: 0, z: 15, ry: Math.PI, yaw: Math.PI, pitch: .16, roof: false, climb: null }); NPCS.forEach((q, i) => { q.x = 3 + i * 1.3; q.z = 13; q.job = 'auto'; q.task = 'idle'; q.piece = null; q.use = -1; }); seedLeaves(); applySeason(); relight(); drawGarden(); }
function setMonth(m) { W.month = m + .5; if (W.mode === 'real') W.mode = 'hold'; setDepth(DEPTH[m]); if (W.force < 0) { W.nextW = 5; } W.temp = TEMPS[m]; seedLeaves(); applySeason(); NPCS.forEach(n => n.h.dress()); P.h.dress(); decor.filter(d => ITEMS[d.k].season).forEach(d => { disposeGroup(d.g); d.g = itemMesh(d.k); d.g.position.set(d.x, d.y, d.z); d.g.rotation.y = d.ry; scene.add(d.g); }); envKey = ''; envT = 0; }
function seedLeaves() { const m = W.month, k = m > 8.6 && m < 11.2 ? sstep(8.6, 10.2, m) : 0; groundLeaves.forEach((l, i) => l.on = hash2(i, 5) < k * .85); drawLeaves(); G.lmax = W.leavesOn; }

// --- Ovoz (hammasi sintez)
let AC = null, master, noiseB, windG, fireG;
function audioInit() { if (AC || !G.sound) return; try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } master = AC.createGain(); master.gain.value = .5; master.connect(AC.destination); noiseB = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); const d = noiseB.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const loop = (f, q) => { const s = AC.createBufferSource(); s.buffer = noiseB; s.loop = true; const b = AC.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const g = AC.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(master); s.start(); g.f = b; return g; }; windG = loop(320, .7); fireG = loop(1400, .5); loadSounds(); }
// Haqiqiy yozib olingan ovozlar (snd/list.js). Topilmasa sintez ishlaydi.
const SB = {}, SL = {}, SVOL = { step: .75, stepw: .6, stepg: .5, stepgr: .55, shovel: .8, hammer: .7, chop: .9, crack: 1, thud: .8, door: .6, splat: .6, whoosh: .4, rustle: .5, water: .6, tea: .6 };
async function loadSounds() { if (!window.SOUNDS) return; await Promise.all(Object.entries(window.SOUNDS).map(async ([k, fs]) => { try { const L = await Promise.all((k[0] === '@' ? fs.slice(0, 1) : fs).map(async f => AC.decodeAudioData(await (await fetch(f)).arrayBuffer()))); if (k[0] === '@') { const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = L[0]; s.loop = true; s.loopStart = .2; s.loopEnd = .2 + fs[1]; g.gain.value = 0; s.connect(g).connect(master); s.start(); g.src = s; SL[k.slice(1)] = g; } else SB[k] = L; } catch (e) { } })); }
function playReal(k, vol) { const L = SB[k]; if (!L) return false; let i = Math.random() * L.length | 0; if (L.length > 1 && i === L.last) i = (i + 1) % L.length; L.last = i; const s = AC.createBufferSource(), g = AC.createGain(); s.buffer = L[i]; s.playbackRate.value = .94 + Math.random() * .12; g.gain.value = (SVOL[k] || .7) * vol * (.85 + Math.random() * .3); s.connect(g).connect(master); s.start(); return true; }
function sfx(k, x, z) {
  if (!AC || !G.sound) return; let vol = 1; if (x !== undefined) vol = 1 / (1 + Math.hypot(x - P.x, z - P.z) * .22); if (vol < .08) return; if (playReal(k, vol)) return; if (k === 'stepg' || k === 'stepgr') k = 'stepw'; const t = AC.currentTime;
  const N = (f, q, dur, g, at = 0, type = 'bandpass', f2) => { const s = AC.createBufferSource(); s.buffer = noiseB; const b = AC.createBiquadFilter(); b.type = type; b.frequency.setValueAtTime(f, t + at); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + at + dur); b.Q.value = q; const a = AC.createGain(); a.gain.setValueAtTime(0, t + at); a.gain.linearRampToValueAtTime(g * vol, t + at + .008); a.gain.exponentialRampToValueAtTime(.0008, t + at + dur); s.connect(b).connect(a).connect(master); s.start(t + at, Math.random() * 1.5, dur + .05); };
  const O = (f, dur, g, at = 0, type = 'sine', f2) => { const o = AC.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t + at); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + at + dur); const a = AC.createGain(); a.gain.setValueAtTime(g * vol, t + at); a.gain.exponentialRampToValueAtTime(.0008, t + at + dur); o.connect(a).connect(master); o.start(t + at); o.stop(t + at + dur + .02); };
  ({ step: () => { for (let i = 0; i < 4; i++) N(2200 + Math.random() * 1600, 1.4, .045, .16, i * .03); }, stepw: () => { N(260, 1, .08, .3); O(95, .07, .15); }, shovel: () => { N(1700, .8, .28, .35, 0, 'bandpass', 700); N(3500, .7, .2, .12, .16); }, hammer: () => { O(230, .09, .5, 0, 'triangle', 140); N(2600, 2, .05, .4); }, chop: () => { O(150, .12, .6, 0, 'triangle', 80); N(1200, 1, .09, .5); }, crack: () => { for (let i = 0; i < 8; i++) N(900 + Math.random() * 900, 3, .07, .5, i * .13 * Math.random()); }, thud: () => { O(70, .3, .7, 0, 'sine', 36); N(300, .6, .25, .4); }, door: () => { O(180, .25, .06, 0, 'sawtooth', 240); N(500, 1, .08, .25, .2); }, splat: () => N(1900, .7, .14, .5), whoosh: () => N(700, .8, .2, .2, 0, 'bandpass', 1700), rustle: () => { N(4200, .7, .25, .22); }, water: () => { N(1500, .6, .7, .25, 0, 'bandpass', 2600); }, tea: () => { O(900, .3, .06); O(1250, .3, .05, .08); }, done: () => [523, 659, 784, 1046].forEach((f, i) => O(f, .5, .13, i * .09, 'triangle')), bird: () => { const f = 2500 + Math.random() * 1500; for (let i = 0; i < 4; i++) O(f, .08, .035, i * .13, 'sine', f * 1.35); } }[k] || (() => { }))();
}
function updateSound(dt) { if (!AC) return; const ins = house.uHRin; windG.gain.value = G.sound ? (.025 + U.uWind.value * .11 + (rain.visible ? W.prec * .25 : 0)) * (ins ? .3 : 1) : 0; windG.f.frequency.value = (rain.visible ? 1300 : 300) + Math.sin(U.uTime.value * .5) * 90 + Math.sin(U.uTime.value * 1.3) * 50; const fd = Math.hypot(P.x - house.stove.x, P.z - house.stove.z); const fv = G.sound && house.fire > 0 && fd < 7 ? 1 - fd / 7 : 0; fireG.gain.value = SL.fire ? 0 : fv * (.02 + Math.random() * .05); if (SL.fire) SL.fire.gain.value = fv * .8; if (SL.wind) { SL.wind.gain.value = windG.gain.value * 5; if (!rain.visible) windG.gain.value *= .15; } const calm = G.sound && W.prec < .1 && !ins ? 1 : 0; if (SL.birds) SL.birds.gain.value = lerp(SL.birds.gain.value, calm * (W.temp > 9 && W.night < .3 ? .35 : 0), .02); if (SL.night) SL.night.gain.value = lerp(SL.night.gain.value, calm * (W.temp > 13 && W.night > .6 ? .3 : 0), .02); rideSound(dt); if (!SL.birds && W.temp > 9 && W.night < .4 && W.prec < .1 && Math.random() < dt * .22) sfx('bird'); }

// --- Boshlash
let last = 0, slow = 0, fast = 0, prScale = 1, frames = 0, t10 = 0, t1 = 0, chimT = 0, intro = 0;
function resize() { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio || 1, [1.5, 2, 3][QUAL]) * prScale); renderer.setSize(w, h); camera.aspect = w / h; camera.fov = w < h ? 72 : 60; camera.updateProjectionMatrix(); precip.material.uniforms.uPx.value = renderer.domElement.height * .9; }
function setQual(q) { QUAL = q; prScale = 1; sun.shadow.mapSize.setScalar([1024, 2048, 4096][q]); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } makeGrass(); makePrecip(); resize(); updateGrass(P.x, P.z, true); try { localStorage.setItem('qh-q', q); } catch (e) { } }
async function init(prog) {
  const nap = f => new Promise(r => { prog(f); setTimeout(r, 16); }); renderer = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, powerPreference: 'high-performance' }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
  scene = new THREE.Scene(); scene.fog = new THREE.FogExp2(0xffffff, .001); camera = new THREE.PerspectiveCamera(60, 1, .12, 14000); let q = null; try { q = localStorage.getItem('qh-q'); } catch (e) { } QUAL = q !== null ? +q : 1;
  await nap(.05); makeTextures(); await nap(.35); makeMaterials(); await Promise.all([loadPhotos(), loadHumans()]); makeSky(); makeLights(); await nap(.45); makeTerrain(); await nap(.6); field = new SnowField(-FIELD, -FIELD, 140, 140, .3, terrainH); makeTrees(); makeOpen(); await nap(.75); makeVillage(); makePlaces(); await nap(.85);
  house = new House(1, '1'.repeat(200), { ext: 'brick', garland: true }); makeLeaves(); makeGarden(); setQual(QUAL); const now = new Date(); W.month = now.getMonth() + (now.getDate() - .5) / 31; setDepth(mlerp(DEPTH, W.month)); W.temp = mlerp(TEMPS, W.month); seedLeaves(); P.h = mkHuman({ m: 'm1', coat: '#b3282d', shirt: '#d9dde2', scarf: '#f3efe6', hat: '#2a2e35', hair: '#1c130d', skin: '#e8b792', off: 0 }); makeNPCs(); await nap(.92);
  [['xtree', 4.2, 4.6, 0], ['snowman', -4, 5.4, .3], ['bench', 7.2, 3.6, 0], ['lantern', 2.4, 7.5, 0], ['gifts', 5.2, 5.4, 0]].forEach(([k, x, z, r]) => { if (k !== 'snowman' || W.depth > .05) addDecor(k, x, terrainH(x, z), z, r); }); W.tod = 16.7; W.cloud = .3; W.want = W.temp < 1.5 ? 2 : 0; W.prec = W.want ? .3 : 0; relight(); addEventListener('resize', resize); await nap(1); requestAnimationFrame(loop);
}
async function loadPhotos() { // tex/list.js bo'lsa, haqiqiy foto-teksturalar protsedurali o'rnini egallaydi
  if (!window.PHOTOS) return; const L = new THREE.TextureLoader(); await Promise.all(Object.entries(window.PHOTOS).flatMap(([k, o]) => ['d', 'n'].filter(c => o[c]).map(c => new Promise(r => L.load(o[c], t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 16; if (c === 'd') t.colorSpace = THREE.SRGBColorSpace; if (o.s) t.repeat.set(o.s, o.s); if (MAT[k]) MAT[k][c === 'd' ? 'map' : 'normalMap'] = t; if (TX[k]) TX[k][c] = t; if (U['uT' + k]) U['uT' + k].value = t; r(); }, undefined, () => r())))));
}
function step(dt) {
  U.uTime.value += dt; updateWeather(dt); const st = G.started; if (st) { if (RIDE) updateRide(dt); else updatePlayer(dt); updateRides(dt); updatePlacing(); } else { intro += dt * .05; const w = innerWidth / innerHeight; P.h.g.visible = false; const a = .5 + Math.sin(intro) * .32, R = w < 1 ? 19 : 14.5; camera.position.set(Math.sin(a) * R, 2.7, HZ + 2 + Math.cos(a) * R); camera.lookAt(w < 1 ? 1 : -2.5, w < 1 ? .2 : 2.1, HZ + 1); }
  for (const n of NPCS) if (st && !net.guest) { n.h.g.visible = true; updateNPC(n, dt); } else { n.h.g.visible = !net.guest; if (!st) { n.h.g.position.set([-2.2, 1.7, 6.2][n.i], surfaceY([-2.2, 1.7, 6.2][n.i], [5.4, 6.4, 2.9][n.i], 0), [5.4, 6.4, 2.9][n.i]); n.h.g.rotation.y = [.4, -.5, .2][n.i]; n.h.setTool([1, 0, 0][n.i]); n.h.update(dt, 0, n.i ? -1 : (U.uTime.value * .8) % 1); } }
  updateGego(dt); updatePeers(dt); netTick(dt); updateWar(dt); updateFx(dt); house.update(dt); updatePuffs(dt); field.update(); if (house.roofField) house.roofField.update();
  chimT -= dt; if (chimT < 0 && W.temp < 10) { chimT = .22; const c = chimneys[Math.random() * chimneys.length | 0]; puff(c.x, c.y, c.z, .4 * U.uWind.value, .9, .1, .5, 7, .3, .8, -.02, .6); if (!st) puff(house.chim.x, house.chim.y, house.chim.z, .3, .8, .05, .4, 5, .3, .8, -.02, .5); }
  if (st) updateCamera(dt); updateMark(); const gc = st ? P : { x: 1, z: 5 }; updateOpen(camera.position.x, camera.position.z, camera.position.y - Math.max(0, terrainH(camera.position.x, camera.position.z))); updateGrass(gc.x, gc.z, false); updateSky(dt, st ? P : { x: 0, z: 0 }); updateLamps(st ? P : { x: 1, z: 2 }); precip.material.uniforms.uCam.value.copy(camera.position); rain.material.uniforms.uCam.value.copy(camera.position); updateSound(dt);
  t10 += dt; t1 += dt; if (t10 > .12) { t10 = 0; ctx = st ? findCtx() : null; if (st) ui.hud(); } if (t1 > 1) { t1 = 0; if (st) { checkTasks(); for (const b of BEDS) if (b.s > 0) { if (b.w && b.s < 1) { b.s = Math.min(1, b.s + (W.mode === 'fast' ? .02 : .012)); if (Math.random() < .02) b.w = 0; } if (W.temp < -1) b.s = 0; } drawGarden(); if (house.fire <= 0 && house._f) { house._f = 0; relight(); } if (house.fire > 0 && !house._f) { house._f = 1; relight(); } if (W.mode === 'fast') { const k = sstep(8.6, 10.2, W.month) * (W.month < 11.2 ? .85 : 0); let ch = 0; groundLeaves.forEach((l, i) => { if (!l.on && k && hash2(i, 5) < k && Math.random() < .02) { l.on = true; ch = 1; } else if (l.on && !k) { l.on = false; ch = 1; } }); if (ch) { drawLeaves(); G.lmax = Math.max(G.lmax, W.leavesOn); } } for (const n of NPCS) n.h.dress(); P.h.dress(); const rf = house.roofField; if (rf && rf.stat(-99, 99, -99, 99).avg > .62 && !G.hv) { G.hv = 1; ui.toast(T('heavy')); } else if (rf && rf.stat(-99, 99, -99, 99).avg < .4) G.hv = 0; } if (++frames % 8 === 0) save(); }
}
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - last) / 1000; last = t; if (document.hidden) return; const dt = Math.min(.05, raw || .016); step(dt); renderer.render(scene, camera);
  if (raw < .5) { if (raw > .036) slow++; else if (slow > 0) slow -= .5; if (slow > 110 && prScale > .7) { slow = 0; prScale *= .9; resize(); } }
}
