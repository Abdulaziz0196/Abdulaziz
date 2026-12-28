// Cheksiz dunyo: relyef formulasi, uzoq masofa uchun qatlamli to'r (clipmap), dengiz, ochiq yer o'rmonlari, joylar (POI)
let ORG = 0; // hovlim markazining umumiy xaritadagi x koordinatasi; umumiy X = mahalliy x + ORG
const SLOT = 96, SEAY = -3.2, ROADX = 146, PORT = { x: 146, z: 742 }, AIR = { x: -520, z: 470, L: 760 };
const SITES = [{ k: 'port', x: PORT.x, z: PORT.z - 62, r: 46, y: -.9 }, { k: 'air', x: AIR.x, z: AIR.z, rx: 430, rz: 70, r: 60, y: 2 }];
const coastZ = X => 770 + (vnoise(X * .0021 + 4, 3.3) - .5) * 300 * sstep(120, 700, Math.abs(X - PORT.x)) + (vnoise(X * .013, 8.1) - .5) * 40 * sstep(60, 200, Math.abs(X - PORT.x));
function landH(X, z) { // yo'l va hovlilarsiz tabiiy balandlik
  const dz = Math.abs(z - ROADZ); let h = (fbm(X * .012 + 5, z * .012 + 9) * 22 - 7 + fbm(X * .06, z * .06, 3) * 1.6) + sstep(70, 240, -z) * 34 + (fbm(X * .0031 + 2, z * .0031, 3) * 74 - 26) * sstep(150, 600, dz);
  const mn = sstep(190, 1100, -z); if (mn > 0) { const rd = 1 - Math.abs(fbm(X * .00125 + 40, z * .00125 + 7, 5) * 2 - 1); h += mn * (Math.pow(rd, 2.4) * 620 + rd * 60) * (.35 + .65 * vnoise(X * .00045 + 2, z * .0004)) + mn * fbm(X * .013, z * .013, 3) * 26; }
  return h;
}
function worldH(X, z) {
  const sx = X - Math.round(X / SLOT) * SLOT, r = Math.max(Math.abs(sx) - 24, Math.abs(z) - 24, 0), dz = Math.abs(z - ROADZ); let h = landH(X, z);
  const cz = coastZ(X), s = sstep(-130, 150, z - cz); if (z > 420) { h = lerp(Math.max(h, SEAY + 2.2), h, sstep(640, 420, z)); }
  if (s > 0) { let sea = -38 - vnoise(X * .004, z * .004) * 20; if (z > 1500) { const c = fbm(X * .00062 + 9, z * .00062 + 3, 4), l = sstep(.52, .6, c) * sstep(1500, 2100, z); if (l > 0) sea = lerp(sea, 4 + Math.max(0, landH(X, -300 - z * .15)) * .55 * sstep(.57, .75, c), l); } h = lerp(h, sea, s); }
  h *= sstep(0, 45, r) * sstep(7, 55, dz); // hovlilar va katta yo'l tekis
  if (Math.abs(z) < 90) { const k = Math.round((X - POND.x) / SLOT); if (k !== 1) { const d = Math.hypot(X - POND.x - k * SLOT, z - POND.z); h *= sstep(17, 44, d); h -= (1 - sstep(8, 16, d)) * 2.2; } }
  if (z > ROADZ && z < 760) { const q = sstep(5.5, 46, Math.abs(X - ROADX)), t = -.9 * sstep(560, 660, z); if (q < 1) h = lerp(lerp(t, h, q), h, sstep(706, 740, z)); }
  for (const p of sitesNear(X, z)) { const d = p.rx ? Math.hypot(Math.max(0, Math.abs(X - p.x) - p.rx), Math.max(0, Math.abs(z - p.z) - p.rz)) : Math.max(0, Math.hypot(X - p.x, z - p.z) - p.r); const b = p.bl || 90; if (d < b) h = lerp(p.y, h, sstep(0, b, d)); }
  return h;
}
// Davlatlar: har 2600 m kataklarda bittadan nuqta (cheksiz davom etadi)
const CELL = 1900, _sites = new Map(), NATN = ['Temirkent', 'Oqtosh', 'Qoraqum', 'Bo‘ronli', 'Shimolobod', 'Yulduzli', 'Lochin', 'Botirkent', 'Zarafshon', 'Kumushtog‘', 'Dengizobod', 'Burgutli'];
function siteAt(i, j) {
  const k = i + ',' + j; let s = _sites.get(k); if (s !== undefined) return s; s = null; if (Math.abs(i) + Math.abs(j) > 0) { const x = (i + .2 + hash2(i * 7 + 1, j * 13 + 5) * .6) * CELL, z = (j + .2 + hash2(i * 11 + 3, j * 5 + 9) * .6) * CELL - 1150, c = coastZ(x); if (z < c - 260 || z > 1900) { const isl = z > 1500, h = isl ? 6 : landH(x, z), ok = Math.abs(z - ROADZ) > 260; if (ok) s = { k: 'nation', id: k, n: NATN[(hash2(i, j) * 997 | 0) % NATN.length] + (Math.abs(i) + Math.abs(j) > 3 ? ' ' + (1 + (hash2(j, i) * 89 | 0)) : ''), x, z, r: 150, bl: isl ? 260 : 650, y: Math.max(5, Math.min(h, 260)), hue: hash2(i + 5, j + 2), pw: Math.min(9, 1 + ((Math.abs(i) + Math.abs(j)) >> 0)) }; } }
  if (_sites.size > 4000) _sites.clear(); _sites.set(k, s); return s;
}
const _near = []; let _nk = null;
function sitesNear(X, z) { const i = Math.floor(X / CELL), j = Math.floor(z / CELL), k = i * 100003 + j; if (k !== _nk) { _nk = k; _near.length = 0; _near.push(...SITES); for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) { const s = siteAt(i + a, j + b); if (s) _near.push(s); } } return _near; }

// --- Clipmap: 7 qatlam, har biri 2 baravar yirikroq
const CN = 80, CLV = []; let clipMat = null;
class ClipLevel {
  constructor(l) { this.l = l; this.c = 3 * 2 ** l; const n = CN + 1; this.H = new Float32Array(n * n); this.T = new Float32Array(n * n); this.ox = this.oz = null; const g = this.g = new THREE.BufferGeometry(); for (const [k, s] of [['position', 3], ['normal', 3], ['aO', 1]]) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * n * s), s)); g.setIndex(new THREE.BufferAttribute(new Uint16Array(CN * CN * 6), 1)); this.m = new THREE.Mesh(g, clipMat); this.m.frustumCulled = false; this.m.receiveShadow = l < 3; scene.add(this.m); this.hole = null; }
  at(i, j) { return this.H[j * (CN + 1) + i]; }
  move(px, pz, inner) {
    const c = this.c, s = c * 2, n = CN + 1, ox = Math.round(px / s) * s - CN / 2 * c, oz = Math.round(pz / s) * s - CN / 2 * c; let ch = false;
    if (ox !== this.ox || oz !== this.oz) {
      const dx = this.ox === null ? 1e9 : Math.round((ox - this.ox) / c), dz = this.oz === null ? 1e9 : Math.round((oz - this.oz) / c), O = this.H, N = this.T; for (let j = 0, k = 0; j < n; j++) { const z = oz + j * c, a = j + dz; for (let i = 0; i < n; i++, k++) { const b = i + dx; N[k] = a >= 0 && a < n && b >= 0 && b < n ? O[a * n + b] : worldH(ox + i * c + ORG, z); } } this.H = N; this.T = O; this.ox = ox; this.oz = oz; ch = true;
      const P = this.g.attributes.position.array, M = this.g.attributes.normal.array, A = this.g.attributes.aO.array, H = this.H;
      for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { let h = H[k]; const ej = j === 0 || j === CN, ei = i === 0 || i === CN; if (ej && i & 1) h = (H[k - 1] + H[k + 1]) / 2; else if (ei && j & 1) h = (H[k - n] + H[k + n]) / 2; const x = ox + i * c, z = oz + j * c; P[k * 3] = x; P[k * 3 + 1] = h; P[k * 3 + 2] = z; const l = ei && !i ? k : k - 1, r = i === CN ? k : k + 1, u = j ? k - n : k, d = j === CN ? k : k + n, nx = (H[l] - H[r]) / ((r - l) * c), nz = (H[u] - H[d]) / ((d - u) / n * c), q = 1 / Math.sqrt(nx * nx + nz * nz + 1); M[k * 3] = nx * q; M[k * 3 + 1] = q; M[k * 3 + 2] = nz * q; A[k] = Math.abs(z - ROADZ) < 3.1 ? .25 : h < SEAY + .4 ? 0 : 1; }
      for (const k of ['position', 'normal', 'aO']) this.g.attributes[k].needsUpdate = true;
    }
    const hk = inner ? inner.ox + ',' + inner.oz : 'n'; if (ch || hk !== this.hole) {
      this.hole = hk; const I = this.g.index.array; let q = 0; const x0 = inner ? Math.round((inner.ox - ox) / c) : 99, z0 = inner ? Math.round((inner.oz - oz) / c) : 99, w = CN / 2; for (let j = 0; j < CN; j++) for (let i = 0; i < CN; i++) { if (i >= x0 && i < x0 + w && j >= z0 && j < z0 + w) continue; const k = j * n + i; I[q++] = k; I[q++] = k + n; I[q++] = k + 1; I[q++] = k + 1; I[q++] = k + n; I[q++] = k + n + 1; } this.g.index.needsUpdate = true; this.g.setDrawRange(0, q);
    }
  }
}
function openH(x, z) { const L = CLV[0]; if (L && L.m.visible && L.ox !== null) { const u = (x - L.ox) / L.c, v = (z - L.oz) / L.c; if (u >= 0 && v >= 0 && u < CN && v < CN) { const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (CN + 1) + i, H = L.H; return a + b < 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + CN + 1] - H[k]) * b : H[k + CN + 2] + (H[k + CN + 1] - H[k + CN + 2]) * (1 - a) + (H[k + 1] - H[k + CN + 2]) * (1 - b); } } return worldH(x + ORG, z); }
let sea, seaOn = false;
function makeOpen() {
  clipMat = patch(new THREE.MeshStandardMaterial({ roughness: .95 }), { ...TERR, clip: 1, frag: 'if(max(abs(vWP.x),abs(vWP.z))<238.) discard;' + TERR.frag }); for (let l = 0; l < 7; l++) CLV.push(new ClipLevel(l));
  sea = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), patch(new THREE.MeshStandardMaterial({ color: 0x0f3a48, roughness: .07, metalness: .05, envMapIntensity: 1.15, transparent: true, opacity: .93 }), { snow: false, sea: 1, fhead: 'uniform float uWind;', frag: 'if(max(abs(vWP.x),abs(vWP.z))<238.) discard; float dc_=length(vWP-cameraPosition); diffuseColor.rgb=mix(vec3(.02,.13,.17),vec3(.03,.09,.14),smoothstep(0.,900.,dc_)); { vec2 q=vWP.xz; float t=uTime; mat2 rt=mat2(.8,-.6,.6,.8); float cr=texture2D(uN,q*.021+t*.012).r*texture2D(uN,rt*q*.047-t*.017).g; diffuseColor.rgb+=vec3(.5,.56,.6)*smoothstep(.45,.62,cr)*smoothstep(240.,20.,dc_)*uWind*.5; } diffuseColor.a=mix(.8,1.,smoothstep(5.,160.,dc_));',
    norm: '{ float dc=length(vWP-cameraPosition); float f=1./(1.+dc*dc*.00004); vec2 q=vWP.xz; float t=uTime; vec3 w=(texture2D(uN,q*.045+t*vec2(.011,.007)).rgb+texture2D(uN,mat2(.8,-.6,.6,.8)*q*.071-t*vec2(.009,.013)).rgb-1.)*.5*f+((texture2D(uN,mat2(.6,.8,-.8,.6)*q*.0031+t*.0014).rgb+texture2D(uN,mat2(.28,-.96,.96,.28)*q*.00093-t*.0006).rgb)-1.)*.16*(1.-f)+(texture2D(uN,q*.23+t*.03).rgb+texture2D(uN,q*.31-t*.026).rgb-1.)*.35*f; vec3 wn=normalize(vec3(w.r*(.35+uWind*.35),1.,w.g*(.35+uWind*.35))); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }' }));
  sea.scale.set(16000, 1, 16000); sea.position.y = SEAY; sea.frustumCulled = false; sea.renderOrder = 1; scene.add(sea); makeWild(); updateOpen(0, 0, 0, true);
}
function updateOpen(x, z, y, all) {
  const inV = Math.max(Math.abs(x), Math.abs(z)) < 236 - 130; let inner = null; const g = y - (inV ? 0 : 0); for (let l = 0; l < 7; l++) { const L = CLV[l], skip = l < 3 && (l === 0 && (inV || g > 170) || l === 1 && g > 420 || l === 2 && g > 1000); L.m.visible = !skip; if (skip) { L.ox = null; continue; } L.move(x, z, inner); inner = L; }
  sea.position.x = Math.round(x / 50) * 50; sea.position.z = Math.round(z / 50) * 50; updateWild(x, z, all);
}
const seaAt = (x, z) => Math.max(Math.abs(x), Math.abs(z)) > 238 && terrainH(x, z) < SEAY - .05;

// --- Ochiq yerdagi o'rmon: yaqinda haqiqiy daraxt, uzoqda rasm (impostor)
const WC = 13, WN = [260, 900, 2200, 4200]; let wildN = [], wildF = null, impKey = '', impRT = null, wildK = '', NEARW = [];
function wildTree(i, j) { const X = (i + hash2(i, j) * .8 + .1) * WC, z = (j + hash2(j + 77, i) * .8 + .1) * WC, d = fbm(X * .0065 + 3, z * .0065, 3); if (hash2(i + 9, j + 31) > sstep(.44, .62, d) * .95 + .02) return null; const dz = Math.abs(z - ROADZ); if (dz < 16 || Math.abs(z) < 30 && Math.abs(X - Math.round(X / SLOT) * SLOT) < 24 || Math.abs(X - ROADX) < 14 && z > 0 && z < 760) return null; for (const s of sitesNear(X, z)) if (s.rx ? Math.abs(X - s.x) < s.rx + 40 && Math.abs(z - s.z) < s.rz + 40 : Math.hypot(X - s.x, z - s.z) < s.r + 25) return null; return [X, z, hash2(i + 3, j + 3)]; }
function makeWild() {
  const S = treeSets.s, mk = (src, n) => { const m = new THREE.InstancedMesh(src.geometry, src.material, n); m.castShadow = m.receiveShadow = true; if (src.customDepthMaterial) m.customDepthMaterial = src.customDepthMaterial; m.frustumCulled = false; m.count = 0; scene.add(m); return m; }; wildN = S.map(m => mk(m, 170)); wildA = treeSets.a.map(m => mk(m, 90));
  impRT = new THREE.WebGLRenderTarget(512, 512, { samples: 4, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); const g = new THREE.BufferGeometry(), p = [], n = [], u = [], ix = []; for (let k = 0; k < 2; k++) { const c = Math.cos(k * 1.5708), s = Math.sin(k * 1.5708), b = p.length / 3; for (const [x, y] of [[-.5, 0], [.5, 0], [.5, 1], [-.5, 1]]) { p.push(x * c, y, x * s); n.push(0, 1, 0); u.push(x + .5, y); } ix.push(b, b + 1, b + 2, b, b + 2, b + 3); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix);
  wildF = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ map: impRT.texture, alphaTest: .35, side: THREE.DoubleSide, roughness: 1 }), { snow: false, imp: 1, norm: 'normal=normalize((viewMatrix*vec4(vWP.xz-cameraPosition.xz,0.,0.).xzyw).xyz*-.0+(viewMatrix*vec4(0.,1.,0.,0.)).xyz);', vhead: 'attribute float aK; varying float vK;', vert: 'vK=aK;', fhead: 'varying float vK;' }), WN[3]); wildF.geometry.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(WN[3]), 1));
  wildF.material.onBeforeCompile = (f => s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', 'vec4 tx_=texture2D(map,vec2((vMapUv.x+vK)*.5,vMapUv.y)); diffuseColor*=vec4(tx_.rgb/max(tx_.a,.05),tx_.a);'); })(wildF.material.onBeforeCompile); wildF.frustumCulled = false; wildF.count = 0; wildF.castShadow = false; scene.add(wildF);
}
let wildA = [];
function bakeImpostor() { // daraxtni teksturaga chizish: chapda archa, o'ngda bargli
  const key = [U.uCover.value * 5 | 0, W.month * 2 | 0].join(); if (key === impKey) return; impKey = key; const s = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, .1, 60), mk = (src, x, k) => { const q = new THREE.InstancedMesh(src.geometry, src.material, 1); q.setMatrixAt(0, _m.compose(_v.set(x, 0, 0), _q.identity(), _s.set(k, k, k))); q.frustumCulled = false; s.add(q); }; treeSets.s.forEach(m => mk(m, -4.6, 1)); treeSets.a.forEach(m => mk(m, 4.6, 1.15)); s.add(new THREE.HemisphereLight(0xffffff, 0xcfcfcf, 3.1)); Object.assign(cam, { left: -9.2, right: 9.2, top: 9.6, bottom: 0 }); cam.position.set(0, 0, 30); cam.updateProjectionMatrix(); const hr = U.uHR.value.w, tm = renderer.toneMapping, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); U.uHR.value.w = 0; renderer.toneMapping = THREE.NoToneMapping; renderer.setClearColor(0, 0); renderer.setRenderTarget(impRT); renderer.clear(); renderer.render(s, cam); renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); renderer.toneMapping = tm; U.uHR.value.w = hr;
}
function updateWild(x, z) {
  bakeImpostor(); const X = x + ORG, k = [Math.round(X / 26), Math.round(z / 26), QUAL].join(); if (k === wildK) return; wildK = k; NEARW.length = 0; const R = [420, 620, 860][QUAL], ci = Math.floor(X / WC), cj = Math.floor(z / WC), n = Math.ceil(R / WC); let a = 0, b = 0, f = 0; const A = wildF.geometry.attributes.aK.array, max = WN[QUAL + 1], C = []; 
  for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const d2 = i * i + j * j; if (d2 > n * n) continue; if (d2 > 700 && (i + j) & 1) continue; const t = wt_(ci + i, cj + j); if (!t) continue; const lx = t[0] - ORG, lz = t[1]; if (Math.max(Math.abs(lx), Math.abs(lz)) < 239) continue; C.push([d2, lx, lz, t[2], t[3]]); } C.sort((p, q) => p[0] - q[0]);
  for (const [d2, lx, lz, r, ty] of C) { const y = d2 < 1500 ? openH(lx, lz) : t_h(lx, lz); if (y < SEAY + 1.3 || y > 330) continue; const s = .7 + r * .8, leafy = ty < .3; if (d2 < 45 && (leafy ? b < 90 : a < 170)) { _m.compose(_v.set(lx, y - .1, lz), _q.setFromAxisAngle(_s.set(0, 1, 0), r * 6.28), new THREE.Vector3(s, s, s)); const set = leafy ? wildA : wildN, i = leafy ? b++ : a++; for (const m of set) m.setMatrixAt(i, _m); NEARW.push({ x: lx, z: lz, s, up: true }); } else { if (f >= max) break; const w = 9.2 * s; _m.compose(_v.set(lx, y - .3, lz), _q.setFromAxisAngle(_s.set(0, 1, 0), r * 6.28), new THREE.Vector3(w, 9.6 * s, w)); wildF.setMatrixAt(f, _m); A[f++] = leafy ? 1 : 0; } }
  wildN.forEach(m => { m.count = a; m.instanceMatrix.needsUpdate = true; }); wildA.forEach(m => { m.count = b; m.instanceMatrix.needsUpdate = true; }); wildF.count = f; wildF.instanceMatrix.needsUpdate = true; wildF.geometry.attributes.aK.needsUpdate = true;
}
const _wt = new Map(); function wt_(i, j) { const k = i * 1000003 + j; let t = _wt.get(k); if (t === undefined) { t = wildTree(i, j); if (t) { t.push(hash2(i + 21, j + 4)); t.h = undefined; } if (_wt.size > 60000) _wt.clear(); _wt.set(k, t); } return t; }
const _th = new Map(); function t_h(x, z) { const k = Math.round((x + ORG) * 4) * 4000037 + Math.round(z * 4); let h = _th.get(k); if (h === undefined) { h = worldH(x + ORG, z); if (_th.size > 60000) _th.clear(); _th.set(k, h); } return h; }
