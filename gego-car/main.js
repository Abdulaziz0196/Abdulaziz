import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { buildCar, DIM } from './car.js';
import { wordTex, shieldTex, label } from './textures.js';

const $ = s => document.querySelector(s), stage = $('#stage'), small = Math.min(innerWidth, innerHeight) < 700;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const renderer = new THREE.WebGLRenderer({ canvas: $('#c'), powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.75 : 2)); renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(); scene.background = new THREE.Color(0x05080c); scene.fog = new THREE.Fog(0x05080c, 17, 42);
const camera = new THREE.PerspectiveCamera(34, 1, .04, 60);
const ctl = new OrbitControls(camera, renderer.domElement); ctl.enableDamping = true; ctl.dampingFactor = .07; ctl.enablePan = false; ctl.rotateSpeed = .75;

// Aks etadigan studiya yorug'ligi
{
  const e = new THREE.Scene(); e.background = new THREE.Color(0x1b2229);
  const strip = (w, h, x, y, z, c, k) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, .5, 0); e.add(m); };
  strip(7, 1.5, 0, 6, 0, 0xffffff, 7); strip(7, .5, 0, 5, 3.6, 0xdff2ff, 9); strip(7, .5, 0, 5, -3.6, 0xdff2ff, 9);
  strip(9, .35, 0, 2.3, 7, 0xd4ecff, 7); strip(9, .35, 0, 2.3, -7, 0xd4ecff, 7); strip(3.5, 1.3, 8, 3.4, 0, 0xffffff, 5); strip(3.5, 1.3, -8, 3.4, 0, 0xffffff, 5);
  for (const [x, z] of [[6, 5], [6, -5], [-6, 5], [-6, -5], [0, 8], [0, -8]]) strip(.22, 4, x, 2.4, z, 0xa8dcff, 6);
  const f = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: 0x11171d })); f.rotation.x = -Math.PI / 2; f.position.y = -.6; e.add(f);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(e, .012).texture;
}
const sun = new THREE.DirectionalLight(0xffffff, 1.5); sun.position.set(2, 6, 2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -.0004; sun.shadow.normalBias = .02;
Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 1, far: 12 }); scene.add(sun);

scene.add(new THREE.HemisphereLight(0xe2f0ff, 0x1a2530, .9));
const C = buildCar(small ? .85 : 1); scene.add(C.car);
// Yopishqoq soya
{ const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); g.filter = 'blur(16px)'; g.fillStyle = '#000'; g.fillRect(36, 62, 184, 132); const m = new THREE.Mesh(new THREE.PlaneGeometry(6.3, 3.6), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, opacity: .85, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = .006; m.renderOrder = 1; scene.add(m); }
// Yaltiroq pol
const floor = new Reflector(new THREE.CircleGeometry(26, 64), { textureWidth: small ? 640 : 1024, textureHeight: small ? 640 : 1024, clipBias: .002, shader: {
  name: 'GegoFloor', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null } },
  vertexShader: 'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){u=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(w,1.);}',
  fragmentShader: `uniform sampler2D tDiffuse;varying vec4 u;varying vec3 w;
  void main(){vec2 p=u.xy/u.w;vec3 r=vec3(0.);float k=.0019,h=fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5;for(int i=-2;i<=2;i++)for(int j=-2;j<=2;j++)r+=min(texture2D(tDiffuse,p+vec2(float(i)+h,(float(j)+h)*1.7)*k).rgb,vec3(3.));r/=25.;
  float d=length(w.xz);vec2 g=abs(fract(w.xz/1.6)-.5);float s=smoothstep(.497,.4995,max(g.x,g.y));
  float f=pow(1.-abs(normalize(cameraPosition-w).y),2.5);vec3 b=mix(vec3(.018,.024,.031),vec3(.004,.006,.009),smoothstep(2.,10.,d));
  vec3 c=b*(1.-.6*s)+r*(.2+.45*f);gl_FragColor=vec4(mix(c,vec3(.0015,.0024,.0037),smoothstep(10.,24.,d)),1.);}` } });
floor.rotation.x = -Math.PI / 2; scene.add(floor);
const glowM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fd6ff).multiplyScalar(1.8) });
const ring = new THREE.Mesh(new THREE.RingGeometry(3.02, 3.06, 160), glowM); ring.rotation.x = -Math.PI / 2; ring.position.y = .008; scene.add(ring);
// Zal devorlari
const hall = new THREE.Group(); scene.add(hall);
for (let i = 0; i < 14; i++) { const a = i / 14 * Math.PI * 2 + .22, m = new THREE.Mesh(new THREE.BoxGeometry(.06, 7, .06), new THREE.MeshBasicMaterial({ color: 0x2b7fb3, fog: false })); m.position.set(Math.cos(a) * 15, 3.5, Math.sin(a) * 15); hall.add(m); }
for (const [a, big] of [[Math.PI, 1], [0, 1], [Math.PI / 2, 1], [-Math.PI / 2, 1]]) { const g = new THREE.Group(); const w = new THREE.Mesh(new THREE.PlaneGeometry(3.4, .64), new THREE.MeshBasicMaterial({ map: wordTex('#bfe6ff'), transparent: true, opacity: .5 })); const s = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), new THREE.MeshBasicMaterial({ map: shieldTex('#bfe6ff'), transparent: true, opacity: .5 })); s.position.y = 1; g.add(w, s); g.position.set(Math.cos(a) * 14.8, 2.9, Math.sin(a) * 14.8); g.scale.setScalar(1.35); g.lookAt(0, 2.9, 0); hall.add(g); }

// O'lchamlar
const dims = new THREE.Group(); dims.visible = false; scene.add(dims); {
  const m = new THREE.LineBasicMaterial({ color: 0xffffff }), L = (a, b, t, off, at = .5) => { const g = new THREE.Group(); dims.add(g);
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), o = new THREE.Vector3(...off).multiplyScalar(.07), p = [A, B, A.clone().add(o), A.clone().sub(o), B.clone().add(o), B.clone().sub(o)];
    g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(p), m)); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: label(t), depthTest: false, transparent: true })); s.scale.set(.95, .166, 1); s.position.lerpVectors(A, B, at); s.renderOrder = 9; g.add(s); g.userData = { s, ax: off[2] || !a[0] ? 'z' : 'x', v: off[2] || !a[0] ? a[2] : a[0] };
  };
  for (const s of [1, -1]) { L([2.475, .03, 1.5 * s], [-2.275, .03, 1.5 * s], 'Uzunligi 4 750 mm', [0, 0, 1]); L([1.428, .03, 1.2 * s], [-1.428, .03, 1.2 * s], 'Bazasi 2 856 mm', [0, 0, 1], .8); }
  L([2.75, .03, 1], [2.75, .03, -1], 'Eni 2 000 mm', [1, 0, 0]); L([-2.6, .03, -1], [-2.6, .03, 1], 'Eni 2 000 mm', [1, 0, 0]); L([0, 0, 1.25], [0, 1.26, 1.25], '1 260 mm', [1, 0, 0]); L([0, 0, -1.25], [0, 1.26, -1.25], '1 260 mm', [1, 0, 0]);
}
// Konditsioner havosi
const N = 90, air = new THREE.Points(new THREE.BufferGeometry(), new THREE.PointsMaterial({ color: 0x8fdcff, size: .011, transparent: true, opacity: .75, depthWrite: false })), ap = new Float32Array(N * 3), as = Array.from({ length: N }, (_, i) => [[-.61, -.13, .16, .61][i % 4], Math.random(), Math.random() - .5, Math.random() - .5]);
air.geometry.setAttribute('position', new THREE.BufferAttribute(ap, 3)); air.frustumCulled = false; air.visible = false; scene.add(air);

// Kadr va porlash
const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }), comp = new EffectComposer(renderer, rt), bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .3, .5, .92);
comp.addPass(new RenderPass(scene, camera)); comp.addPass(bloom); comp.addPass(new OutputPass());
let fit = 1, inside = false;
function size() { const w = stage.clientWidth, h = stage.clientHeight; renderer.setSize(w, h, false); comp.setPixelRatio(renderer.getPixelRatio()); comp.setSize(w, h); camera.aspect = w / h; fit = w < h ? 1.12 / camera.aspect : Math.max(1, 1.5 / camera.aspect); lens(); }
function lens() { const a = camera.aspect; camera.fov = inside ? (a < 1 ? 84 : 62) : a < 1 ? 42 : 34; camera.updateProjectionMatrix(); }
const ro = new ResizeObserver(() => { size(); if (!inside) go(view, true); });

// Ko'rinishlar: kamera, nishon, ochiq qismlar
const Z = { doorR: 0, doorL: 0, hood: 0, clam: 0 };
const VIEWS = {
  umumiy: ['360°', [4.35, 1.45, -3.95], [0, .5, 0], Z], old: ['Old', [5.0, .95, 0], [0, .52, 0], Z], orqa: ['Orqa', [-4.9, 1.25, 2.4], [0, .55, 0], Z],
  yon: ['Yon', [0, .8, -6.4], [0, .58, 0], Z], tepa: ['Yuqoridan', [.01, 7.2, -.02], [0, .4, 0], Z], eshik: ['Eshiklar', [4.6, 1.75, -4.6], [0, .85, 0], { doorR: 1, doorL: 1, hood: 0, clam: 0 }],
  salon: ['Salon', [-.34, 1.03, 0], [.75, .76, 0], Z, 1], orindiq: ["O‘rindiqlar", [-.15, 1.15, -2.7], [.02, .55, 0], { doorR: 0, doorL: 1, hood: 0, clam: 0 }],
  dvigatel: ['Dvigatel', [-3.6, 2.15, 2.5], [-1.15, .8, 0], { doorR: 0, doorL: 0, hood: 0, clam: 1 }], bagaj: ['Bagaj', [2.6, 2.0, -2.7], [1.6, .55, 0], { doorR: 0, doorL: 0, hood: 1, clam: 0 }],
  hammasi: ['Hammasi ochiq', [4.9, 2.1, -4.7], [0, .85, 0], { doorR: 1, doorL: 1, hood: 1, clam: 1 }],
};
let view = 'umumiy', fly = null, idle = performance.now(), shadowDirty = 3; const goal = { ...Z };
function go(k, now) {
  const [, p, t, o, ins] = VIEWS[k]; view = k; inside = !!ins; lens(); Object.assign(goal, o); const T = new THREE.Vector3(...t), P = new THREE.Vector3(...p); if (!inside) P.sub(T).multiplyScalar(fit).add(T);
  ctl.minDistance = inside ? .2 : 1.4; ctl.maxDistance = inside ? 1.2 : Math.min(13.5, 8.5 * fit); ctl.maxPolarAngle = inside ? 2.4 : 1.545;
  if (now || still) { camera.position.copy(P); ctl.target.copy(T); fly = null; } else { fly = { s: performance.now(), p0: camera.position.clone(), t0: ctl.target.clone(), P, T }; ctl.enabled = false; }
  idle = performance.now(); sync();
}
const PAINTS = { "Ko‘k": 0x066a86, Qora: 0x07090b, Oq: 0xe6eaee, Kulrang: 0x4d565f, Qizil: 0xa80a12, Binafsha: 0x4a12a0, Yashil: 0x06683c, Tilla: 0xb07a1c, Kumush: 0xa9b1b8 };
const CABIN = { "Ko‘k": [0x14171b, 0x1187d8, 0x25a8ff], Qizil: [0x17100f, 0xb3141a, 0xff3a30], Oq: [0xb9bdc0, 0x30363c, 0xd9f0ff] };
const state = { paint: "Ko‘k", cabin: "Ko‘k", led: true, turbo: false, sound: false, air: false, dims: false, four: false, spin: true };
const SW = { led: 'LED yoritish', turbo: 'Turbo rejim', sound: 'Sport ovoz', air: 'Konditsioner', dims: "O‘lchamlar", four: "4 o‘rinli salon", spin: 'Avtomatik aylanish' };
const btn = (h, t, c) => { const b = document.createElement('button'); b.type = 'button'; b.className = c || ''; b.append(t); h.append(b); return b; };
const bV = Object.entries(VIEWS).map(([k, v]) => { const b = btn($('#views'), v[0]); b.id = 'v-' + k; b.onclick = () => { go(k); b.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); }; return [k, b]; });
const PARTS = { doorL: 'Chap eshik', doorR: "O‘ng eshik", hood: 'Old bagaj', clam: 'Dvigatel qopqog‘i' };
const bP = Object.entries(PARTS).map(([k, t]) => { const b = btn($('#parts'), t); b.id = 'p-' + k; b.onclick = () => { goal[k] = goal[k] ? 0 : 1; sync(); }; return [k, b]; });
const dot = (host, set, key) => Object.entries(set).map(([k, v]) => { const b = btn(host, '', 'dot'); b.title = k; b.setAttribute('aria-label', k); b.style.setProperty('--c', '#' + new THREE.Color(Array.isArray(v) ? v[1] === 0x30363c ? v[0] : v[1] : v).getHexString()); b.onclick = () => { state[key] = k; sync(); }; return [k, b]; });
const bC = dot($('#paints'), PAINTS, 'paint'), bI = dot($('#cabins'), CABIN, 'cabin');
const bS = Object.entries(SW).map(([k, t]) => { const b = btn($('#switches'), t, 'sw'); b.id = 's-' + k; b.setAttribute('role', 'switch'); b.onclick = () => { state[k] = !state[k]; if (k === 'sound' || k === 'turbo') audio(); sync(); }; return [k, b]; });
$('#more').onclick = () => { const o = $('#panel').classList.toggle('open'); $('#more').setAttribute('aria-expanded', o); };

function sync() {
  const M = C.M, m = M.paint, flat = ['Oq', 'Qora', 'Qizil'].includes(state.paint); m.color.setHex(PAINTS[state.paint]); m.metalness = flat ? .15 : .72; m.roughness = flat ? .42 : .34;
  const [a, b, c] = CABIN[state.cabin]; M.seat.color.setHex(a); M.accent.color.setHex(b);
  const K = state.led ? 1 : 0; M.led.color.set(0xc9ecff).multiplyScalar(K ? 2.4 : .12); M.cabin.color.setHex(c).multiplyScalar(K ? 1.35 : .06); M.tail.color.setRGB(1, .012, .008).multiplyScalar(K ? 1.35 : .12); C.glow.forEach(g => g.material.color.setScalar(K ? 1.7 : .3));
  C.two.visible = !state.four; C.four.visible = state.four; dims.visible = state.dims; air.visible = state.air; glowM.color.set(state.turbo ? 0xff5a30 : 0x8fd6ff).multiplyScalar(1.8);
  bV.forEach(([k, b]) => b.setAttribute('aria-pressed', k === view)); bP.forEach(([k, b]) => b.setAttribute('aria-pressed', !!goal[k])); bC.forEach(([k, b]) => b.setAttribute('aria-pressed', k === state.paint)); bI.forEach(([k, b]) => b.setAttribute('aria-pressed', k === state.cabin)); bS.forEach(([k, b]) => b.setAttribute('aria-checked', state[k])); shadowDirty = 3;
}
// Dvigatel ovozi brauzerda sintez qilinadi
let au; function audio() {
  try {
    if (!au && state.sound) {
      const x = new (window.AudioContext || window.webkitAudioContext)(), g = x.createGain(), f = x.createBiquadFilter(), lfo = x.createOscillator(), lg = x.createGain(); f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = 0; g.connect(f).connect(x.destination);
      const o = [1, 1.5, 2.01, .5].map((r, i) => { const q = x.createOscillator(), a = x.createGain(); q.type = i === 3 ? 'square' : 'sawtooth'; q.frequency.value = 46 * r; a.gain.value = [.5, .25, .2, .35][i]; q.connect(a).connect(g); q.start(); return [q, r]; }); lfo.frequency.value = 13; lg.gain.value = 3; lfo.connect(lg); o.forEach(([q]) => lg.connect(q.frequency)); lfo.start(); au = { x, g, f, o };
    }
    if (!au) return; au.x.resume(); const t = au.x.currentTime, hz = state.turbo ? 128 : 46; au.g.gain.setTargetAtTime(state.sound ? .2 : 0, t, .15); au.f.frequency.setTargetAtTime(state.turbo ? 1500 : 420, t, .5); au.o.forEach(([q, r]) => q.frequency.setTargetAtTime(hz * r, t, .55));
  } catch { state.sound = false; }
}
ctl.addEventListener('start', () => { idle = Infinity; $('#hint').classList.add('gone'); }); ctl.addEventListener('end', () => idle = performance.now());
renderer.domElement.addEventListener('pointerdown', () => { if (fly) { fly = null; ctl.enabled = true; } });
document.addEventListener('visibilitychange', () => { if (document.hidden) au?.x.suspend(); else if (state.sound) au?.x.resume(); });
let last = 0, speed = 0; const ease = t => t < .5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;
function frame(now) {
  const dt = Math.min(.05, (now - last) / 1000); last = now;
  if (fly) { const t = Math.min(1, (now - fly.s) / 1300), e = ease(t); camera.position.lerpVectors(fly.p0, fly.P, e); if (!inside) { const r = fly.p0.clone().sub(fly.t0).length() * (1 - e) + fly.P.clone().sub(fly.T).length() * e, c = new THREE.Vector3().lerpVectors(fly.t0, fly.T, e), d = camera.position.clone().sub(c); if (d.length() > .05) camera.position.copy(c).add(d.setLength(Math.max(d.length(), r * .8))); camera.position.y = Math.max(camera.position.y, .3); } ctl.target.lerpVectors(fly.t0, fly.T, e); camera.lookAt(ctl.target); if (t === 1) { fly = null; ctl.enabled = true; idle = now; } }
  let mv = false; for (const k in goal) { const d = goal[k] - C.pose[k]; if (Math.abs(d) > .0005) { C.pose[k] += still ? d : Math.sign(d) * Math.min(Math.abs(d), dt * (.25 + 1.6 * Math.sqrt(Math.abs(d)))); mv = true; } } if (mv) { C.apply(); shadowDirty = 3; }
  ctl.autoRotate = state.spin && !still && !inside && !fly && now - idle > 2500; ctl.autoRotateSpeed = .7; if (!fly) ctl.update();
  speed += ((state.turbo ? 26 : 0) - speed) * Math.min(1, dt * 1.6); if (speed > .02) C.wheels.forEach(w => w.rotation.z -= speed * dt * w.parent.scale.z);
  if (air.visible) { as.forEach((a, i) => { const t = (a[1] + now / 2600) % 1; ap.set([.77 - t * .75, .72 + Math.sin(t * 3 + a[2] * 6) * .05 * t + a[3] * .05, a[0] + a[2] * .22 * t], i * 3); }); air.geometry.attributes.position.needsUpdate = true; }
  if (dims.visible) for (const g of dims.children) { const { s, ax, v } = g.userData, k = Math.min(1.7, fit); g.visible = camera.position[ax] * v > 0; s.scale.set(.95 * k, .166 * k, 1); }
  if (shadowDirty > 0) { renderer.shadowMap.needsUpdate = true; shadowDirty--; } comp.render(dt);
}
size(); go('umumiy', true); ro.observe(stage); requestAnimationFrame(t => { last = t; frame(t); $('#load').remove(); renderer.setAnimationLoop(frame); });
if (location.hostname === 'localhost') window.__g = { go, state, sync, C, goal, camera, ctl, frame, renderer };
