import { makeEngine, VOICES, getVoice, saveVoice, blipper } from './sound.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { AOPass } from './ao.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { materials, lampify, baked, light } from './materials.js';
import * as X from './textures.js';

const $ = s => document.querySelector(s), stage = $('#stage'), small = Math.min(innerWidth, innerHeight) < 700, note = (t, k) => { const l = $('#load'); if (l) { l.firstElementChild.textContent = t; if (k) l.lastElementChild.firstElementChild.style.transform = `scaleX(${Math.min(1, k)})`; } }, meta0 = { size: 10.4e6 };
let lite = false; try { lite = !!localStorage.gegoLite; } catch { }
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, V3 = (a, b, c) => new THREE.Vector3(a, b, c);

/* ---------- MODELNI YUKLASH ---------- */
async function download(url) {
  const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const rd = r.body.getReader(), ch = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; ch.push(value); n += value.length; note(`Mashina yuklanmoqda: ${Math.min(99, Math.round(n / meta0.size * 100))}%`, n / meta0.size); }
  const o = new Uint8Array(n); let p = 0; for (const c of ch) { o.set(c, p); p += c.length; } return o.buffer;
}
await Promise.race([document.fonts?.load('600 40px Saira').catch(() => {}), new Promise(r => setTimeout(r, 1500))]);
const packed = Uint8Array.from(atob(new TextDecoder().decode(await download('car-data.js')).slice(2)), c => c.charCodeAt(0)); note('Model ochilmoqda…');
const file = await new Response(new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), hl = new DataView(file).getUint32(0, true), meta = JSON.parse(new TextDecoder().decode(new Uint8Array(file, 4, hl))), D0 = 4 + hl;
const M = materials(); for (const k in M) if (k !== 'mirror') baked(M[k]); lampify(M.led, 0); lampify(M.tail, 1);
// Salon ichida shift chiroqlari deyarli aks etmaydi
const inner = {}; for (const [k, v] of [['carbon', .16], ['gloss', .3], ['steel', .5]]) { const m = inner[k] = M[k].clone(); m.envMapIntensity = v; baked(m); }
const car = new THREE.Group(), body = new THREE.Group(), rig = {}; car.add(body);
for (const k in meta.rigs) { rig[k] = new THREE.Group(); rig[k].position.fromArray(meta.rigs[k]); (/^[wc]\d$/.test(k) ? car : body).add(rig[k]); }
for (const m of meta.meshes) {
  const dimr = m.rig === 'cab' || m.rig === 'steer' ? .75 : 1, g = new THREE.BufferGeometry(), P = new THREE.InterleavedBuffer(new Int16Array(file, D0 + m.P, m.n * 4), 4), N = new THREE.InterleavedBuffer(new Int16Array(file, D0 + m.N, m.n * 4), 4), pos = new Float32Array(m.n * 3), bk = new Int16Array(m.n * 2), uv = new Float32Array(m.n * 2), U = new Int16Array(file, D0 + m.U, m.n * 2);
  for (let i = 0; i < m.n; i++) { for (let j = 0; j < 3; j++) pos[i * 3 + j] = P.array[i * 4 + j] / 32767 * m.s[j] + m.c[j]; bk[i * 2] = P.array[i * 4 + 3] * dimr; const q = N.array[i * 4 + 3] / 32767; bk[i * 2 + 1] = q * q * 32767; uv[i * 2] = U[i * 2] / 32767 * m.us; uv[i * 2 + 1] = U[i * 2 + 1] / 32767 * m.us; }
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.InterleavedBufferAttribute(N, 3, 0, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('bake', new THREE.BufferAttribute(bk, 2, true));
  g.setIndex(new THREE.BufferAttribute(m.n < 65536 ? new Uint16Array(file, D0 + m.I, m.i) : new Uint32Array(file, D0 + m.I, m.i), 1));
  const mat = (m.rig === 'cab' || m.rig === 'steer') && inner[m.mat] || M[m.mat], o = new THREE.Mesh(g, mat); o.castShadow = !mat.transparent && !mat.isMeshBasicMaterial; o.receiveShadow = true; o.name = m.mat; rig[m.rig].add(o);
}
note('Zal tayyorlanmoqda…'); await new Promise(r => setTimeout(r, 20));

/* ---------- KADR ---------- */
const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), powerPreference: 'high-performance' });
// Grafika darajalari: 0 past ... 3 maksimal. Avto rejim FPS ga qarab tanlaydi
const gfx = { names: ['Avto', 'Past', 'O‘rta', 'Yuqori', 'Maksimal'], mode: -1, q: small ? 1 : 2, ms: 16.7, fps: () => Math.round(1000 / gfx.ms), set(m) { gfx.mode = m; try { localStorage.gegoGfx = m; } catch { } gfx.use(m < 0 ? (small ? 1 : 2) : m); cap = 3; trim = 1; }, use(q) { gfx.q = q; trim = 1; seen = 0; dpr = pix(); size(); } };
let cap = 3, trim = 1, seen = 0; try { const m = localStorage.gegoGfx; if (m !== undefined && +m >= -1 && +m < 4) { gfx.mode = +m; if (+m >= 0) gfx.q = +m; } } catch { }
const pix = () => { const b = devicePixelRatio || 1; return trim * (lite ? Math.min(b, 1.25) : [Math.min(b, 1.3), Math.min(b, 1.8), Math.min(b, 2.4), Math.max(1.5, Math.min(b, 3))][gfx.q]); };
let dpr = pix(); renderer.setPixelRatio(dpr); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07090c); scene.add(car);
const camera = new THREE.PerspectiveCamera(34, 1, .03, 70), ctl = new OrbitControls(camera, renderer.domElement); ctl.enableDamping = true; ctl.dampingFactor = .07; ctl.enablePan = false; ctl.rotateSpeed = .75;

/* ---------- ZAL ---------- */
const W = 15, H = 6.4, SHD = [new THREE.Vector4(.1, 0, 2, .62), new THREE.Vector4(0, 0, -9, -9), new THREE.Vector4(0, 0, -9, -9)], hall = new THREE.Group(); scene.add(hall);
const conc = X.concrete(), wallT = conc.clone(); wallT.repeat.set(5, 1.6); wallT.needsUpdate = true;
const wallM = new THREE.MeshLambertMaterial({ map: wallT, color: 0x9a9fa5, emissive: 0x565b61, emissiveMap: wallT, emissiveIntensity: 1 }), panelM = new THREE.MeshLambertMaterial({ color: 0x20262d, emissive: 0x10151b }), stripM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7cc6ff).multiplyScalar(2.1) }), haloT = (() => { const c = document.createElement('canvas'); c.width = 128; c.height = 4; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 128, 0); for (let i = 0; i <= 16; i++) l.addColorStop(i / 16, `rgba(70,155,255,${.17 * (1 - Math.abs(i / 8 - 1)) ** 2.6})`); g.fillStyle = l; g.fillRect(0, 0, 128, 4); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })();
const haloM = new THREE.MeshBasicMaterial({ map: haloT, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), sign = (t, w, h, o = 1) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, color: new THREE.Color(.75, .9, 1.1).multiplyScalar(o) }));
const txt = (s, w = 1200) => { const c = document.createElement('canvas'); c.width = w; c.height = 110; const g = c.getContext('2d'); g.font = '500 64px Saira,sans-serif'; g.letterSpacing = '14px'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, w / 2, 58); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; };
for (let k = 0; k < 4; k++) { // to'rtta devor, har biri ichkariga qaraydi
  const g = new THREE.Group(); g.rotation.y = k * Math.PI / 2; hall.add(g); const add = (o, x, y, z) => { o.position.set(x, y, z); g.add(o); return o; };
  add(new THREE.Mesh(new THREE.PlaneGeometry(W * 2, H), wallM), 0, H / 2, -W); add(new THREE.Mesh(new THREE.PlaneGeometry(10.4, 4.7), panelM), 0, 2.55, -W + .06);
  for (const x of [-12.6, -9.4, -5.6, 5.6, 9.4, 12.6]) { add(new THREE.Mesh(new THREE.PlaneGeometry(.14, H), stripM), x, H / 2, -W + .10); add(new THREE.Mesh(new THREE.PlaneGeometry(4.2, H), haloM), x, H / 2, -W + .08); }
  add(sign(X.shieldTex('#fff'), 2.2, 2.2), -2.75, 3.0, -W + .1); add(sign(X.wordTex('#fff'), 4.3, .806), 1.15, 3.25, -W + .1); add(sign(txt(k % 2 ? 'DREAM · DRIVE · BEYOND' : 'SUPER CAR'), 3.6, .387, .8), 1.15, 2.42, -W + .1);
}
{ const c = new THREE.Mesh(new THREE.PlaneGeometry(W * 2, W * 2), new THREE.MeshBasicMaterial({ color: 0x07090b })); c.rotation.x = Math.PI / 2; c.position.y = H; hall.add(c); const lm = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xeaf5ff).multiplyScalar(1.8) }); for (const z of [-3.4, 0, 3.4]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(9, .14), lm); l.rotation.x = Math.PI / 2; l.position.set(0, H - .02, z); hall.add(l); } }
// O'simliklar
{ const leaf = new THREE.BufferGeometry(), p = [], ix = [], nr = []; let s = 5; const rn = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let i = 0; i < 95; i++) { const a = rn() * 6.283, L = .55 + rn() * .75, up = .5 + rn() * 1.0, w = .025 + rn() * .03, b = p.length / 3; for (let j = 0; j <= 6; j++) { const t = j / 6, r = .05 + L * t * .85, y = .62 + rn() * .02 + up * t * 1.35 - 1.0 * L * t * t, ww = w * Math.sin(Math.PI * Math.min(1, t * .93 + .07)); for (const q of [-1, 1]) { p.push(Math.cos(a) * r - Math.sin(a) * ww * q, y, Math.sin(a) * r + Math.cos(a) * ww * q); nr.push(Math.cos(a) * -.3, .9, Math.sin(a) * -.3); } if (j) { const k = b + j * 2; ix.push(k - 2, k - 1, k, k - 1, k + 1, k); } } }
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); leaf.setAttribute('normal', new THREE.Float32BufferAttribute(nr, 3)); leaf.setIndex(ix); const lm = new THREE.MeshStandardMaterial({ color: 0x2f5b2c, roughness: .55, side: THREE.DoubleSide }), pg = new THREE.CylinderGeometry(.34, .25, .72, 4, 1); pg.rotateY(Math.PI / 4); const pm = new THREE.MeshStandardMaterial({ color: 0x14171b, roughness: .4 });
  const spots = []; for (const a of [-1, 1]) for (const b of [-7.4, 7.4]) spots.push([a * 13.6, b], [b, a * 13.6]); const A = new THREE.InstancedMesh(leaf, lm, spots.length), B = new THREE.InstancedMesh(pg, pm, spots.length), m = new THREE.Matrix4(); spots.forEach(([x, z], i) => { m.makeRotationY(i * 1.3).setPosition(x, 0, z); A.setMatrixAt(i, m); m.makeTranslation(x, .36, z); B.setMatrixAt(i, m); }); A.frustumCulled = B.frustumCulled = false; hall.add(A, B); }

// Aks etuvchi muhit: zal + studiya chiroqlari
{ const e = new THREE.Scene(); e.background = new THREE.Color(0x12171c); const strip = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, .6, 0); e.add(m); };
  strip(8, .9, 0, 6, 0, 0xffffff, 11); strip(8, .32, 0, 5.2, 3.8, 0xe8f4ff, 13); strip(8, .32, 0, 5.2, -3.8, 0xe8f4ff, 13); strip(10, .22, 0, 2.7, 8, 0xcfe8ff, 8); strip(10, .22, 0, 2.7, -8, 0xcfe8ff, 8); strip(3, .9, 9, 3.6, 0, 0xffffff, 6); strip(3, .9, -9, 3.6, 0, 0xffffff, 6);
  for (const [x, z] of [[9, 4], [9, -4], [-9, 4], [-9, -4], [4.5, 9], [4.5, -9], [-4.5, 9], [-4.5, -9]]) strip(.3, 4.6, x, 2.5, z, 0x8ccaff, 9);
  for (const [x, z] of [[11, 0], [-11, 0], [0, 11], [0, -11]]) strip(14, 5, x, 2.4, z, 0x39434d, .55);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x14191f })); f.rotation.x = -Math.PI / 2; f.position.y = -.5; e.add(f); scene.environment = new THREE.PMREMGenerator(renderer).fromScene(e, .004).texture; }
const sun = new THREE.DirectionalLight(0xffffff, 1.3); sun.position.set(2, 6, 2.2); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02; Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 12 }); scene.add(sun, new THREE.HemisphereLight(0xe2f0ff, 0x1a2530, .55));

// Marmar pol
const marble = X.marble(), floor = new Reflector(new THREE.PlaneGeometry(W * 2, W * 2), { textureWidth: small ? 900 : 1400, textureHeight: small ? 900 : 1400, clipBias: .002, multisample: 4, shader: {
  name: 'GegoFloor', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, tMarble: { value: marble }, R: { value: SHD } },
  vertexShader: 'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){u=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse,tMarble;uniform vec4 R[3];varying vec4 u;varying vec3 w;
  void main(){vec2 t=w.xz/2.4,id=floor(t),f=fract(t);vec3 m=texture2D(tMarble,(mod(id.x+id.y,2.)<1.?f:f.yx)*.5+fract(id*.37)).rgb;m*=m;
  vec2 e=min(f,1.-f)*2.4;float ln=smoothstep(.002,.006,min(e.x,e.y));float lum=dot(m,vec3(.33));vec2 p=u.xy/u.w+(lum-.06)*.006;
  vec3 r=vec3(0.);float k=.0011;for(int i=-1;i<=1;i++)for(int j=-2;j<=2;j++)r+=min(texture2D(tDiffuse,p+vec2(float(i),float(j)*1.5)*k).rgb,vec3(4.));r/=15.;
  float sh=0.;for(int i=0;i<3;i++){if(R[i].z<0.)continue;vec2 q=abs(w.xz-R[i].xy)-R[i].zw;float so=i==0?.62:1.7;sh=max(sh,(i==0?1.:.8)*smoothstep(so,-.1,length(max(q,0.))+min(max(q.x,q.y),0.)));}
  float fr=pow(1.-abs(normalize(cameraPosition-w).y),3.);vec3 c=m*vec3(7.,7.1,7.3)*(1.-.94*sh)*mix(.35,1.,ln)+r*(.16+.5*fr)*mix(.4,1.,ln)*(.75+lum*1.6);gl_FragColor=vec4(c,1.);}` } });
floor.rotation.x = -Math.PI / 2; scene.add(floor);
const glowM = new THREE.MeshBasicMaterial(), ring = new THREE.Mesh(new THREE.RingGeometry(3.05, 3.075, 180), glowM); ring.rotation.x = -Math.PI / 2; ring.position.y = .006; scene.add(ring);

/* ---------- O'LCHAMLAR VA HAVO ---------- */
const dims = new THREE.Group(); dims.visible = false; scene.add(dims); {
  const m = new THREE.LineBasicMaterial({ color: 0xffffff }), L = (a, b, t, off, at = .5) => { const g = new THREE.Group(); dims.add(g); const A = V3(...a), B = V3(...b), o = V3(...off).multiplyScalar(.07), p = [A, B, A.clone().add(o), A.clone().sub(o), B.clone().add(o), B.clone().sub(o)];
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), m)); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: X.label(t), depthTest: false, transparent: true })); s.position.lerpVectors(A, B, at); s.renderOrder = 9; g.add(s); g.userData = { s, ax: off[2] || !a[0] ? 'z' : 'x', v: off[2] || !a[0] ? a[2] : a[0] }; };
  for (const s of [1, -1]) { L([2.475, .03, 1.5 * s], [-2.275, .03, 1.5 * s], 'Uzunligi 4 750 mm', [0, 0, 1]); L([1.428, .03, 1.2 * s], [-1.428, .03, 1.2 * s], 'Bazasi 2 856 mm', [0, 0, 1], .8); }
  L([2.75, .03, 1], [2.75, .03, -1], 'Eni 2 000 mm', [1, 0, 0]); L([-2.6, .03, -1], [-2.6, .03, 1], 'Eni 2 000 mm', [1, 0, 0]); L([0, 0, 1.25], [0, 1.26, 1.25], '1 260 mm', [1, 0, 0]); L([0, 0, -1.25], [0, 1.26, -1.25], '1 260 mm', [1, 0, 0]);
}
const N = 90, airP = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0x8fdcff, size: .007, transparent: true, opacity: .6, depthWrite: false })), ap = new Float32Array(N * 3), as = Array.from({ length: N }, (_, i) => [[-.60, -.155, .215, .60][i % 4], Math.random(), Math.random() - .5, Math.random() - .5]);
airP.geometry.setAttribute('position', new THREE.BufferAttribute(ap, 3)); airP.frustumCulled = false; scene.add(airP);

const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: small ? 2 : 4 }), comp = new EffectComposer(renderer, rt), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .34, .5, .8);
const rp = new RenderPass(scene, camera), ao = new AOPass(camera); comp.addPass(rp); comp.addPass(ao); comp.addPass(bloom);
// Yakuniy bosqich: rang, keskinlik (tiniqlik)
const fin = new ShaderPass({ uniforms: { tDiffuse: { value: null }, px: { value: new THREE.Vector2() }, ex: { value: 1 }, sh: { value: .35 }, tA: { value: null }, ka: { value: 0 }, gr: { value: 0 } }, vertexShader: 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}', fragmentShader: `uniform sampler2D tDiffuse;uniform vec2 px;uniform sampler2D tA;uniform float ex,sh,ka,gr;varying vec2 u;
  vec3 T(vec2 p){vec3 c=max(texture2D(tDiffuse,p).rgb,0.)*ex/.6;c=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777)*c;c=(c*(c+.0245786)-.000090537)/(c*(.983729*c+.4329510)+.238081);c=clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*c,0.,1.);return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c));}
  void main(){vec3 c=T(u),a=T(u+vec2(px.x,0.)),b=T(u-vec2(px.x,0.)),d=T(u+vec2(0.,px.y)),e=T(u-vec2(0.,px.y)),lo=min(c,min(min(a,b),min(d,e))),hi=max(c,max(max(a,b),max(d,e)));vec3 w=sqrt(clamp(min(lo,1.-hi)/max(hi,1e-3),0.,1.))*-.2*sh;c=(c+(a+b+d+e)*w)/(1.+4.*w);if(ka>0.){float o=texture2D(tA,u).x,l=max(c.r,max(c.g,c.b));c*=mix(1.,o,ka*(1.-.75*smoothstep(.72,1.,l)));}
  if(gr>0.){float l=dot(c,vec3(.2126,.7152,.0722));vec3 g=mix(vec3(l),c,.90);g=mix(g,g*g*(3.-2.*g),.26);g*=mix(vec3(.965,.99,1.045),vec3(1.03,1.,.955),smoothstep(.15,.75,l));vec2 v=u-.5;g*=1.-dot(v,v)*.34;g+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.012;c=mix(c,g,gr);}gl_FragColor=vec4(clamp(c,0.,1.),1.);}` }); comp.addPass(fin);
let aaNow = small ? 2 : 4;
let fit = 1, inside = false, drive = null;
function size() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); { const n = [2, small ? 2 : 4, 4, 4][gfx.q]; if (n !== aaNow) { aaNow = n; for (const t of [comp.renderTarget1, comp.renderTarget2]) { t.samples = n; t.dispose(); } } bloom.enabled = gfx.q > 0 || !drive?.on; const A = !lite && !!drive?.on && gfx.q > 1; if (A !== ao.enabled) { ao.enabled = A; for (const t of [comp.renderTarget1, comp.renderTarget2]) { t.dispose(); t.depthTexture?.dispose(); t.depthTexture = A ? new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) : null; } } fin.uniforms.ka.value = A ? .85 : 0; fin.uniforms.tA.value = ao.texture; fin.uniforms.gr.value = drive?.on ? 1 : 0; } comp.setPixelRatio(dpr); fin.uniforms.px.value.set(1 / (w * dpr), 1 / (h * dpr)); comp.setSize(w, h); camera.aspect = w / h; fit = w < h ? 1.12 / camera.aspect : Math.max(1, 1.5 / camera.aspect); lens(); }
function lens() { if (drive?.on) { camera.updateProjectionMatrix(); return; } camera.near = .03; camera.far = 200; const a = camera.aspect; camera.fov = inside ? (a < 1 ? 86 : 64) : a < 1 ? 42 : 34; camera.updateProjectionMatrix(); }
const ro = new ResizeObserver(() => { size(); if (!inside && !drive?.on) go(view, true); });

/* ---------- KO'RINISHLAR ---------- */
const Z = { doorR: 0, doorL: 0, hood: 0, clam: 0 };
const VIEWS = {
  umumiy: ['360°', [4.35, 1.3, -3.95], [0, .52, 0], Z], old: ['Old', [5.2, .95, 0], [0, .55, 0], Z], orqa: ['Orqa', [-5.2, .95, 0], [0, .55, 0], Z], orqayon: ['Orqa yon', [-4.7, 1.15, -2.7], [0, .52, 0], Z],
  yon: ['Yon', [0, .8, -6.4], [0, .58, 0], Z], tepa: ['Yuqoridan', [.01, 6, -.02], [0, .4, 0], Z], eshik: ['Eshiklar', [4.6, 1.6, -4.6], [0, .85, 0], { doorR: 1, doorL: 1, hood: 0, clam: 0 }],
  salon: ['Salon', [-.30, 1.02, -.02], [.76, .74, .02], Z, 1], haydovchi: ['Haydovchi', [-.02, .985, -.37], [.79, .80, -.33], Z, 1], orindiq: ["O‘rindiqlar", [.62, 1.05, -.12], [-.25, .66, .17], Z, 1],
  dvigatel: ['Dvigatel', [-3.6, 2.15, 2.5], [-1.15, .8, 0], { doorR: 0, doorL: 0, hood: 0, clam: 1 }], bagaj: ['Bagaj', [2.6, 2.0, -2.7], [1.6, .55, 0], { doorR: 0, doorL: 0, hood: 1, clam: 0 }],
  hammasi: ['Hammasi ochiq', [4.9, 2.1, -4.7], [0, .85, 0], { doorR: 1, doorL: 1, hood: 1, clam: 1 }],
};
// Vertolyot, samolyot va umumiy kolleksiya ko'rinishlari
const SETS = { car: VIEWS,
  heli: { umumiy: ['360°', [11.5, 3.6, -9.5], [-.4, 2, 0], Z], old: ['Old', [14, 2.4, 0], [0, 2, 0], Z], orqa: ['Orqa', [-14.5, 3, 0], [0, 2.1, 0], Z], yon: ['Yon', [-.3, 2.4, -15.5], [-.3, 2.1, 0], Z], tepa: ['Yuqoridan', [-.3, 16, -.02], [-.3, 1, 0], Z], parrak: ['Parrak', [4.2, 5.6, -4.4], [.1, 3.5, 0], Z], quyruq: ['Quyruq', [-9.2, 3.6, -4.2], [-5.4, 2.4, 0], Z], kabina: ['Kabina', [3.10, 1.70, 0], [4.09, 1.54, 0], Z, 1] },
  plane: { umumiy: ['360°', [13.5, 5.4, -11.5], [-.5, 1.4, 0], Z], old: ['Old', [17, 2.6, 0], [0, 1.5, 0], Z], orqa: ['Orqa', [-17, 3.6, 0], [0, 1.5, 0], Z], yon: ['Yon', [-.3, 2.2, -19], [-.3, 1.6, 0], Z], tepa: ['Yuqoridan', [-.3, 18.5, -.02], [-.3, 1, 0], Z], dvigatel: ['Dvigatel', [-8.6, 3.2, -4.2], [-3.4, 1.7, -.6], Z], old2: ['Kabina ustidan', [5.4, 4.6, -2.6], [2, 2.3, 0], Z], kabina: ['Kabina', [2.0, 2.60, 0], [2.97, 2.44, 0], Z, 1] },
  all: { umumiy: ['Hammasi', [31, 9, -5], [0, 1.2, 1.2], Z], old: ['Old', [32, 4.6, 1.2], [0, 1.6, 1.2], Z], orqa: ['Orqa', [-31, 8, 6], [0, 1.4, 1.2], Z], yon: ['Vertolyot tomondan', [13, 5.5, -25], [0, 1.6, 0], Z], tepa: ['Yuqoridan', [-1, 33, 1.2], [0, 0, 1.2], Z] } };
const NAMES = { all: ['Kolleksiya', 'GEGO kolleksiyasi', 'Mashina, vertolyot, raketa-samolyot'], car: ['Mashina', 'GEGO Super Car', 'Konsept, 3D model'], heli: ['Vertolyot', 'GEGO VH-5 Storm-Raven', 'Ikki vintli vertolyot'], plane: ['Samolyot', 'GEGO B-5 Aero-Vortex', 'Raketa-samolyot'] };
let view = 'umumiy', fly = null, idle = performance.now(), shadowDirty = 3; const goal = { ...Z }, pose = { ...Z }, wheels = ['w0', 'w1', 'w2', 'w3'].map(k => rig[k]);
function apply() {
  const q = k => new THREE.Quaternion().setFromEuler(new THREE.Euler(k * .40, k * .14, -k * 1.24)), l = q(pose.doorL); rig.doorR.quaternion.copy(q(pose.doorR)); rig.doorL.quaternion.set(-l.x, -l.y, l.z, l.w); rig.hood.rotation.z = -pose.hood * .92; rig.clam.rotation.z = -pose.clam * .72;
}
function go(k, now) {
  const [, p, t, o, ins] = SETS[state.veh][k], was = inside; view = k; inside = !!ins; lens(); renderer.toneMappingExposure = inside ? 2.7 : 1.35; Object.assign(goal, o); const T = V3(...t), P = V3(...p); if (!inside) P.sub(T).multiplyScalar(fit).add(T);
  const big = state.veh === 'car' ? 0 : state.veh === 'all' ? 37 : 27; ctl.minDistance = inside ? .2 : big ? 3 : 1.4; ctl.maxDistance = inside ? 1.25 : big || Math.min(13.5, 8.5 * fit); if (!inside && big && P.distanceTo(T) > big) P.sub(T).setLength(big).add(T); ctl.maxPolarAngle = inside ? 2.4 : 1.545;
  if (now || still || was !== inside) { camera.position.copy(P); ctl.target.copy(T); fly = null; ctl.enabled = true; } else { fly = { s: performance.now(), p0: camera.position.clone(), t0: ctl.target.clone(), P, T }; ctl.enabled = false; }
  idle = performance.now(); sync();
}
const PAINTS = { "Ko‘k": 0x1174a6, Qora: 0x050607, Oq: 0xe6eaee, Kulrang: 0x3c444c, Qizil: 0x9c060e, Binafsha: 0x3c0e88, Yashil: 0x055030, Tilla: 0xa87018, Kumush: 0xa9b1b8 };
const CABIN = { "Ko‘k": [0x15171a, 0x101214, 0x0b78d0, 0x1f9cff], Qizil: [0x171313, 0x120f0f, 0xa50f15, 0xff2a20], Oq: [0x5e6165, 0x74777b, 0x2b3036, 0xcfeaff] };
const state = { paint: "Ko‘k", cabin: "Ko‘k", led: true, turbo: false, sound: false, air: false, dims: false, four: false, spin: true, run: false, gear: true, veh: 'car' };
const SW = { led: 'LED yoritish', turbo: 'Turbo rejim', sound: 'Motor ovozi', air: 'Konditsioner', dims: "O‘lchamlar", four: "4 o‘rinli salon", spin: 'Avtomatik aylanish', run: 'Dvigatelni yoqish', gear: 'Shassi' }, SHOW = { car: ['led', 'turbo', 'sound', 'air', 'dims', 'four', 'spin'], heli: ['led', 'run', 'spin'], plane: ['led', 'run', 'gear', 'spin'], all: ['led', 'run', 'spin'] };
const btn = (h, t, c) => { const b = document.createElement('button'); b.type = 'button'; b.className = c || ''; b.append(t); h.append(b); return b; };
let bV = []; const buildViews = () => { $('#views').replaceChildren(); bV = Object.entries(SETS[state.veh]).map(([k, v]) => { const b = btn($('#views'), v[0]); b.id = 'v-' + k; b.onclick = () => { go(k); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }; return [k, b]; }); }; buildViews();
const PARTS = { doorL: 'Chap eshik', doorR: "O‘ng eshik", hood: 'Old bagaj', clam: 'Dvigatel qopqog‘i' };
const bP = Object.entries(PARTS).map(([k, t]) => { const b = btn($('#parts'), t); b.id = 'p-' + k; b.onclick = () => { goal[k] = goal[k] ? 0 : 1; sync(); }; return [k, b]; });
const dot = (host, set, key) => Object.entries(set).map(([k, v]) => { const b = btn(host, '', 'dot'); b.title = k; b.setAttribute('aria-label', k); b.style.setProperty('--c', '#' + new THREE.Color(Array.isArray(v) ? k === 'Oq' ? v[1] : v[2] : v).getHexString()); b.onclick = () => { state[key] = k; sync(); }; return [k, b]; });
const bC = dot($('#paints'), PAINTS, 'paint'), bI = dot($('#cabins'), CABIN, 'cabin');
const bS = Object.entries(SW).map(([k, t]) => { const b = btn($('#switches'), t, 'sw'); b.id = 's-' + k; b.setAttribute('role', 'switch'); b.onclick = () => { state[k] = !state[k]; if (k === 'sound' || k === 'turbo') audio(); sync(); }; return [k, b]; });
$('#more').onclick = () => { const o = $('#panel').classList.toggle('open'); $('#more').setAttribute('aria-expanded', o); };

// Transport almashtirish. Vertolyot va samolyot birinchi kerak bo'lganda quriladi
let air3 = null, fly3 = null; const air = { spin: 0, gear: 1 }, vehB = Object.entries(NAMES).map(([k, v]) => { const b = btn($('#vehs'), v[0]); b.id = 'veh-' + k; b.onclick = () => setVeh(k); return [k, b]; });
async function loadAir() { if (air3) return air3; const { buildHeli, buildPlane } = await import('./aircraft.js'); air3 = { heli: buildHeli(M, small, rig.two), plane: buildPlane(M, small, rig.two) }; for (const k in air3) { air3[k].root.visible = false; scene.add(air3[k].root); air3[k].av.draw({ roll: 0, pitch: 0, kmh: 0, alt: 0, pow: 0, powName: k === 'heli' ? 'Quvvat' : 'Gaz', aux: 1, auxName: k === 'heli' ? 'Parrak' : 'Turbo' }); } return air3; }
async function setVeh(v) {
  if (v !== 'car' && !air3) { const b = $('#veh-' + v), n = b.textContent; b.textContent = 'Yuklanmoqda…'; await new Promise(r => setTimeout(r, 40)); try { await loadAir(); } catch (e) { console.error(e); b.textContent = 'Ochilmadi, qayta bosing'; return; } b.textContent = n; }
  if (drive?.on) return; state.veh = v; state.run = false; Object.assign(state, { turbo: false, sound: false, air: false, dims: false }); audio(); buildViews(); layout(); go('umumiy', true);
}
function layout() { // zal o'lchami, joylashuv, soyalar
  const v = state.veh, all = v === 'all', k = v === 'car' ? 1 : all ? 2.7 : 2.05, ky = v === 'car' ? 1 : 1.75; hall.scale.set(k, ky, k); floor.scale.set(k, k, 1); ring.scale.setScalar(v === 'car' ? 1 : all ? 6.6 : 3.1); car.visible = v === 'car' || all; car.position.set(all ? 3 : 0, 0, all ? -1 : 0); SHD[0].set(car.position.x + .1, car.position.z, car.visible ? 2 : -9, .62);
  if (air3) { for (const [n, i, z, a, b] of [['heli', 1, -9.6, 3.2, .3], ['plane', 2, 10.6, 2.4, 3.6]]) { const r = air3[n].root, on = v === n || all; r.visible = on; r.position.set(0, 0, all ? z : 0); r.quaternion.identity(); SHD[i].set(all ? 0 : -.4, all ? z : 0, on ? a : -9, b); } }
  const f = v === 'car' ? 1 : all ? 7.5 : 3.4; sun.position.set(2 * f, 6 * f, 2.2 * f); Object.assign(sun.shadow.camera, { left: -3 * f, right: 3 * f, top: 3 * f, bottom: -3 * f, near: 1, far: 12 * f }); sun.shadow.camera.updateProjectionMatrix(); sun.shadow.normalBias = .02 * Math.sqrt(f); $('h1').textContent = NAMES[v][1]; $('header p').textContent = NAMES[v][2]; $('#open').hidden = $('#engbox').hidden = v !== 'car'; $('#drive').textContent = go0(); shadowDirty = 3;
}
const go0 = () => ({ car: 'Haydash', all: 'Minib ko‘rish' })[state.veh] || 'Uchish';
const bE = Object.entries(VOICES).map(([k, v]) => { const b = btn($('#eng'), v.name); b.onclick = () => { saveVoice(k); state.sound = true; audio(); sync(); }; return [k, b]; });
function sync() { bE.forEach(([k, b]) => b.setAttribute('aria-pressed', k === getVoice()));
  const m = M.paint, flat = ['Oq', 'Qora', 'Qizil'].includes(state.paint); m.color.setHex(PAINTS[state.paint]); m.metalness = flat ? .1 : .78; m.roughness = flat ? .4 : .3;
  const [a, le, b, c] = CABIN[state.cabin], K = state.led, hdr = (x, h, k) => x.color.setHex(h).multiplyScalar(k); for (const k of ['suede', 'perf']) M[k].color.setHex(a); M.leather.color.setHex(le); M.accent.color.setHex(b); M.stitch.color.setHex(state.cabin === 'Oq' ? 0x3a4046 : c);
  hdr(M.led, 0xd4eeff, K ? 3 : .12); hdr(M.edge, 0x159cff, K ? 1.7 : .05); hdr(M.cabin, c, K ? 1.9 : .05); M.tail.color.setRGB(1, .004, .012).multiplyScalar(K ? 3.2 : .1); M.tailGlow.color.setRGB(.10, .001, .002).multiplyScalar(K ? 1 : .15); for (const k of ['dWord', 'dWide', 'dLogo']) M[k].color.setRGB(.85, .95, 1.1).multiplyScalar(K ? 1.5 : .35); hdr(M.dCabWord, c, K ? 1.4 : .3); hdr(M.dCabLogo, c, K ? 1.4 : .3); M.dPrint.color.setScalar(.7); M.stars.color.setScalar(K ? 1.2 : .1); light.glow.value.setHex(c).multiplyScalar(!K ? 0 : state.cabin === 'Oq' ? 5 : 26);
  rig.two.position.x = meta.rigs.two[0] + (state.four ? .18 : 0); rig.four.visible = state.four; dims.visible = state.dims; airP.visible = state.air; glowM.color.set(state.turbo ? 0xff5a30 : 0x8fd6ff).multiplyScalar(1.6);
  if (air3) for (const k in air3) { air3[k].skin.color.copy(M.paint.color); } vehB.forEach(([k, b]) => b.setAttribute('aria-pressed', k === state.veh)); bS.forEach(([k, b]) => b.hidden = !SHOW[state.veh].includes(k));
  bV.forEach(([k, b]) => b.setAttribute('aria-pressed', k === view)); bP.forEach(([k, b]) => b.setAttribute('aria-pressed', !!goal[k])); bC.forEach(([k, b]) => b.setAttribute('aria-pressed', k === state.paint)); bI.forEach(([k, b]) => b.setAttribute('aria-pressed', k === state.cabin)); bS.forEach(([k, b]) => b.setAttribute('aria-checked', state[k])); shadowDirty = 3;
}
// Dvigatel ovozi: tanlangan motor joyida gaz beradi va popkorn otadi
let au; const rev = blipper(); function audio() {
  try {
    if (!au && state.sound) { const x = new (window.AudioContext || window.webkitAudioContext)(), c = x.createDynamicsCompressor(), g = x.createGain(); g.gain.value = 0; g.connect(c).connect(x.destination); au = { x, g, e: makeEngine(x, g) }; }
    if (!au) return; if (state.sound) { au.x.resume(); au.e.voice(getVoice()); rev.reset(); } au.g.gain.setTargetAtTime(state.sound ? .8 : 0, au.x.currentTime, .12);
  } catch (e) { console.error(e); state.sound = false; }
}
ctl.addEventListener('start', () => { idle = Infinity; $('#hint').classList.add('gone'); }); ctl.addEventListener('end', () => idle = performance.now());
renderer.domElement.addEventListener('pointerdown', () => { if (fly) { fly = null; ctl.enabled = true; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) au?.x.suspend(); else if (state.sound) au?.x.resume(); });
// Haydash va uchish rejimi birinchi bosilganda yuklanadi
async function startDrive(veh = state.veh) {
  if (drive?.busy || drive?.on) return; if (typeof veh !== 'string') veh = state.veh; const b = $('#drive'), pick = veh === 'all'; if (pick) veh = 'car'; drive ||= { busy: true }; b.textContent = 'Trassa tayyorlanmoqda…'; await new Promise(r => setTimeout(r, 60));
  try {
    if (drive.busy) { const { createDrive } = await import('./drive.js'); renderer.toneMapping = THREE.NoToneMapping; const d = createDrive({ renderer, camera, car, body, rig, M, small, canvas: renderer.domElement, gfx }); renderer.toneMapping = THREE.ACESFilmicToneMapping; d.onExit = stopDrive; d.onPick = () => picker(true); drive = d; }
    await loadAir(); if (!fly3) { const { createFly } = await import('./fly.js'); fly3 = createFly({ renderer, camera, drive, air: air3, small, canvas: renderer.domElement, gfx, M }); fly3.onExit = stopDrive; fly3.onPick = () => picker(true); }
    state.run = state.sound = state.turbo = state.air = state.dims = false; audio(); speed = 0; wheels.forEach(w => w.rotation.set(0, 0, 0)); Object.assign(goal, Z); Object.assign(pose, Z); apply(); sync(); fly = null; ctl.enabled = false; car.visible = true; car.position.set(0, 0, 0); drive.on = true; drive.enter(); fly3.park(); for (const k in air3) air3[k].root.visible = true; seen = 0; light.glow.value.multiplyScalar(.35); bloom.threshold = 1.6; bloom.strength = .16; if (veh !== 'car') ride(veh); size(); if (pick) picker(true);
  } catch (e) { console.error(e); if (!drive?.scene) drive = null; b.textContent = 'Trassa ochilmadi, qayta bosing'; return; } b.textContent = go0();
}
// Maydonda transport almashtirish
function ride(v) { picker(false); if (fly3.on) { if (fly3.s.kind === v) return; fly3.leave(); } else if (v === 'car') return; else drive.pause(); if (v === 'car') drive.resume(); else fly3.enter(v); }
function picker(v) { $('#pick').hidden = !v; }
for (const [k, n] of [['car', 'Mashina'], ['heli', 'Vertolyot'], ['plane', 'Raketa-samolyot']]) btn($('#pick'), n).onclick = () => ride(k); btn($('#pick'), 'Yopish').onclick = () => picker(false);
function stopDrive() { picker(false); gfx.mark(); if (fly3?.on) { fly3.leave(); drive.resume(); } drive.exit(); drive.on = false; scene.add(car); for (const k in air3) { air3[k].root.quaternion.identity(); scene.add(air3[k].root); } bloom.threshold = .8; bloom.strength = .34; inside = false; layout(); size(); sync(); go('umumiy', true); }
$('#drive').onclick = () => startDrive();
// Ba'zi telefonlarda effektlar qora ekran beradi: shunda oddiy chizishga o'tiladi
function draw(s, dt) { if (lite) return renderer.render(s, camera); rp.scene = s; fin.uniforms.ex.value = renderer.toneMappingExposure; comp.render(dt); }
function isBlack() { const g = renderer.getContext(), w = g.drawingBufferWidth, h = g.drawingBufferHeight, p = new Uint8Array(4); let m = 0; for (let i = 1; i < 8; i++) for (let j = 1; j < 8; j++) { g.readPixels(w * i / 8 | 0, h * j / 8 | 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p); m = Math.max(m, p[0], p[1], p[2]); } return m < 14; }
renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); let again = false; try { again = !localStorage.gegoLite; localStorage.gegoLite = '1'; } catch { } if (again) location.reload(); else { const l = $('#load') || Object.assign(document.createElement('div'), { id: 'load' }); l.textContent = 'Telefon xotirasi yetmadi. Boshqa ilovalarni yopib, sahifani yangilang.'; stage.append(l); } });
let last = 0, speed = 0; const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
function frame(now) {
  const raw = now - last, dt = Math.min(.05, raw / 1000); last = now;
  // Avto: FPS tushsa avval effektlarni, eng oxirida aniqlikni kamaytiradi; zaxira bo'lsa oshirib ko'radi
  if (raw > 1 && raw < 400) { gfx.ms += (raw - gfx.ms) * .06; if (++seen > 100 && gfx.mode < 0) { if (gfx.ms > 21) { if (gfx.q > 0) { cap = gfx.q - 1; gfx.use(gfx.q - 1); } else if (gfx.ms > 27 && trim > .7) { trim *= .88; seen = 0; dpr = pix(); size(); } } else if (seen > 420 && gfx.ms < 17.6 && gfx.q < cap) gfx.use(gfx.q + 1); } }
  if (drive?.on) { const m = fly3?.on ? fly3 : drive; m.frame(now, dt); if (m === drive) fly3?.idle(dt); renderer.toneMappingExposure = m.exposure(); renderer.shadowMap.needsUpdate = true; draw(drive.scene, dt); return; }
  if (fly) { const t = Math.min(1, (now - fly.s) / 1300), e = ease(t); camera.position.lerpVectors(fly.p0, fly.P, e); if (!inside) { const r = fly.p0.clone().sub(fly.t0).length() * (1 - e) + fly.P.clone().sub(fly.T).length() * e, c = V3().lerpVectors(fly.t0, fly.T, e), d = camera.position.clone().sub(c); if (d.length() > .05) camera.position.copy(c).add(d.setLength(Math.max(d.length(), r * .8))); camera.position.y = Math.max(camera.position.y, .3); } ctl.target.lerpVectors(fly.t0, fly.T, e); camera.lookAt(ctl.target); if (t === 1) { fly = null; ctl.enabled = true; idle = now; } }
  let mv = false; for (const k in goal) { const d = goal[k] - pose[k]; if (Math.abs(d) > .0005) { pose[k] += still ? d : Math.sign(d) * Math.min(Math.abs(d), dt * (.25 + 1.6 * Math.sqrt(Math.abs(d)))); mv = true; } } if (mv) { apply(); shadowDirty = 3; }
  ctl.autoRotate = state.spin && !still && !inside && !fly && now - idle > 3500; ctl.autoRotateSpeed = .7; if (!fly) ctl.update(); floor.visible = !inside;
  speed += ((state.turbo ? 26 : 0) - speed) * Math.min(1, dt * 1.6); if (speed > .02) wheels.forEach(w => w.rotation.z -= speed * dt);
  if (au && state.sound) { const e = rev.step(dt, state.turbo); au.e.tick(dt, e.rpm, e.thr); }
  if (air3 && state.veh !== 'car') { air.spin += ((state.run ? 1 : 0) - air.spin) * Math.min(1, dt * .6); air.gear += Math.sign((state.gear ? 1 : 0) - air.gear) * Math.min(Math.abs((state.gear ? 1 : 0) - air.gear), dt * .6); const o = { spin: air.spin < .004 ? 0 : air.spin, fire: air.spin * .7, gear: air.gear, night: false, lamp: state.led }; for (const k in air3) if (air3[k].root.visible) air3[k].tick(now / 1000, o, dt); if (air.spin > .01 || Math.abs(air.gear - (state.gear ? 1 : 0)) > .01) shadowDirty = 1; }
  if (airP.visible) { as.forEach((a, i) => { const t = (a[1] + now / 2600) % 1; ap.set([.77 - t * .75, .74 + Math.sin(t * 3 + a[2] * 6) * .05 * t + a[3] * .05, a[0] + a[2] * .22 * t], i * 3); }); airP.geometry.attributes.position.needsUpdate = true; }
  if (dims.visible) for (const g of dims.children) { const { s, ax, v } = g.userData, k = Math.min(1.7, fit); g.visible = camera.position[ax] * v > 0; s.scale.set(.95 * k, .166 * k, 1); }
  if (shadowDirty > 0) { renderer.shadowMap.needsUpdate = true; shadowDirty--; } draw(scene, dt);
}
{ const h = $('#gfx'); const bs = gfx.names.map((n, i) => { const b = btn(h, n); b.onclick = () => { gfx.set(i - 1); m(); }; return b; }), m = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', i - 1 === gfx.mode)); m(); gfx.mark = m; }
size(); go('umumiy', true); ro.observe(stage); requestAnimationFrame(t => { last = t; frame(t); if (!lite && isBlack()) { lite = true; frame(t); } $('#load').remove(); idle = performance.now(); renderer.setAnimationLoop(frame); });
if (location.hostname === 'localhost') window.__g = { get fly() { return fly3; }, get air3() { return air3; }, setVeh, ride, get drive() { return drive; }, startDrive, stopDrive, isBlack, gfx, scene, M, light, rig, go, state, sync, pose, apply, goal, camera, ctl, frame, renderer };
