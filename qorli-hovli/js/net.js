// Akkaunt, bulutga saqlash va bitta umumiy dunyo (hamma shu xaritada)
Object.assign(L10N, {
  online: ["O‘yinchilar va do‘stlar", "Игроки и друзья", "Players and friends"], friends: ["Do‘stlar", "Друзья", "Friends"], here: ["Hozir xaritada", "Сейчас на карте", "On the map now"], nobody: ["Hozircha boshqa o‘yinchi yo‘q. Havolani ulashing, do‘stlaringiz shu xaritaga kiradi.", "Пока никого. Поделитесь ссылкой — друзья попадут на эту же карту.", "Nobody else yet. Share the link and friends join this same map."],
  addf: ["Do‘st qo‘shish", "Добавить в друзья", "Add friend"], delf: ["Do‘stlikdan o‘chirish", "Удалить", "Remove"], goto: ["Yoniga borish", "К нему", "Go to them"], callf: ["Chaqirish", "Позвать", "Call over"], house: ["Uyiga borish", "К дому", "Visit home"], calls: ["sizni chaqiryapti", "зовёт вас", "is calling you"], accept: ["Borish", "Пойти", "Go"], offline: ["oflayn", "не в сети", "offline"], you: ["siz", "вы", "you"], joined: ["xaritaga kirdi", "вошёл на карту", "joined the map"], left: ["chiqib ketdi", "вышел", "left"], say: ["Xabar yozing", "Напишите сообщение", "Type a message"],
  accOn: ["Akkaunt ulangan: o‘yiningiz saqlanadi", "Аккаунт подключён: прогресс сохраняется", "Account connected: your progress is saved"], accOff: ["Faqat shu qurilmada saqlanadi", "Сохраняется только на этом устройстве", "Saved on this device only"], invite: ["Do‘stni chaqirish uchun sahifaning Share tugmasidan unga ruxsat bering (Contributor — saqlash uchun).", "Чтобы позвать друга, откройте доступ кнопкой Share (Contributor — чтобы он мог сохраняться).", "To bring a friend, share the page with them (Contributor, so their progress saves)."]
});
const net = { pid: Math.random().toString(36).slice(2, 7), room: null, r: null, guest: false, peers: new Map(), t: 0, seen: {}, msg: null, call: null, seq: 0, friends: [] };
const CLOUD = { db: null, uid: null, ok: false, others: new Map(), busy: false, last: 0, slot: 0 };
const num = (v, a, b, d = 0) => typeof v === 'number' && isFinite(v) ? clamp(v, a, b) : d;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const timeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(undefined), ms))]);
const slotX = s => s * SLOT, slotOf = i => i === 0 ? 0 : i % 2 ? (i + 1) / 2 : -i / 2;
async function cloudInit() { // dunyoni qurishdan OLDIN: hovlim qaysi uchastkada va saqlangan o'yin
  let cached = null; try { cached = JSON.parse(localStorage.getItem('qh-slot')); } catch (e) { }
  try { if (window.claude && claude.use) { const [db, user] = await timeout(Promise.all([claude.use('db'), claude.use('user')]), 6000) || []; CLOUD.db = db || window.__mockDb || null; CLOUD.uid = user ? await timeout(user.id(), 3000) || null : null; } else { CLOUD.db = window.__mockDb || null; CLOUD.uid = window.__mockUid || null; } } catch (e) { CLOUD.db = null; }
  let slot = cached && Number.isInteger(cached) ? cached : 0;
  if (CLOUD.db && CLOUD.uid) try {
    const snap = await timeout(CLOUD.db.collection('players').get(), 6000);
    if (snap) { const used = new Set(); let mine = null; for (const d of snap.docs) { const q = d.data(); if (!q) continue; if (d.id === CLOUD.uid) mine = q; else { CLOUD.others.set(d.id, q); used.add(num(q.slot, -999, 999) | 0); } }
      if (mine && Number.isInteger(mine.slot) && !used.has(mine.slot)) slot = mine.slot; else { let i = 0; while (used.has(slotOf(i))) i++; slot = slotOf(i); } CLOUD.ok = true; }
    const s = await timeout(CLOUD.db.doc('data/users/' + CLOUD.uid + '/main').get(), 6000);
    if (s && s.exists) { const d = s.data(); const json = str(d.json, 250000); if (json) { let local = 0; try { local = JSON.parse(localStorage.getItem(SAVE)).ts || 0; } catch (e) { } const save = JSON.parse(json); if ((save.ts || 0) > local) localStorage.setItem(SAVE, json); } }
  } catch (e) { CLOUD.ok = false; }
  CLOUD.slot = clamp(slot | 0, -999, 999); ORG = slotX(CLOUD.slot); try { localStorage.setItem('qh-slot', JSON.stringify(CLOUD.slot)); } catch (e) { }
}
function profileData() { return { slot: CLOUD.slot, n: str(G.name, 14), plan: house.plan, built: house.code(), style: house.style, decor: decor.slice(0, 80).map(d => [d.k, +d.x.toFixed(1), +d.z.toFixed(1), +d.ry.toFixed(2)]), nat: Object.keys(G.nat || {}).slice(0, 60), ts: Date.now() }; }
async function cloudSave(json) { // bitta yozuv bir vaqtda; 30 soniyada bir marta
  if (!CLOUD.db || !CLOUD.uid || CLOUD.busy || Date.now() - CLOUD.last < 30000) return; CLOUD.busy = true; CLOUD.last = Date.now();
  try { await CLOUD.db.doc('data/users/' + CLOUD.uid + '/main').set({ json }); await CLOUD.db.doc('players/' + CLOUD.uid).set(profileData()); CLOUD.ok = true; } catch (e) { CLOUD.ok = false; } finally { CLOUD.busy = false; }
}
async function netInit() {
  try { if (window.claude && claude.use) net.room = await claude.use('room'); } catch (e) { net.room = null; } if (!net.room && window.__mockRoom) net.room = window.__mockRoom;
  if (CLOUD.db) try { CLOUD.db.collection('players').onSnapshot(s => { for (const d of s.docs) if (d.id !== CLOUD.uid && d.data()) CLOUD.others.set(d.id, d.data()); buildHomes(); }, () => { }); } catch (e) { }
  buildHomes(); if (typeof ui !== 'undefined' && G.started) netStart();
}
function netStart() { if (!net.room || net.r) return; net.r = net.room; net.r.presence({ n: str(G.name, 14), u: CLOUD.uid || '' }).catch(() => { }); net.off = net.r.onPeers(onPeers, () => netLeave()); $('chat').hidden = false; }
function netLeave() { if (!net.r) return; try { net.off && net.off(); } catch (e) { } net.peers.forEach(killPeer); net.peers.clear(); net.r = null; $('chat').hidden = true; }
function act(k, a) { if (!net.r || k !== 'c') return; net.msg = [++net.seq, str(a, 120)]; net.r.presence({ c: net.msg }).catch(() => { }); }
function netTick(dt) {
  if (!net.r) return; net.t -= dt; if (net.t > 0) return; net.t = .1;
  const v = RIDE; net.r.presence({ n: str(G.name, 14), p: [+(P.x + ORG).toFixed(2), +P.y.toFixed(2), +P.z.toFixed(2), +P.ry.toFixed(2), G.tool, P.use >= 0 ? +P.use.toFixed(2) : -1, +P.spd.toFixed(1)], v: v ? [v.k, +v.g.position.y.toFixed(2), +v.g.rotation.x.toFixed(2), +v.g.rotation.z.toFixed(2), +v.ry.toFixed(2)] : null }).catch(() => { });
}
function killPeer(q) { q.hm.destroy(); if (q.ride) disposeGroup(q.ride); }
function onPeers(ch) {
  for (const p of ch.peers) {
    if (p.sameTab || p.kind === 'agent') continue; let q = net.peers.get(p.peer); const D = p.presence || {}, name = str(D.n, 14) || '?';
    if (!q) { if (!Array.isArray(D.p)) continue; let c = 0; for (const x of p.peer) c = (c * 31 + x.charCodeAt(0)) | 0; c = Math.abs(c); const C = ['#7a3f8f', '#2f7a6a', '#c2622a', '#35579a', '#8f3f4a'][c % 5], hm = mkHuman({ m: ['m1', 'f1', 'm2', 'm3'][(c >> 3) % 4], coat: C, shirt: C, scarf: '#f0ead8', hat: C, beanie: 1, hair: '#241810', off: c % 20 }); hm.tag(name); q = { hm, x: 0, y: 0, z: 0, ry: 0, name, first: 1, cs: null, hs: null }; net.peers.set(p.peer, q); ui.toast(name + ' ' + T('joined')); }
    q.name = name; q.u = str(D.u, 80) || q.u || '';
    if (Array.isArray(D.p)) { q.tx = num(D.p[0], -1e6, 1e6) - ORG; q.ty = num(D.p[1], -50, 2000); q.tz = num(D.p[2], -1e6, 1e6); q.tr = num(D.p[3], -1e4, 1e4); q.tool = num(D.p[4], 0, 6) | 0; q.use = num(D.p[5], -1, 1, -1); q.spd = num(D.p[6], 0, 200); if (q.first) { q.x = q.tx; q.y = q.ty; q.z = q.tz; q.first = 0; } }
    q.v = Array.isArray(D.v) && RIDES[D.v[0]] ? D.v : null;
    if (Array.isArray(D.c) && typeof D.c[0] === 'number') { if (q.cs !== null && D.c[0] > q.cs) ui.chat(q.name, str(D.c[1], 120)); q.cs = D.c[0]; } else if (q.cs === null) q.cs = 0;
    if (Array.isArray(D.call) && typeof D.call[0] === 'number') { if (q.hs !== null && D.call[0] > q.hs && D.call[1] === (CLOUD.uid || '')) invited(q); q.hs = D.call[0]; } else if (q.hs === null) q.hs = 0;
  }
  for (const p of ch.left) { const q = net.peers.get(p.peer); if (q) { ui.toast(q.name + ' ' + T('left')); killPeer(q); net.peers.delete(p.peer); } }
  if (ui.open === 'online') ui.panel('online', true);
}
function invited(q) { const d = el('div', {}, q.name + ' ' + T('calls') + ' ', el('button', { type: 'button', className: 'opt on', textContent: T('accept'), on: { click: () => { d.remove(); gotoPeer(q); } } })); d.style.pointerEvents = 'auto'; $('toasts').append(d); setTimeout(() => d.remove(), 20000); sfx('done'); }
function gotoPeer(q) { if (RIDE) rideLeave(true); ui.close(); ui.fade(() => goto((q.tx || 0) + ORG + 2, (q.tz || 0) + 2)); }
function updatePeers(dt) {
  for (const q of net.peers.values()) {
    if (q.tx === undefined) continue; const k = clamp(dt * 10), jump = Math.hypot(q.tx - q.x, q.tz - q.z) > 60; q.x = jump ? q.tx : lerp(q.x, q.tx, k); q.y = jump ? q.ty : lerp(q.y, q.ty, k); q.z = jump ? q.tz : lerp(q.z, q.tz, k); q.ry = angLerp(q.ry, q.tr, k);
    const near = Math.hypot(q.x - P.x, q.z - P.z) < 800; const v = q.v;
    if (v) { if (q.rk !== v[0]) { if (q.ride) disposeGroup(q.ride); q.ride = rideModel(v[0]); q.rk = v[0]; scene.add(q.ride); } q.ride.visible = near; q.ride.position.set(q.x, num(v[1], -10, 2000, q.y), q.z); q.ride.rotation.set(num(v[2], -4, 4), num(v[4], -1e4, 1e4), num(v[3], -4, 4), 'YXZ'); if (q.ride.rotor) q.ride.rotor.rotation.y += dt * 30; if (q.ride.prop) q.ride.prop.rotation.z += dt * 40; }
    else if (q.ride) { disposeGroup(q.ride); q.ride = null; q.rk = null; }
    q.hm.g.visible = near && !v; if (!q.hm.g.visible) continue; q.hm.g.position.set(q.x, q.y, q.z); q.hm.g.rotation.y = q.ry; q.hm.setTool(q.tool || 0); q.hm.update(dt, q.spd || 0, q.use);
  }
}
// --- Boshqalarning uylari: profildan quriladi (o'z uchastkasida)
const homes = new Map();
function homeMesh(q) {
  const P0 = PLANS[q.plan] ? q.plan : 1, h = Object.create(House.prototype); Object.assign(h, { plan: P0, W: PLANS[P0].w, D: PLANS[P0].d, style: cleanStyle(q.style || {}), eave: FLOOR + WH, pieces: [], halfZ: PLANS[P0].d / 2 + OV }); h.define(PLANS[P0]);
  const b = new Builder(), built = str(q.built, 400); for (const p of h.pieces) if (built[p.id] === '1') p.f(b); const g = b.build();
  if (Array.isArray(q.decor)) for (const d of q.decor.slice(0, 80)) if (Array.isArray(d) && ITEMS[d[0]]) { const m = itemMesh(d[0]); const x = num(d[1], -30, 30), z = num(d[2], -30, 30); m.position.set(x, 0, z); m.rotation.y = num(d[3], -100, 100); g.add(m); }
  return g;
}
function buildHomes() {
  if (!house) return; const seen = new Set(); let n = 0;
  for (const [id, q] of CLOUD.others) { if (n++ > 30) break; const s = num(q.slot, -999, 999) | 0; if (s === CLOUD.slot) continue; seen.add(id); const key = [s, q.plan, q.built, JSON.stringify(q.style), JSON.stringify(q.decor)].join('|'); const old = homes.get(id); if (old && old.key === key) continue; if (old) disposeGroup(old.g); const g = homeMesh(q); g.position.x = slotX(s) - ORG; scene.add(g); homes.set(id, { key, g }); }
  for (const [id, h] of homes) if (!seen.has(id)) { disposeGroup(h.g); homes.delete(id); }
}
function peerPlaces() { const L = []; for (const q of CLOUD.others.values()) L.push({ x: slotX(num(q.slot, -999, 999) | 0), z: 0, n: str(q.n, 14) || '?', c: '#7a3f8f' }); for (const q of net.peers.values()) if (q.tx !== undefined) L.push({ x: q.tx + ORG, z: q.tz, n: q.name, c: '#1565d8' }); return L; }
const isFriend = u => net.friends.some(f => f.u === u);
function worldPanel(b, row) {
  b.append(el('p', { className: 'help', textContent: T(CLOUD.ok ? 'accOn' : 'accOff') }));
  const card = (title, sub, btns) => el('div', { className: 'cardrow' }, el('div', {}, el('b', { textContent: title }), el('p', { textContent: sub })), el('div', { className: 'opts' }, ...btns));
  const btn = (t, f, cls = '') => el('button', { type: 'button', className: 'opt ' + cls, textContent: T(t), on: { click: f } });
  const L = [...net.peers.values()]; b.append(el('h3', { textContent: T('here') })); if (!L.length) b.append(el('p', { className: 'help', textContent: T('nobody') }));
  for (const q of L) b.append(card(q.name, distT(Math.hypot((q.tx || 0) - P.x, (q.tz || 0) - P.z)), [btn('goto', () => gotoPeer(q), 'on'), q.u ? btn('callf', () => { net.r && net.r.presence({ call: [++net.seq, q.u] }).catch(() => { }); ui.toast(T('callf') + ': ' + q.name); }) : '', q.u && !isFriend(q.u) ? btn('addf', () => { net.friends.push({ u: q.u, n: q.name }); save(); ui.panel('online', true); }) : '']));
  b.append(el('h3', { textContent: T('friends') }));
  for (const f of net.friends) { const on = L.find(q => q.u === f.u), pr = CLOUD.others.get(f.u); b.append(card(f.n, on ? T('here') : T('offline'), [on ? btn('goto', () => gotoPeer(on), 'on') : '', pr ? btn('house', () => { ui.close(); if (RIDE) rideLeave(true); ui.fade(() => goto(slotX(num(pr.slot, -999, 999) | 0), 24)); }) : '', btn('delf', () => { net.friends = net.friends.filter(x => x !== f); save(); ui.panel('online', true); })])); }
  b.append(el('p', { className: 'help', textContent: T('invite') }));
  const c = document.createElement('claude-share'); c.hidden = true; c.append(btn('online', () => { })); b.append(c);
}
EXTRA.push([() => ({ friends: net.friends }), s => { net.friends = Array.isArray(s.friends) ? s.friends.slice(0, 50).filter(f => f && typeof f.u === 'string').map(f => ({ u: str(f.u, 80), n: str(f.n, 14) })) : []; }]);
const cleanStyle = s => { const h = c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : '#ffffff'; return { ext: ['brick', 'plaster', 'log', 'wood', 'stone'].includes(s.ext) ? s.ext : 'brick', extc: h(s.extc), roof: h(s.roof), int: h(s.int), floor: h(s.floor), garland: !!s.garland }; };
