// Rivojlanish davrlari, ferma daromadi, davlatlar va urush
Object.assign(L10N, {
  tech: ["Rivojlanish", "Развитие", "Progress"], age: ["Davr", "Эпоха", "Age"], research: ["O‘rganish", "Изучить", "Research"], done2: ["O‘rganildi", "Изучено", "Done"], needPrev: ["Avval oldingisini o‘rganing", "Сначала предыдущее", "Research the previous one first"],
  q_farm: ["Ferma", "Ферма", "Farm"], qd_farm: ["Tovuq va mollar: har daqiqa daromad", "Куры и скот: доход каждую минуту", "Hens and cattle: income every minute"],
  q_car: ["G‘ildirak va motor", "Колесо и мотор", "Wheel and engine"], qd_car: ["Mashina sotib olish mumkin bo‘ladi", "Можно купить машину", "Unlocks the car"],
  q_boat: ["Kemasozlik", "Судостроение", "Shipbuilding"], qd_boat: ["Qayiq va kema", "Лодка и корабль", "Boat and ship"],
  q_tank: ["Temir va qurol", "Сталь и оружие", "Steel and weapons"], qd_tank: ["Tank", "Танк", "Tank"],
  q_heli: ["Aviatsiya", "Авиация", "Aviation"], qd_heli: ["Jangovar vertolyot", "Боевой вертолёт", "Attack helicopter"],
  q_plane: ["Reaktiv davr", "Реактивная эра", "Jet age"], qd_plane: ["Samolyot", "Самолёт", "Airplane"],
  ages: ["Qishloq davri|Sanoat davri|Temir davri|Zamonaviy davr", "Деревенская эпоха|Промышленная эпоха|Стальная эпоха|Современная эпоха", "Village age|Industrial age|Steel age|Modern age"],
  capital: ["Poytaxtni egalladingiz", "Вы захватили столицу", "You captured the capital"], enemy: ["Dushman", "Противник", "Enemy"], mine: ["Sizning davlatingiz", "Ваше государство", "Your state"], hp: ["Sog‘liq", "Здоровье", "Health"], died: ["Yaralandingiz. Uyga qaytarildingiz", "Вы ранены. Вас вернули домой", "You were wounded and taken home"], income: ["Daromad", "Доход", "Income"], attack: ["Hujum uchun tank, vertolyot yoki samolyot bilan boring", "Атакуйте на танке, вертолёте или самолёте", "Attack with a tank, helicopter or plane"], need: ["kerak", "нужно", "needed"]
});
const TECH = [['farm', 30000, 2, 0], ['car', 40000, 4, 0], ['boat', 60000, 8, 1], ['tank', 180000, 15, 2], ['heli', 260000, 20, 2], ['plane', 320000, 25, 3]];
const techFor = k => ({ car: 'car', gheli: 'heli', boat: 'boat', ship: 'boat', tank: 'tank', heli: 'heli', plane: 'plane' })[k] || null;
const hasTech = t => !!(G.tech && G.tech.includes(t));
const ageOf = () => { const t = G.tech || []; return t.includes('plane') ? 3 : t.includes('tank') || t.includes('heli') ? 2 : t.includes('car') || t.includes('boat') ? 1 : 0; };
PANELS.tech = (b, row) => {
  G.tech = G.tech || []; G.nat = G.nat || {}; b.append(el('h3', { textContent: T('age') + ': ' + T('ages').split('|')[ageOf()] })); b.append(el('p', { className: 'help', textContent: T('income') + ': ' + money(incomeRate()) + ' / min' }));
  TECH.forEach(([k, c, w, a], i) => { const have = hasTech(k), prev = i === 0 || hasTech(TECH[i - 1][0]), can = !have && prev && G.money >= c && G.wood >= w;
    b.append(el('div', { className: 'cardrow' }, el('div', {}, el('b', { textContent: T('q_' + k) }), el('p', { textContent: T('qd_' + k) + (have ? '' : ' · ' + money(c) + ' · ' + T('firewood') + ' ' + w) })), el('button', { type: 'button', className: 'opt' + (can ? ' on' : ''), disabled: !can, textContent: T(have ? 'done2' : prev ? 'research' : 'needPrev'), on: { click: () => { G.money -= c; G.wood -= w; G.tech.push(k); sfx('done'); if (k === 'farm') buildFarm(); save(); ui.panel('tech', true); } } }))); });
};
const incomeRate = () => (hasTech('farm') ? 3000 : 0) + Object.keys(G.nat || {}).reduce((s, id) => s + 4000 * (G.nat[id] || 1), 0);
let farmG = null, farmT = 0;
function buildFarm() { // hovlining orqa burchagida to'siq, tovuqlar va mollar
  if (farmG) { disposeGroup(farmG); farmG = null; } if (!hasTech('farm')) return; const b = new Builder(), R = rng(5), x0 = -14, z0 = -12;
  for (let i = 0; i <= 12; i++) for (const [x, z] of [[x0 - 3 + i * .5, z0 - 3], [x0 - 3 + i * .5, z0 + 3], [x0 - 3, z0 - 3 + i * .5], [x0 + 3, z0 - 3 + i * .5]]) b.box('wood', '#8a6b45', .08, .9, .08, x, .45, z);
  for (const y of [.35, .72]) { b.box('wood', '#9a7a52', 6, .07, .05, x0, y, z0 - 3); b.box('wood', '#9a7a52', 6, .07, .05, x0, y, z0 + 3); b.box('wood', '#9a7a52', .05, .07, 6, x0 - 3, y, z0); b.box('wood', '#9a7a52', .05, .07, 6, x0 + 3, y, z0); }
  for (let i = 0; i < 6; i++) { const x = x0 - 2 + R() * 4, z = z0 - 2 + R() * 4, c = i % 2 ? '#f4efe6' : '#8a5a2e'; b.sph('cloth', c, .17, x, .3, z, 1, .9, 1.3); b.sph('cloth', c, .09, x, .52, z + .18); b.sph('plain', '#d23a2a', .04, x, .62, z + .18); b.box('plain', '#e8a11d', .05, .04, .08, x, .5, z + .29); for (const s of [-.06, .06]) b.box('plain', '#e8a11d', .02, .18, .02, x + s, .1, z); }
  for (let i = 0; i < 2; i++) { const x = x0 - 1 + i * 2, z = z0 + .5 - i, c = i ? '#efe9df' : '#6b4327'; b.rbox('cloth', c, .65, .7, 1.45, x, 1, z, .25); b.rbox('cloth', c, .4, .45, .55, x, 1.35, z + .95, .15); for (const sx of [-.22, .22]) for (const sz of [-.55, .55]) b.box('cloth', c, .15, .7, .15, x + sx, .35, z + sz); b.sph('plain', '#222', .04, x - .15, 1.45, z + 1.2); b.sph('plain', '#222', .04, x + .15, 1.45, z + 1.2); }
  farmG = b.build(); farmG.position.y = terrainH(x0, z0) - .05; scene.add(farmG);
}
// --- Dushman davlatlar
const NAT = new Map(); let warT = 0, eshots = [];
function natGroup(s) { // poytaxt: qal'a, uylar, minoralar, bayroq; dushman bo'linmalari
  const own = G.nat && G.nat[s.id], b = new Builder(), R = rng((s.x * 7 + s.z) | 0), col = own ? '#c8281e' : '#2c3e66', y = s.y;
  b.box('conc', '#b7b1a3', 26, 6, 18, 0, y + 3, 0); for (const [x, z] of [[-13, -9], [13, -9], [-13, 9], [13, 9]]) { b.cyl('conc', '#a9a294', 3.2, 3.6, 11, x, y + 5.5, z, 16); b.lathe('roof', own ? '#a3281c' : '#27405e', [[3.8, 0], [.1, 4]], x, y + 11, z); }
  b.box('nwin', '#fff', 14, 1.4, .2, 0, y + 3.5, 9.05); b.box('wood', '#3b2b1f', 4, 4, .3, 0, y + 2, 9.1); b.cyl('metal', '#ddd', .18, .22, 14, 0, y + 13, 0, 8); b.box('plain', col, 6, 3.4, .12, 3.1, y + 18, 0);
  for (let i = 0; i < 14; i++) { const a = i / 14 * 6.283 + .2, r = 46 + R() * 28, x = Math.sin(a) * r, z = Math.cos(a) * r, w = 6 + R() * 4; b.box('plaster', ['#f1e9db', '#e8d6b8', '#dfe6ea'][i % 3], w, 3.4, 5, x, y + 1.7, z, a); b.box('roof', ['#7d2b22', '#3f4a52', '#2f5a44'][i % 3], w + .6, .4, 6, x, y + 3.6, z, a); b.box('nwin', '#fff', 1.2, 1.1, .1, x - Math.sin(a) * 2.55, y + 1.8, z - Math.cos(a) * 2.55, a); }
  const g = b.build(); g.position.set(s.x - ORG, 0, s.z); scene.add(g); const units = [];
  if (!own) { const n = 3 + Math.min(6, s.pw); for (let i = 0; i < n; i++) { const a = i / n * 6.283, r = 32 + R() * 8, m = rideModel('tank', '#7a3a2a'); m.position.set(s.x - ORG + Math.sin(a) * r, y, s.z + Math.cos(a) * r); scene.add(m); units.push({ m, x: s.x + Math.sin(a) * r, z: s.z + Math.cos(a) * r, y, hp: 100, r: 4, cd: 2 + R() * 3, tank: 1 }); }
    for (let i = 0; i < 8; i++) { const a = R() * 6.283, r = 16 + R() * 26, h = mkHuman({ m: i % 3 ? 'm2' : 'm3', coat: '#3c4a2c', shirt: '#3c4a2c', scarf: '#3c4a2c', hat: '#39442a', beanie: 1, hair: '#201510', off: i }); const x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r; h.g.position.set(x - ORG, y, z); scene.add(h.g); units.push({ h, x, z, y, hp: 25, r: 1.2, cd: 1 + R() * 3, a: a }); }
    units.push({ x: s.x, z: s.z, y, hp: 260 + s.pw * 40, r: 14, cd: 9e9, hq: 1 }); }
  return { s, g, units, own: !!own };
}
function killNat(N) { disposeGroup(N.g); for (const u of N.units) { if (u.m) disposeGroup(u.m); if (u.h) u.h.destroy(); } }
function updateWar(dt) {
  if (!G.started) return; farmT += dt; if (farmT > 60) { farmT = 0; const r = incomeRate(); if (r) { G.money += r; ui.toast(T('income') + ' +' + money(r)); ui.dirty(); } }
  P.hp = P.hp === undefined ? 100 : Math.min(100, P.hp + dt * .8); const hb = $('hp'); if (hb) { hb.hidden = P.hp > 99; hb.textContent = T('hp') + ' ' + Math.round(P.hp) + '%'; }
  warT -= dt; if (warT < 0) { warT = 1; const X = P.x + ORG, i = Math.floor(X / CELL), j = Math.floor(P.z / CELL), want = new Set();
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const s = siteAt(i + a, j + b); if (!s || Math.hypot(s.x - X, s.z - P.z) > 900) continue; want.add(s.id); let N = NAT.get(s.id); if (N && N.own !== !!(G.nat && G.nat[s.id])) { killNat(N); N = null; } if (!N) NAT.set(s.id, natGroup(s)); }
    for (const [id, N] of NAT) if (!want.has(id)) { killNat(N); NAT.delete(id); } }
  const px = P.x + ORG, py = P.y + (RIDE ? 1.5 : 1);
  for (const N of NAT.values()) {
    if (N.own) continue; for (const u of N.units) { if (u.hp <= 0 || u.hq) continue; const dx = px - u.x, dz = P.z - u.z, d = Math.hypot(dx, dz), aim = d < (RIDE && RIDE.d.fly ? 260 : 190);
      if (u.m) { const ang = Math.atan2(dx, dz); u.m.rotation.y = 0; if (u.m.turret) u.m.turret.rotation.y = aim ? angLerp(u.m.turret.rotation.y, ang, clamp(dt * 1.5)) : u.m.turret.rotation.y; } else if (u.h) { if (aim) u.h.g.rotation.y = Math.atan2(dx, dz); u.h.update(dt, 0, -1); }
      if (!aim || !RIDE && d > 100) continue; u.cd -= dt; if (u.cd <= 0) { u.cd = (u.tank ? 3.6 : 2.2) + Math.random() * 2; const o = new THREE.Vector3(u.x - ORG, u.y + (u.tank ? 2.3 : 1.4), u.z), t = new THREE.Vector3(P.x, py, P.z), dir = t.sub(o).normalize(); dir.x += (Math.random() - .5) * .07; dir.z += (Math.random() - .5) * .07; dir.y += .02; shoot(o, dir.normalize(), u.tank ? 110 : 140, 0, u.tank ? 14 : 4, u.tank ? 4 : 1); sfx2(u.tank ? 'shot' : 'gun', o.x, o.z, 500); } }
  }
}
function shellHit(s) {
  if (s.own === 0) { if (Math.hypot(s.x - P.x, s.z - P.z) < (RIDE ? RIDE.d.r + 1 : 1) && Math.abs(s.y - P.y - 1.2) < 3) { s.direct = 1; return true; } return false; }
  for (const N of NAT.values()) if (!N.own) for (const u of N.units) if (u.hp > 0 && Math.hypot(s.x + ORG - u.x, s.z - u.z) < u.r && s.y > u.y - 1 && s.y < u.y + (u.hq ? 12 : u.tank ? 3.6 : 2)) return true; return false;
}
function warBlast(s) {
  if (s.own === 0) { const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < s.rad + (s.direct ? 3 : 0)) { P.hp -= s.dmg * (RIDE && RIDE.k === 'tank' ? .4 : 1) * (s.direct ? 1 : .5); CAM.sh = .2; if (P.hp <= 0) die(); } return; }
  for (const N of NAT.values()) { if (N.own) continue; for (const u of N.units) { if (u.hp <= 0) continue; const d = Math.hypot(s.x + ORG - u.x, s.z - u.z) - u.r; if (d > s.rad) continue; u.hp -= s.dmg * (d <= 0 ? 1 : .5); if (u.hp <= 0) { boom(u.x - ORG, u.y + 1.5, u.z, u.hq ? 4 : u.tank ? 2 : .6); if (u.m) { disposeGroup(u.m); u.m = null; } if (u.h) { u.h.destroy(); u.h = null; } G.money += u.hq ? 0 : u.tank ? 8000 : 1500; } }
    if (N.units.some(u => u.hq && u.hp <= 0)) capture(N); }
}
function capture(N) { G.nat = G.nat || {}; if (G.nat[N.s.id]) return; G.nat[N.s.id] = N.s.pw; G.money += 50000 * N.s.pw; ui.toast(T('capital') + ': ' + N.s.n + ' +' + money(50000 * N.s.pw)); sfx('done'); save(); warT = 0; }
function die() { P.hp = 100; ui.toast(T('died')); const v = RIDE; if (v) { rideLeave(true); addRide(v.k); } ui.fade(() => goto(ORG, 24)); }
function mapActions() { return []; }
EXTRA.push([() => ({ tech: G.tech || [], nat: G.nat || {} }), s => { G.tech = Array.isArray(s.tech) ? s.tech.filter(t => TECH.some(q => q[0] === t)) : []; G.nat = {}; if (s.nat && typeof s.nat === 'object') for (const k of Object.keys(s.nat).slice(0, 200)) G.nat[k] = num(s.nat[k], 1, 9, 1); NAT.forEach(killNat); NAT.clear(); buildFarm(); }]);
