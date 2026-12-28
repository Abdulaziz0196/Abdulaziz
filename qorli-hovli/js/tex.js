// Protsedurali teksturalar (rang + normal xarita) va material sozlamalari
const TX = {}, TS = 512;
const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
const lerp = (a, b, t) => a + (b - a) * t;
const sstep = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
function rng(seed) { return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
// Chetlari ulanadigan (tileable) shovqin
function fbmTile(oct, fx, fy, seed) {
  const out = new Float32Array(TS * TS); let amp = 1, tot = 0;
  for (let o = 0; o < oct; o++) {
    const r = rng(seed + o * 77), g = new Float32Array(fx * fy).map(r);
    const X = new Float32Array(TS), X0 = new Int32Array(TS), X1 = new Int32Array(TS);
    for (let x = 0; x < TS; x++) { const u = x / TS * fx, i = u | 0, f = u - i; X0[x] = i; X1[x] = (i + 1) % fx; X[x] = f * f * (3 - 2 * f); }
    for (let y = 0; y < TS; y++) {
      const v = y / TS * fy, j = v | 0; let f = v - j; f = f * f * (3 - 2 * f); const a = j * fx, b = ((j + 1) % fy) * fx;
      for (let x = 0; x < TS; x++) { const t = X[x], p = X0[x], q = X1[x]; out[y * TS + x] += amp * lerp(lerp(g[a + p], g[a + q], t), lerp(g[b + p], g[b + q], t), f); }
    }
    tot += amp; amp *= .5; fx = Math.min(fx * 2, 256); fy = Math.min(fy * 2, 256);
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}
function canvasTex(c, srgb, aniso = 4) {
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = Math.max(aniso, 16);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t;
}
function mkTex(name, fn, bump = 3) {
  const c = document.createElement('canvas'), n = document.createElement('canvas'); c.width = c.height = n.width = n.height = TS;
  const cx = c.getContext('2d'), nx = n.getContext('2d'), ci = cx.createImageData(TS, TS), ni = nx.createImageData(TS, TS), H = new Float32Array(TS * TS);
  for (let y = 0, i = 0; y < TS; y++) for (let x = 0; x < TS; x++, i++) { const p = fn(x, y, i); ci.data[i * 4] = p[0]; ci.data[i * 4 + 1] = p[1]; ci.data[i * 4 + 2] = p[2]; ci.data[i * 4 + 3] = 255; H[i] = p[3]; }
  const w = TS - 1;
  for (let y = 0, i = 0; y < TS; y++) for (let x = 0; x < TS; x++, i++) {
    const dx = (H[y * TS + (x + 1 & w)] - H[y * TS + (x - 1 & w)]) * bump, dy = (H[(y + 1 & w) * TS + x] - H[(y - 1 & w) * TS + x]) * bump, l = 1 / Math.hypot(dx, dy, 1);
    ni.data[i * 4] = (-dx * l * .5 + .5) * 255; ni.data[i * 4 + 1] = (dy * l * .5 + .5) * 255; ni.data[i * 4 + 2] = (l * .5 + .5) * 255; ni.data[i * 4 + 3] = 255;
  }
  cx.putImageData(ci, 0, 0); nx.putImageData(ni, 0, 0);
  TX[name] = { d: canvasTex(c, true), n: canvasTex(n, false) };
}
function makeTextures() {
  const A = fbmTile(5, 4, 4, 1), Bn = fbmTile(4, 16, 16, 2), F = fbmTile(3, 64, 64, 3), G = fbmTile(4, 2, 48, 4), r = rng(9);
  const br = Array.from({ length: 256 }, r);
  mkTex('brick', (x, y, i) => {
    const row = y >> 5, ox = (x + (row & 1) * 64) & 511, col = ox >> 7, u = ox & 127, v = y & 31, k = br[row * 8 + col];
    const e = Math.min(u - 3, 124 - u, v - 3, 28 - v) + (F[i] - .5) * 5, m = clamp(e / 3);
    const s = .72 + k * .4 + (Bn[i] - .5) * .45;
    return [lerp(168, 158 * s, m), lerp(160, 78 * s, m), lerp(150, 58 * s, m), m * .8 + Bn[i] * .25];
  }, 3.2);
  mkTex('stone', (x, y, i) => {
    const row = y >> 6, ox = (x + (row & 1) * 50 + (row * 37)) & 511, col = ox / 102.4 | 0, u = ox % 102.4, v = y & 63, k = br[row * 6 + col + 90];
    const e = Math.min(u - 4, 98 - u, v - 4, 59 - v) + (Bn[i] - .5) * 9, m = clamp(e / 6), s = .65 + k * .4 + (A[i] - .5) * .7;
    return [lerp(120, 158 * s, m), lerp(114, 150 * s, m), lerp(106, 138 * s, m), m * .9 + Bn[i] * .5];
  }, 3.5);
  const board = (rows, gap, round) => (x, y, i) => {
    const h = TS / rows, row = y / h | 0, v = y % h, k = br[row + 30], xx = (x + (k * 512 | 0)) & 511, gi = ((y * 3 + row * 61) & 511) * TS + xx;
    const g = G[gi], knot = Math.max(0, Bn[y * TS + xx] - .8) * 1.2, m = clamp(Math.min(v - gap, h - 1 - gap - v) / 2.5);
    const s = (.88 + k * .2 + (g - .5) * .5 - knot) * (.5 + .5 * m), t = (v / h - .5) * 2;
    return [222 * s, 205 * s, 184 * s, round ? Math.sqrt(1 - t * t * .96) * 5 + g * .3 : m * .9 + g * .4];
  };
  mkTex('wood', board(8, 2, false), 2.4); mkTex('log', board(4, 1, true), 4);
  mkTex('plaster', (x, y, i) => { const s = 222 + (A[i] - .5) * 34 + (F[i] - .5) * 20; return [s, s, s * .985, Bn[i] * .7 + F[i] * .5]; }, 1.5);
  mkTex('conc', (x, y, i) => { const s = 168 + (A[i] - .5) * 80 + (F[i] - .5) * 44; return [s, s * .985, s * .95, A[i] + F[i] * .7]; }, 1.8);
  mkTex('roof', (x, y, i) => { // metall cherepitsa
    const u = (x % 102.4) / 102.4, v = (y & 127) / 128, w = Math.sin(u * 6.283), s = (.9 + w * .06 - (v > .94 ? .35 : 0) + (A[i] - .5) * .15) * 232;
    return [s, s, s, w * 5 + (1 - v) * 9 + F[i] * .1];
  }, 1.1);
  mkTex('fabric', (x, y, i) => { const w = ((x >> 2) + (y >> 2) & 1) ? .06 : -.06, s = (.88 + w + (F[i] - .5) * .25 + (A[i] - .5) * .18) * 255; return [s, s, s, ((x & 3) + (y & 3)) * .09 + F[i] * .5]; }, 1.6);
  mkTex('snow', (x, y, i) => { const s = 236 + (Bn[i] - .5) * 24 + (F[i] - .5) * 12; return [s, s, Math.min(255, s + 5), A[i] * 4 + Bn[i] * 1.8 + F[i] * .8]; }, 1.7);
  mkTex('bark', (x, y, i) => { const j = ((x * 2) & 511) * TS + (y & 511), g = G[j], s = .35 + g * .8 + (Bn[i] - .5) * .3; return [150 * s, 122 * s, 98 * s, g * 5]; }, 2.5);
  // Shovqin teksturasi: relyef shaderi uchun
  const c = document.createElement('canvas'); c.width = c.height = TS; const cx = c.getContext('2d'), im = cx.createImageData(TS, TS);
  for (let i = 0; i < TS * TS; i++) { im.data[i * 4] = clamp((A[i] - .5) * 1.7 + .5) * 255; im.data[i * 4 + 1] = clamp((Bn[i] - .5) * 1.7 + .5) * 255; im.data[i * 4 + 2] = clamp((F[i] - .5) * 1.7 + .5) * 255; im.data[i * 4 + 3] = 255; }
  cx.putImageData(im, 0, 0); TX.noise = canvasTex(c, false, 2);
  // Gilam: an'anaviy naqsh
  const g = document.createElement('canvas'); g.width = 512; g.height = 340; const q = g.getContext('2d');
  q.fillStyle = '#7a1420'; q.fillRect(0, 0, 512, 340); q.fillStyle = '#e9d9b4'; q.fillRect(16, 16, 480, 308); q.fillStyle = '#23304f'; q.fillRect(24, 24, 464, 292); q.fillStyle = '#96202a'; q.fillRect(58, 58, 396, 224);
  const gul = (x, y, R) => { [['#e9d9b4', 1], ['#23304f', .82], ['#c98a2b', .58], ['#7a1420', .4], ['#e9d9b4', .18]].forEach(([f, k]) => { q.fillStyle = f; q.beginPath(); for (let a = 0; a < 16; a++) { const rr = R * k * (a & 1 ? .74 : 1), t = a * Math.PI / 8; q.lineTo(x + Math.cos(t) * rr, y + Math.sin(t) * rr); } q.fill(); }); };
  for (let x = 0; x < 3; x++) for (let y = 0; y < 2; y++) gul(124 + x * 132, 114 + y * 112, 46);
  for (let x = 0; x < 12; x++) { gul(42 + x * 39, 41, 13); gul(42 + x * 39, 299, 13); } for (let y = 1; y < 7; y++) { gul(41, 41 + y * 37, 13); gul(471, 41 + y * 37, 13); }
  TX.carpet = canvasTex(g, true);
  // Archa novdasi
  const nd = document.createElement('canvas'); nd.width = 256; nd.height = 512; const k = nd.getContext('2d'), R = rng(5); k.lineCap = 'round';
  const twig = (x, y, a, len, dep) => {
    const ex = x + Math.sin(a) * len, ey = y - Math.cos(a) * len; k.strokeStyle = '#5b4a34'; k.lineWidth = dep ? 2 : 5; k.beginPath(); k.moveTo(x, y); k.lineTo(ex, ey); k.stroke();
    const n = len / 2.6 | 0; for (let i = 0; i < n; i++) { const t = i / n, px = lerp(x, ex, t), py = lerp(y, ey, t); for (const s of [-1, 1]) { const b = a + s * (.75 + R() * .4), l = (dep ? 17 : 20) * (1 - t * .45) * (.8 + R() * .4), v = 48 + R() * 58; k.strokeStyle = `rgb(${v * .62 | 0},${v | 0},${v * .6 | 0})`; k.lineWidth = 1.9; k.beginPath(); k.moveTo(px, py); k.lineTo(px + Math.sin(b) * l, py - Math.cos(b) * l); k.stroke(); } }
    if (!dep) for (let i = 1; i < 10; i++) { const t = i / 10.5; for (const s of [-1, 1]) twig(lerp(x, ex, t), lerp(y, ey, t), a + s * .85, 118 * (1 - t * .8), 1); }
  };
  twig(128, 508, 0, 490, 0); TX.needle = canvasTex(nd, true); TX.needle.wrapS = TX.needle.wrapT = THREE.ClampToEdgeWrapping;
  // Barg to'plami (oq-kulrang, rangni shader beradi)
  const lf = document.createElement('canvas'); lf.width = lf.height = 256; const f = lf.getContext('2d');
  for (let i = 0; i < 120; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * 104, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, v = 150 + R() * 100 | 0; f.save(); f.translate(x, y); f.rotate(R() * 6.28); f.fillStyle = `rgb(${v},${v},${v})`; f.beginPath(); f.moveTo(0, -15); f.quadraticCurveTo(11, -3, 0, 15); f.quadraticCurveTo(-11, -3, 0, -15); f.fill(); f.strokeStyle = 'rgba(90,90,90,.5)'; f.beginPath(); f.moveTo(0, -13); f.lineTo(0, 14); f.stroke(); f.restore(); }
  TX.leaf = canvasTex(lf, true);
  const sp = document.createElement('canvas'); sp.width = sp.height = 64; const s2 = sp.getContext('2d'), gr = s2.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(.35, 'rgba(255,255,255,.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); s2.fillStyle = gr; s2.fillRect(0, 0, 64, 64); TX.dot = canvasTex(sp, true);
}

// Barcha shaderlar uchun umumiy uniformlar
const U = { uRX: { value: 146 },
  uTime: { value: 0 }, uCover: { value: 0 }, uSnowH: { value: 0 }, uN: { value: null }, uHB: { value: new THREE.Vector4(0, 0, 0, 0) }, uHR: { value: new THREE.Vector4(0, 0, 0, 0) }, // eaveY, tan, halfD, roofOn
  uGrass: { value: new THREE.Color() }, uGrass2: { value: new THREE.Color() }, uLeafA: { value: new THREE.Color() }, uLeafB: { value: new THREE.Color() }, uLeaf: { value: 1 }, uBloom: { value: 0 }, uWind: { value: .3 }, uGlow: { value: 0 }, uWet: { value: 0 }, uTgrass: { value: null }, uTrock: { value: null }, uTasphalt: { value: null }, uTgravel: { value: null }, uPath: { value: new THREE.Vector4(0, 1.1, 0, 21) }, uSnowline: { value: 200 },
};
const VARY = `varying vec3 vWP; varying vec3 vWN;`;
const FCOMMON = `${VARY}
uniform float uCover,uSnowH,uTime,uWet,uGlow; uniform sampler2D uN; uniform vec4 uHB,uHR;
float hIn(vec3 p){ if(uHR.w<.5) return 0.; float hz=(uHB.z+uHB.w)*.5;
 return step(uHB.x,p.x)*step(p.x,uHB.y)*step(uHB.z,p.z)*step(p.z,uHB.w)*step(p.y,uHR.x+(uHR.z-abs(p.z-hz))*uHR.y-.02); }
float hAO(vec3 p,float ins){ if(uHB.y-uHB.x<1.) return 1.;
 if(ins>.5){ float d=min(min(p.x-uHB.x,uHB.y-p.x),min(p.z-uHB.z,uHB.w-p.z)); float e=min(p.y-.42,uHR.x-p.y); return (.62+.38*smoothstep(0.,.7,d))*(.62+.38*smoothstep(0.,.6,e)); }
 vec2 q=max(vec2(uHB.x,uHB.z)-p.xz,p.xz-vec2(uHB.y,uHB.w)); float d=length(max(q,0.)); return mix(.5,1.,clamp(smoothstep(.1,1.5,d)+smoothstep(.2,1.6,p.y),0.,1.)); }`;
function patch(mat, o = {}) {
  const key = JSON.stringify(o) + (o.vhead || '');
  mat.customProgramCacheKey = () => key;
  mat.onBeforeCompile = s => {
    for (const k in U) s.uniforms[k] = U[k];
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${VARY}\nuniform float uTime,uWind,uSnowH,uLeaf;\n${o.vhead || ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert || ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp_=vec4(transformed,1.); vec3 wn_=objectNormal;
        #ifdef USE_INSTANCING
        wp_=instanceMatrix*wp_; wn_=mat3(instanceMatrix)*wn_;
        #endif
        vWP=(modelMatrix*wp_).xyz; vWN=normalize(mat3(modelMatrix)*wn_);`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${FCOMMON}\n${o.fhead || ''}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float ins_=hIn(vWP), sn_=0.; ${o.frag || ''}
        ${o.snow === false ? '' : `{ vec3 nn=texture2D(uN,vWP.xz*.37).rgb; float t_=normalize(vWN).y*${o.flip ? 'faceDirection_' : '1.'}+(nn.g-.5)*.5; sn_=smoothstep(${o.lo || '.42'},${o.hi || '.72'},t_)*uCover*(1.-ins_); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.96),sn_); }`}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n roughnessFactor=mix(mix(roughnessFactor,roughnessFactor*.45,uWet*(1.-ins_)),.82,sn_); ${o.rough || ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n metalnessFactor*=1.-sn_;`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${o.norm || ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        { float ao_=hAO(vWP,ins_); reflectedLight.indirectDiffuse*=ao_*mix(1.,.72,ins_); reflectedLight.indirectSpecular*=ao_*mix(1.,.3,ins_); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${o.emis || ''}`);
  };
  return mat;
}
const MAT = {};
function makeMaterials() {
  U.uN.value = TX.noise; { const g = new THREE.DataTexture(new Uint8Array([122, 122, 122, 255]), 1, 1); g.needsUpdate = true; for (const k of ['grass', 'rock', 'asphalt', 'gravel']) U['uT' + k].value = g; }
  const S = (k, tex, p = {}, o = {}, ns = 1) => { const t = TX[tex]; MAT[k] = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .85, map: t && t.d || null, normalMap: t && t.n || null, normalScale: new THREE.Vector2(ns, ns), ...p }), o); };
  S('plain', null, { roughness: .6 }); S('skin', null, { roughness: .55 }, { snow: false });
  S('brick', 'brick'); S('stone', 'stone'); S('wood', 'wood', { roughness: .7 }); S('log', 'log', { roughness: .8 }); S('plaster', 'plaster', { roughness: .92 }); S('conc', 'conc', { roughness: .95 });
  S('roof', 'roof', { roughness: .38, metalness: .35 }); S('bark', 'bark', { roughness: 1 }); S('fabric', 'fabric', { roughness: .95 }, { lo: '.72', hi: '1.' }, .7); S('cloth', 'fabric', { roughness: .95 }, { snow: false }, .8);
  S('metal', null, { roughness: .35, metalness: .85 }); S('paint', null, { roughness: .22, metalness: .3 }); S('snow', 'snow', { roughness: .8 }, { snow: false });
  S('paint2', null, { roughness: .48, metalness: .12 }); S('metal2', null, { roughness: .5, metalness: .25 }); S('tar', 'asphalt', { roughness: .92 }, { frag: 'diffuseColor.rgb*=.34;' });
  S('steel', null, { roughness: .35, metalness: .8 }, { snow: false }); MAT.skin.roughness = .6;
  MAT.carpet = patch(new THREE.MeshStandardMaterial({ map: TX.carpet, normalMap: TX.fabric.n, roughness: 1, vertexColors: true }), { snow: false });
  MAT.glass = new THREE.MeshPhysicalMaterial({ color: 0xbfd6e2, roughness: .04, metalness: 0, transparent: true, opacity: .22, envMapIntensity: 1.6, depthWrite: false });
  MAT.glow = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false });
  MAT.glow.onBeforeCompile = s => { s.uniforms.uGlow = U.uGlow; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uGlow;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb*=mix(.55,1.,uGlow);'); };
  MAT.nwin = patch(new THREE.MeshStandardMaterial({ color: 0x18222b, roughness: .08, metalness: .2 }), { snow: false, emis: 'totalEmissiveRadiance+=vec3(1.,.55,.2)*uGlow*(.5+.6*texture2D(uN,floor(vWP.xz*.3)*.11).r);' });
  MAT.xneedle = patch(new THREE.MeshStandardMaterial({ map: TX.needle, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .9, vertexColors: true }), { lo: '.8', hi: '1.05', x: 1 });
  MAT.nwinc = patch(new THREE.MeshStandardMaterial({ color: 0x10161b, roughness: .06, metalness: .4, side: THREE.DoubleSide }), { lo: '.5', hi: '.8', c: 1 });
  MAT.ghost = new THREE.MeshBasicMaterial({ color: 0x4fb4ff, transparent: true, opacity: .2, depthWrite: false });
  MAT.ghostHi = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: .45, depthWrite: false });
}

// Geometriya yig'uvchi: bir materialdagi qismlarni bitta meshga birlashtiradi
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
function metreUV(g) { const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv; for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (y > x && y > z) u.setXY(i, p.getX(i), p.getZ(i)); else if (x > z) u.setXY(i, p.getZ(i), p.getY(i)); else u.setXY(i, p.getX(i), p.getY(i)); } return g; }
// Yog'och tolasi eng uzun o'q bo'ylab yotsin
function grainUV(g, w, h, d, k) { const L = [w, h, d], m = Math.max(...L), a = L.indexOf(m), s = [...L].sort((x, y) => y - x); if (s[0] < s[1] * k) return g; const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv, o = hash2(w * 97 | 0, h * 89 + d * 53 | 0); for (let i = 0; i < p.count; i++) { const c = [p.getX(i), p.getY(i), p.getZ(i)], q = [n.getX(i), n.getY(i), n.getZ(i)].map(Math.abs), f = q.indexOf(Math.max(...q)); if (f === a) continue; u.setXY(i, c[a] * .8 + o, c[3 - a - f] * .3 + .0625 + (o * 8 | 0) * .125); } return g; }
function rboxGeo(w, h, d, r) {
  const g = new THREE.BoxGeometry(1, 1, 1, 5, 5, 5), p = g.attributes.position, n = g.attributes.normal; r = Math.min(r, w / 2.01, h / 2.01, d / 2.01);
  const mp = (t, H) => { const i = Math.round((t + .5) * 5); return [-H, -H + r * .35, -H + r, H - r, H - r * .35, H][i]; };
  for (let i = 0; i < p.count; i++) { const x = mp(p.getX(i), w / 2), y = mp(p.getY(i), h / 2), z = mp(p.getZ(i), d / 2); const a = clamp(x, -w / 2 + r, w / 2 - r), b = clamp(y, -h / 2 + r, h / 2 - r), c = clamp(z, -d / 2 + r, d / 2 - r); _v.set(x - a, y - b, z - c); if (_v.lengthSq() < 1e-10) _v.set(n.getX(i), n.getY(i), n.getZ(i)); _v.normalize(); p.setXYZ(i, a + _v.x * r, b + _v.y * r, c + _v.z * r); n.setXYZ(i, _v.x, _v.y, _v.z); }
  return metreUV(g);
}
class Builder {
  constructor() { this.parts = {}; this.base = new THREE.Matrix4(); }
  at(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) { this.base.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(1, 1, 1)); return this; }
  add(g, mat, col, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    g = g.index ? g.toNonIndexed() : g.clone(); _m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz, 'YXZ')), _s.set(sx, sy, sz)).premultiply(this.base); g.applyMatrix4(_m);
    _c.set(col); const n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) { c[i * 3] = _c.r; c[i * 3 + 1] = _c.g; c[i * 3 + 2] = _c.b; } g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    (this.parts[mat] || (this.parts[mat] = [])).push(g); return this;
  }
  box(mat, col, w, h, d, x, y, z, ry = 0, rx = 0, rz = 0) { const g = metreUV(new THREE.BoxGeometry(w, h, d)); if (mat === 'wood') grainUV(g, w, h, d, 3); return this.add(g, mat, col, x, y, z, rx, ry, rz); }
  rbox(mat, col, w, h, d, x, y, z, r = .03, ry = 0, rx = 0, rz = 0) { const g = rboxGeo(w, h, d, r); if (mat === 'wood') grainUV(g, w, h, d, 1.25); return this.add(g, mat, col, x, y, z, rx, ry, rz); }
  cyl(mat, col, rt, rb, h, x, y, z, seg = 14, rx = 0, rz = 0) { const g = new THREE.CylinderGeometry(rt, rb, h, seg); if (mat === 'wood') { const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getY(i) * h * .8, u.getX(i) * .1 + .013); } return this.add(g, mat, col, x, y, z, rx, 0, rz); }
  sph(mat, col, r, x, y, z, sx = 1, sy = 1, sz = 1, seg = 14) { return this.add(new THREE.SphereGeometry(r, seg, seg * .7 | 0), mat, col, x, y, z, 0, 0, 0, sx, sy, sz); }
  cap(mat, col, r, len, x, y, z, rx = 0, rz = 0) { return this.add(new THREE.CapsuleGeometry(r, len, 5, 10), mat, col, x, y, z, rx, 0, rz); }
  tor(mat, col, R, r, x, y, z, rx = 0, ry = 0, sy = 1) { return this.add(new THREE.TorusGeometry(R, r, 8, 20), mat, col, x, y, z, rx, ry, 0, 1, sy, 1); }
  lathe(mat, col, pts, x, y, z, sz = 1, seg = 18) { return this.add(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg), mat, col, x, y, z, 0, 0, 0, 1, 1, sz); }
  tube(mat, col, pts, r, seg = 12) { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 6), mat, col); }
  static merge(list) {
    let n = 0; for (const g of list) n += g.attributes.position.count; const o = new THREE.BufferGeometry();
    for (const [k, s] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) { const a = new Float32Array(n * s); let i = 0; for (const g of list) { a.set(g.attributes[k].array, i); i += g.attributes[k].array.length; } o.setAttribute(k, new THREE.BufferAttribute(a, s)); }
    list.forEach(g => g.dispose()); return o;
  }
  build(mapKey) {
    const G = new THREE.Group();
    for (const k in this.parts) { const mk = mapKey ? mapKey(k) : k, m = new THREE.Mesh(Builder.merge(this.parts[k]), MAT[mk]); const cast = mk !== 'glass' && mk !== 'glow' && mk !== 'carpet'; m.castShadow = cast; m.receiveShadow = mk !== 'glow'; if (mk === 'glass') m.renderOrder = 3; G.add(m); }
    return G;
  }
}
function disposeGroup(g) { if (!g) return; g.traverse(o => { if (o.isMesh && !o.geometry.userData.shared) o.geometry.dispose(); }); g.removeFromParent(); }
