/** «Penalti 3D» sahnasi: stadion, ikki futbolchi, to'p. Faqat o'yin ochilganda yuklanadi (alohida fayl). */
import * as T from 'three';

const GW = 3.2, GH = 2.5, BALL = 0.21, SPOT = 8;
const ZX = [-2.1, 0, 2.1], ZY = [0.5, 1.9];
export const target = (z: number) => new T.Vector3(ZX[z % 3], ZY[z < 3 ? 0 : 1], 0);
export type View = 'home' | 'shoot' | 'dive';
const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches;
const ease = (x: number) => x * x * (3 - 2 * x), lerp = (a: number, b: number, x: number) => a + (b - a) * x;

function canvasTex(w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
}
const glowTex = (rgb: string) => canvasTex(128, 128, c => { const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, `rgba(${rgb},1)`); g.addColorStop(0.25, `rgba(${rgb},.45)`); g.addColorStop(1, `rgba(${rgb},0)`); c.fillStyle = g; c.fillRect(0, 0, 128, 128); });

/** Futbolchi: bo'yi 1.82 m, tizza va tirsaklari bukiladi. keeper = darvozabon (qo'lqop, uzun yeng) */
function player(o: { shirt: number; trim: number; shorts: number; sock: number; skin: number; hair: number; no: string; keeper?: boolean }) {
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const cloth = (c: number) => new T.MeshStandardMaterial({ color: c, roughness: 0.78 }), shirt = cloth(o.shirt), trim = cloth(o.trim), shorts = cloth(o.shorts), sock = cloth(o.sock), skin = new T.MeshStandardMaterial({ color: o.skin, roughness: 0.55 }), hair = new T.MeshStandardMaterial({ color: o.hair, roughness: 0.9 }), boot = new T.MeshStandardMaterial({ color: 0x15181f, roughness: 0.35 }), glove = new T.MeshStandardMaterial({ color: o.keeper ? 0xf4f6ff : o.skin, roughness: 0.6 }), eye = new T.MeshStandardMaterial({ color: 0x17110e, roughness: 0.2 }), glove0 = new T.MeshStandardMaterial({ color: 0xf3f0ea, roughness: 0.3 });
  const add = (q: T.Object3D, geo: T.BufferGeometry, m: T.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => { const e = new T.Mesh(geo, m); e.position.set(x, y, z); e.scale.set(sx, sy, sz); e.castShadow = true; q.add(e); return e; };
  const lathe = (q0: [number, number][], n = 22, pts = q0[0][1] > q0[q0.length - 1][1] ? [...q0].reverse() : q0) => new T.LatheGeometry(new T.SplineCurve(pts.map(q => new T.Vector2(q[0], q[1]))).getPoints(22), n);
  add(body, lathe([[0.001, 0.9], [0.15, 0.9], [0.165, 0.98], [0.15, 1.1], [0.178, 1.28], [0.19, 1.4], [0.15, 1.485], [0.07, 1.53], [0.058, 1.54]]), shirt, 0, 0, 0, 1.06, 1, 0.68);
  add(body, new T.TorusGeometry(0.063, 0.014, 8, 20), trim, 0, 1.535, 0).rotation.x = Math.PI / 2;
  add(body, lathe([[0.001, 0.8], [0.15, 0.79], [0.172, 0.86], [0.158, 0.97], [0.15, 0.985]]), shorts, 0, 0, 0, 1.08, 1, 0.76);
  const no = new T.Mesh(new T.CylinderGeometry(0.182, 0.17, 0.27, 16, 1, true, Math.PI - 0.62, 1.24), new T.MeshStandardMaterial({ map: canvasTex(128, 128, c => { c.clearRect(0, 0, 128, 128); c.fillStyle = '#fff'; c.font = '900 104px Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.no, 64, 70); }), transparent: true, roughness: 0.7 })); no.position.y = 1.27; no.scale.set(1.09, 1, 0.75); body.add(no);
  add(body, new T.CylinderGeometry(0.05, 0.058, 0.12, 14), skin, 0, 1.57, 0);
  const head = new T.Group(); head.position.y = 1.6; body.add(head); const ball = new T.SphereGeometry(1, 22, 18);
  add(head, ball, skin, 0, 0.115, 0.005, 0.09, 0.12, 0.103); add(head, ball, skin, 0, 0.062, 0.018, 0.07, 0.07, 0.078); add(head, new T.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.52), hair, 0, 0.135, -0.012, 0.097, 0.115, 0.108); add(head, ball, hair, 0, 0.1, -0.05, 0.085, 0.085, 0.065);
  for (const k of [-1, 1]) { add(head, ball, skin, k * 0.091, 0.108, -0.004, 0.014, 0.028, 0.02); add(head, ball, glove0, k * 0.033, 0.12, 0.09, 0.016, 0.01, 0.012); add(head, ball, eye, k * 0.033, 0.12, 0.098, 0.008, 0.008, 0.006); add(head, ball, hair, k * 0.034, 0.142, 0.095, 0.02, 0.004, 0.008); } add(head, ball, skin, 0, 0.098, 0.11, 0.012, 0.02, 0.016); add(head, ball, new T.MeshStandardMaterial({ color: 0x9a4a40, roughness: 0.6 }), 0, 0.052, 0.09, 0.022, 0.004, 0.006);
  const elbows: T.Group[] = [], knees: T.Group[] = [];
  const arm = (k: number) => {
    const a = new T.Group(); a.position.set(k * 0.2, 1.43, 0); body.add(a); add(a, ball, shirt, 0, 0, 0, 0.068, 0.07, 0.068); add(a, new T.CylinderGeometry(0.063, 0.062, 0.19, 14), shirt, 0, -0.09, 0); add(a, new T.CylinderGeometry(0.063, 0.063, 0.018, 14), trim, 0, -0.185, 0); add(a, new T.CylinderGeometry(0.046, 0.038, 0.16, 12), o.keeper ? shirt : skin, 0, -0.23, 0);
    const e = new T.Group(); e.position.y = -0.3; a.add(e); elbows.push(e); add(e, ball, o.keeper ? shirt : skin, 0, 0, 0, 0.04, 0.04, 0.04); add(e, new T.CylinderGeometry(0.041, 0.028, 0.25, 12), o.keeper ? shirt : skin, 0, -0.125, 0); const w = o.keeper ? 1.5 : 1; add(e, ball, glove, 0, -0.3, 0, 0.036 * w, 0.055 * w, 0.022 * w); add(e, ball, glove, -k * 0.034 * w, -0.28, 0.012, 0.012 * w, 0.03 * w, 0.013 * w); if (o.keeper) add(e, new T.CylinderGeometry(0.042, 0.04, 0.06, 12), trim, 0, -0.235, 0); return a;
  };
  const leg = (k: number) => {
    const a = new T.Group(); a.position.set(k * 0.092, 0.88, 0); body.add(a); add(a, lathe([[0.001, 0.02], [0.09, 0], [0.105, -0.12], [0.106, -0.25], [0.07, -0.252]], 16), shorts, 0, 0, 0); add(a, ball, shorts, 0, 0, 0, 0.1, 0.1, 0.1); add(a, new T.CylinderGeometry(0.108, 0.108, 0.014, 16), trim, 0, -0.243, 0); add(a, new T.CylinderGeometry(0.08, 0.055, 0.24, 14), skin, 0, -0.32, 0);
    const e = new T.Group(); e.position.y = -0.44; a.add(e); knees.push(e); add(e, ball, skin, 0, 0, 0.004, 0.056, 0.06, 0.058); add(e, lathe([[0.05, 0], [0.056, -0.06], [0.063, -0.14], [0.05, -0.26], [0.037, -0.35], [0.038, -0.39]], 14), sock, 0, 0, -0.004); add(e, new T.TorusGeometry(0.054, 0.01, 6, 16), trim, 0, -0.045, 0).rotation.x = Math.PI / 2;
    add(e, ball, boot, 0, -0.4, 0.045, 0.045, 0.036, 0.125); add(e, ball, boot, 0, -0.42, 0.03, 0.04, 0.02, 0.115); return a;
  };
  const arms = [arm(-1), arm(1)], legs = [leg(-1), leg(1)]; g.scale.setScalar(1.05); return { g, body, head, arms, legs, elbows, knees };
}
type Bot = ReturnType<typeof player>;

export function makeStage(canvas: HTMLCanvasElement, sound: (k: 'kick' | 'goal' | 'save' | 'miss' | 'step') => void) {
  const gl = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); gl.toneMapping = T.ACESFilmicToneMapping; gl.toneMappingExposure = 1.1; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(60, 1, 0.1, 120);
  sc.background = canvasTex(8, 256, c => { const g = c.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, '#03060f'); g.addColorStop(0.45, '#0a1530'); g.addColorStop(0.62, '#1d3358'); g.addColorStop(1, '#0a1426'); c.fillStyle = g; c.fillRect(0, 0, 8, 256); });
  sc.fog = new T.Fog(0x0f1c36, 30, 85);
  sc.add(new T.HemisphereLight(0xc9d8ff, 0x2a5a33, 1.25)); const sun = new T.DirectionalLight(0xfff6e6, 2.7); sun.position.set(6, 13, 9); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 9, bottom: -9, near: 1, far: 34 }); sun.target.position.set(0, 0, 4); sc.add(sun, sun.target); const rim = new T.DirectionalLight(0xbcd2ff, 1.5); rim.position.set(-8, 7, -10); sc.add(rim);

  // Maydon
  const grass = canvasTex(1024, 1024, c => {
    for (let i = 0; i < 8; i++) { c.fillStyle = i % 2 ? '#3a7d35' : '#2f6c2d'; c.fillRect(0, i * 128, 1024, 128); }
    for (let i = 0; i < 60; i++) { const x = Math.random() * 1024, y = Math.random() * 1024, q = 50 + Math.random() * 130, h = c.createRadialGradient(x, y, 0, x, y, q); h.addColorStop(0, i % 2 ? 'rgba(170,190,90,.09)' : 'rgba(10,40,10,.12)'); h.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = h; c.fillRect(x - q, y - q, q * 2, q * 2); }
    c.lineWidth = 1.2; for (let i = 0; i < 42000; i++) { const x = Math.random() * 1024, y = Math.random() * 1024, v = Math.random(); c.strokeStyle = v > 0.6 ? 'rgba(150,200,95,.26)' : v > 0.3 ? 'rgba(12,45,14,.3)' : 'rgba(70,130,55,.35)'; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (Math.random() - 0.5) * 4, y - 3 - Math.random() * 7); c.stroke(); }
  });
  grass.wrapS = grass.wrapT = T.RepeatWrapping; grass.repeat.set(7, 7); grass.anisotropy = Math.min(8, gl.capabilities.getMaxAnisotropy());
  const pitch = new T.Mesh(new T.PlaneGeometry(64, 64), new T.MeshStandardMaterial({ map: grass, roughness: 1 })); pitch.rotation.x = -Math.PI / 2; pitch.receiveShadow = true; sc.add(pitch);
  const chalk = new T.MeshStandardMaterial({ color: 0xf2f7f0, transparent: true, opacity: 0.82, roughness: 1 }), line = (w: number, d: number, x: number, z: number) => { const m = new T.Mesh(new T.PlaneGeometry(w, d), chalk); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.012, z); m.receiveShadow = true; sc.add(m); };
  line(40, 0.1, 0, 0); line(10, 0.1, 0, 4); line(0.1, 4, -5, 2); line(0.1, 4, 5, 2); line(20, 0.1, 0, 12); line(0.1, 12, -10, 6); line(0.1, 12, 10, 6);
  const dot = new T.Mesh(new T.CircleGeometry(0.14, 20), chalk); dot.rotation.x = -Math.PI / 2; dot.position.set(0, 0.014, SPOT); sc.add(dot);

  // Darvoza va to'r
  const postM = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, emissive: 0x9098a8, emissiveIntensity: 0.2 }), post = (len: number, x: number, y: number, z: number, rz = 0, rx = 0, r = 0.065) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, len, 14), postM); m.position.set(x, y, z); m.rotation.set(rx, 0, rz); m.castShadow = true; sc.add(m); };
  post(GH, -GW, GH / 2, 0); post(GH, GW, GH / 2, 0); post(GW * 2 + 0.13, 0, GH, 0, Math.PI / 2); post(GH, -GW, GH / 2, -1.7, 0, 0, 0.03); post(GH, GW, GH / 2, -1.7, 0, 0, 0.03); post(1.7, -GW, GH, -0.85, 0, Math.PI / 2, 0.03); post(1.7, GW, GH, -0.85, 0, Math.PI / 2, 0.03);
  const mesh = canvasTex(64, 64, c => { c.clearRect(0, 0, 64, 64); c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = 5; c.strokeRect(0, 0, 64, 64); });
  const netOf = (w: number, h: number, sx: number, sy: number) => { const t = mesh.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(w * 4, h * 4); t.needsUpdate = true; return new T.Mesh(new T.PlaneGeometry(w, h, sx, sy), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.42, side: T.DoubleSide, depthWrite: false })); };
  const net = netOf(GW * 2, GH, 32, 12); net.position.set(0, GH / 2, -1.7); sc.add(net); const roof = netOf(GW * 2, 1.7, 1, 1); roof.rotation.x = -Math.PI / 2; roof.position.set(0, GH, -0.85); sc.add(roof);
  for (const s of [-1, 1]) { const m = netOf(1.7, GH, 1, 1); m.rotation.y = Math.PI / 2; m.position.set(s * GW, GH / 2, -0.85); sc.add(m); }
  let hitX = 0, hitY = 0, wave = 0; const netPos = net.geometry.attributes.position as T.BufferAttribute;

  // Tribunalar, tomoshabinlar, reklama taxtalari, chiroqlar
  const fans: T.InstancedMesh[] = [], palette = [0x22d3ee, 0xa78bfa, 0xf472b6, 0xfbbf24, 0xf8fafc, 0x60a5fa, 0x34d399].map(x => new T.Color(x)), cloths = [0x0f7f94, 0x0f7f94, 0xd9dee8, 0x273043, 0xb3342d, 0x31527f, 0x8b8f99, 0xc8a23a].map(x => new T.Color(x)), mat4 = new T.Matrix4(), shadeC = new T.Color();
  const boardTex = canvasTex(1024, 96, c => { const g = c.createLinearGradient(0, 0, 1024, 0); g.addColorStop(0, '#0b3b8f'); g.addColorStop(1, '#0b6a86'); c.fillStyle = g; c.fillRect(0, 0, 1024, 96); c.fillStyle = '#fff'; c.font = '900 62px Arial,sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; for (const x of [170, 512, 854]) c.fillText('IjaragaOl', x, 50); });
  for (const [z, dir] of [[-19, -1], [25, 1]] as const) {
    const step = new T.MeshStandardMaterial({ color: 0x2b3448, roughness: 0.95 });
    for (let r = 0; r < 11; r++) { const b = new T.Mesh(new T.BoxGeometry(46, 1.1, 1.5), step); b.position.set(0, 0.9 + r * 1.05, z + dir * r * 1.4); sc.add(b); }
    for (let k = 0; k < 2; k++) {
      const n = 352, tone = [0xe8b893, 0xc98d64, 0x8d5a3a, 0xf0c8a4].map(x => new T.Color(x)), f = new T.InstancedMesh(new T.CapsuleGeometry(0.2, 0.34, 3, 8), new T.MeshStandardMaterial({ roughness: 0.9 }), n), h = new T.InstancedMesh(new T.SphereGeometry(0.125, 8, 7), new T.MeshStandardMaterial({ roughness: 0.7 }), n);
      for (let i = 0; i < n; i++) { const r = i % 11, x = ((Math.floor(i / 11) + (r % 2) * 0.5 + k * 0.5) / (n / 11) - 0.5) * 45 + (Math.random() - 0.5) * 0.35, y = 1.8 + r * 1.05, z0 = z + dir * r * 1.4; mat4.makeTranslation(x, y, z0); f.setMatrixAt(i, mat4); f.setColorAt(i, shadeC.copy(cloths[Math.floor(Math.random() * cloths.length)]).multiplyScalar(0.3 + Math.random() * 0.35)); mat4.makeTranslation(x, y + 0.5, z0); h.setMatrixAt(i, mat4); h.setColorAt(i, shadeC.copy(tone[Math.floor(Math.random() * tone.length)]).multiplyScalar(0.6)); } sc.add(f); f.add(h); fans.push(f);
    }
    const bd = new T.Mesh(new T.PlaneGeometry(26, 1.1), new T.MeshBasicMaterial({ map: boardTex })); bd.position.set(0, 0.55, z - dir * 1.2); if (dir > 0) bd.rotation.y = Math.PI; sc.add(bd);
  }
  const flare = glowTex('214,226,255'); for (const x of [-7.5, 7.5]) for (const z of [-34, 41]) { const s = new T.Sprite(new T.SpriteMaterial({ map: flare, blending: T.AdditiveBlending, depthWrite: false, fog: false })); s.scale.setScalar(9); s.position.set(x, 17, z); sc.add(s); const p = new T.Mesh(new T.CylinderGeometry(0.15, 0.2, 17, 8), new T.MeshStandardMaterial({ color: 0x3a4170 })); p.position.set(x, 8.5, z); sc.add(p); }

  // To'p, robotlar, soyalar
  const ball = new T.Group(), white = new T.Mesh(new T.SphereGeometry(BALL, 28, 20), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.35 })); ball.add(white);
  const ico = new T.IcosahedronGeometry(1, 0).attributes.position as T.BufferAttribute, seen = new Set<string>(), spotM = new T.MeshStandardMaterial({ color: 0x20264a, roughness: 0.4 });
  for (let i = 0; i < ico.count; i++) { const v = new T.Vector3().fromBufferAttribute(ico, i).normalize(), k = v.toArray().map(x => x.toFixed(2)).join(); if (seen.has(k)) continue; seen.add(k); const m = new T.Mesh(new T.SphereGeometry(BALL * 1.012, 5, 1, 0, Math.PI * 2, 0, 0.36), spotM); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), v); ball.add(m); }
  sc.add(ball);
  const shTex = canvasTex(64, 64, c => { const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64); });
  const shade = (s: number) => { const m = new T.Mesh(new T.PlaneGeometry(s, s), new T.MeshBasicMaterial({ map: shTex, transparent: true, opacity: 0.45, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.y = 0.02; sc.add(m); return m; };
  white.castShadow = true;
  const A = { shirt: 0x0e8fb0, trim: 0xf4f6fa, shorts: 0xf0f3f8, sock: 0x0e8fb0, skin: 0xe0a981, hair: 0x20150f, no: '10' }, B = { shirt: 0xb9271f, trim: 0xf4f6fa, shorts: 0x1a1d26, sock: 0xb9271f, skin: 0xc88f68, hair: 0x120d0a, no: '7' };
  const mine0 = player(A), foe0 = player(B), mineK = player({ ...A, shirt: 0xd8b21f, shorts: 0x191c24, sock: 0xd8b21f, trim: 0x191c24, no: '1', keeper: true }), foeK = player({ ...B, shirt: 0x2f9e55, shorts: 0x14251a, sock: 0x2f9e55, no: '1', keeper: true }); let me = mine0, foe = foe0; sc.add(mine0.g, foe0.g, mineK.g, foeK.g); const shB = shade(0.7), shM = shade(1.1), shF = shade(1.1);
  const ring = new T.Mesh(new T.RingGeometry(0.34, 0.44, 32), new T.MeshBasicMaterial({ color: 0xfde047, side: T.DoubleSide, transparent: true, depthTest: false })); ring.visible = false; sc.add(ring);

  // Konfetti
  const CN = 150, conf = new T.InstancedMesh(new T.PlaneGeometry(0.12, 0.2), new T.MeshBasicMaterial({ side: T.DoubleSide }), CN), cp = Array.from({ length: CN }, () => ({ p: new T.Vector3(), v: new T.Vector3(), r: 0 })); for (let i = 0; i < CN; i++) conf.setColorAt(i, palette[i % palette.length]); conf.visible = false; conf.frustumCulled = false; sc.add(conf); const o3 = new T.Object3D(); let party = 0;
  const burst = () => { if (calm) return; party = 2.6; conf.visible = true; cp.forEach(c => { c.p.set((Math.random() - 0.5) * 7, 3 + Math.random() * 2, -0.5 + Math.random() * 3); c.v.set((Math.random() - 0.5) * 4, 2 + Math.random() * 3, (Math.random() - 0.5) * 4); c.r = Math.random() * 6; }); };

  // Vaqt: «run» sekin harakatni ham hisobga oladi
  type Job = { t: number; d: number; f: (x: number) => void; ok: () => void }; let slow = 0, low = 0, jobs: Job[] = [], speed = 1, dead = false, raf = 0, last = 0, clock = 0, cheer = 0, shake = 0, view: View = 'home', live = false, keeper: Bot | null = null;
  const run = (d: number, f: (x: number) => void) => new Promise<void>(ok => { if (dead) return ok(); jobs.push({ t: 0, d, f, ok }); });
  const camP = new T.Vector3(3, 2.2, 7), camL = new T.Vector3(0, 1.1, 0), wantP = camP.clone(), wantL = camL.clone(), look = new T.Vector3();

  function pose(b: Bot) { b.g.rotation.set(0, 0, 0); b.g.scale.setScalar(1.05); b.body.position.set(0, 0, 0); b.head.rotation.set(0, 0, 0); b.arms[0].rotation.set(0, 0, -0.16); b.arms[1].rotation.set(0, 0, 0.16); b.legs.forEach(l => l.rotation.set(0, 0, 0)); b.knees.forEach(l => { l.rotation.x = 0.06; }); b.elbows.forEach(l => { l.rotation.x = -0.3; }); }
  /** Navbat uchun joylashtirish: shoot = men tepaman, dive = men darvozadaman */
  function set(v: View, jump = false) {
    view = v; live = false; me = v === 'dive' ? mineK : mine0; foe = v === 'shoot' ? foeK : foe0; for (const x of [mine0, foe0, mineK, foeK]) x.g.visible = x === me || x === foe; const k = v === 'dive' ? me : foe, s = v === 'dive' ? foe : me; keeper = k; pose(k); pose(s); ring.visible = false;
    if (v === 'home') { k.g.position.set(0.62, 0, 3.2); s.g.position.set(-0.62, 0, 3.2); k.g.rotation.y = -0.22; s.g.rotation.y = 0.22; ball.position.set(0, BALL, 3.9); keeper = null; }
    else { k.g.position.set(0, 0, 0.35); s.g.position.set(-1.75, 0, SPOT + 1.7); s.g.rotation.y = Math.PI - 0.55; ball.position.set(0, BALL, SPOT); }
    fit(); if (jump) { camP.copy(wantP); camL.copy(wantL); }
  }
  function fit() {
    const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1; gl.setSize(w, h, false); cam.aspect = w / h;
    const [d, half] = view === 'home' ? [4.8, 1.35] : view === 'shoot' ? [14.2, 3.75] : [11.5, 3.75];
    if (view === 'home') { wantP.set(0, 1.5, 8.0); wantL.set(0, 0.25, 3.2); } else if (view === 'shoot') { wantP.set(0, 2.3, 14.2); wantL.set(0, 1.5, 0); } else { wantP.set(0, 2.5, -11.5); wantL.set(0, 1.5, 0); }
    cam.fov = Math.min(82, Math.max(34, 2 * Math.atan(half / d / cam.aspect) * 180 / Math.PI)); cam.updateProjectionMatrix();
  }
  /** Joy tugmasi ekranda qayerda turadi (kamera to'xtagan holati bo'yicha) */
  function spot(z: number) {
    const c = cam.clone(); c.position.copy(wantP); c.lookAt(wantL); c.updateMatrixWorld(); const w = canvas.clientWidth, h = canvas.clientHeight, t = target(z), y0 = z < 3 ? 0 : GH / 2;
    const p = (x: number, y: number) => { const v = new T.Vector3(x, y, 0).project(c); return [(v.x + 1) / 2 * w, (1 - v.y) / 2 * h]; }, a = p(t.x - GW / 3, y0), b = p(t.x + GW / 3, y0 + GH / 2);
    return { left: Math.min(a[0], b[0]), top: Math.min(a[1], b[1]), width: Math.abs(a[0] - b[0]), height: Math.abs(a[1] - b[1]) };
  }
  const aim = (z: number | null) => { ring.visible = z !== null; if (z !== null) { ring.position.copy(target(z)); ring.position.z = view === 'dive' ? -0.3 : 0.7; } };

  function dive(b: Bot, z: number) {
    const t = target(z), s = Math.sign(t.x), hi = z > 2, a = s ? (hi ? 0.95 : 1.4) : 0, bx = s ? s * (hi ? 0.3 : 0) : 0, by = s ? (hi ? 0.55 : 0.18) : hi ? 0.32 : 0, sq = !s && !hi ? 0.72 : 1;
    return (x: number) => { const e = ease(Math.min(1, x)); b.g.position.x = bx * e; b.g.position.y = by * Math.sin(Math.min(1, x) * Math.PI / 2); b.g.rotation.z = -s * a * e; b.g.scale.y = 1.05; if (sq < 1) { b.body.position.y = -0.36 * e; b.legs.forEach(l => { l.rotation.x = -1.1 * e; }); b.knees.forEach(l => { l.rotation.x = 1.75 * e; }); b.arms.forEach(m => { m.rotation.x = -0.5 * e; }); } b.elbows.forEach(m => { m.rotation.x = lerp(-0.3, -0.08, e); }); const up = s || hi ? 2.95 : 0.7; b.arms[0].rotation.z = lerp(-1, -up, e); b.arms[1].rotation.z = lerp(1, up, e); if (s) { const lead = s > 0 ? 1 : 0; b.legs[lead].rotation.z = s * 0.5 * e; b.legs[lead].rotation.x = -0.5 * e; b.knees[lead].rotation.x = 1.1 * e; b.legs[1 - lead].rotation.z = -s * 0.12 * e; } };
  }
  const celebrate = (b: Bot, d: number) => run(d, x => { b.body.rotation.x = 0; b.legs.forEach(l => { l.rotation.x *= 0.85; }); b.elbows.forEach(q => { q.rotation.x = -0.2; }); b.body.position.y = Math.abs(Math.sin(x * Math.PI * 4)) * 0.4; b.arms[0].rotation.z = -2.6 + Math.sin(x * 26) * 0.25; b.arms[1].rotation.z = 2.6 - Math.sin(x * 26) * 0.25; });
  const sad = (b: Bot, d: number) => run(d, x => { b.head.rotation.x = 0.55 * Math.min(1, x * 3); });

  /** Bitta zarbani to'liq ko'rsatadi; mine = men tepdim */
  async function play(k: { z: number; p: number; d: number; out: 'goal' | 'save' | 'miss' }, mine: boolean) {
    set(mine ? 'shoot' : 'dive'); live = true; const s = mine ? me : foe, g = mine ? foe : me, t = target(k.z), from = s.g.position.clone(), ry = s.g.rotation.y;
    await run(0.62, x => { s.g.position.lerpVectors(from, new T.Vector3(-0.42, 0, SPOT + 0.55), ease(x)); s.g.rotation.y = lerp(ry, Math.PI - 0.15, x); const w = Math.sin(x * Math.PI * 5); s.legs[0].rotation.x = w * 0.75; s.legs[1].rotation.x = -w * 0.75; s.knees[0].rotation.x = 0.25 + Math.max(0, w) * 1.2; s.knees[1].rotation.x = 0.25 + Math.max(0, -w) * 1.2; s.elbows.forEach(q => { q.rotation.x = -1.35; }); s.body.rotation.x = 0.16; s.arms[0].rotation.x = -w * 0.7; s.arms[1].rotation.x = w * 0.7; s.body.position.y = Math.abs(w) * 0.06; });
    if (dead) return; const leg = s.legs[0]; await run(0.13, x => { leg.rotation.x = lerp(0, 0.95, x); s.knees[0].rotation.x = lerp(0.3, 1.5, x); s.legs[1].rotation.x = -0.12; s.knees[1].rotation.x = 0.25; s.body.rotation.x = -0.05; }); // futbolchi o'girilgan: 0-oyoq ekranda o'ngda, to'p tomonda
    sound('kick'); void run(0.2, x => { leg.rotation.x = lerp(0.95, -1.2, ease(x)); s.knees[0].rotation.x = lerp(1.5, 0.05, ease(x)); s.body.rotation.x = -0.14 * x; s.arms[0].rotation.z = lerp(-0.16, -0.9, x); s.arms[1].rotation.z = lerp(0.16, 1.1, x); });
    const end = t.clone(); if (k.out === 'miss') { end.set(t.x * 1.25, 3.7, -5); } else if (k.out === 'goal') end.z = -1.45; else end.z = 0.55;
    const dv = dive(g, k.out === 'save' ? k.z : k.d), T0 = (k.p < 55 ? 0.82 : 0.6) * (k.out === 'miss' ? 1.25 : 1), a = new T.Vector3(0, BALL, SPOT), bend = (t.x || (k.d % 2 ? 1 : -1)) * 0.22, arc = k.p < 55 ? 1.1 : 0.45;
    await run(T0, x => { ball.position.lerpVectors(a, end, x); ball.position.x += Math.sin(x * Math.PI) * bend; ball.position.y = Math.max(BALL, ball.position.y + Math.sin(x * Math.PI) * arc); ball.rotation.x -= 0.32; ball.rotation.z += 0.08; dv(Math.max(0, (x - 0.32) / 0.6)); if (!calm) speed = x > 0.5 && x < 0.95 ? 0.42 : 1; });
    speed = 1; if (dead) return; const cp0 = ball.position.clone();
    if (k.out === 'goal') { sound('goal'); hitX = end.x; hitY = end.y; wave = 1; cheer = 1; if (mine) burst(); if (!calm) shake = 0.16; void run(0.55, x => { ball.position.set(cp0.x, lerp(cp0.y, BALL, x * x), cp0.z + Math.sin(x * 3) * 0.12); }); }
    else if (k.out === 'save') { sound('save'); cheer = 0.6; if (!calm) shake = 0.1; const side = (t.x || 1) > 0 ? 1 : -1; void run(0.8, x => { ball.position.set(cp0.x + side * x * 1.5, Math.max(BALL, cp0.y + Math.sin(x * Math.PI) * 0.9 - x * (cp0.y - BALL)), cp0.z + x * 3); ball.rotation.x += 0.2; }); }
    else { sound('miss'); void run(0.6, x => { ball.position.set(cp0.x, cp0.y + x * 0.4 - x * x * 2, cp0.z - x * 7); }); }
    const scored = k.out === 'goal'; await Promise.all([scored ? celebrate(s, 1.35) : sad(s, 1.35), scored ? sad(g, 1.35) : run(1.35, x => { if (k.out === 'miss') g.arms.forEach((m, i) => { m.rotation.z = (i ? 1 : -1) * lerp(2, 0.35, x); }); })]); live = false;
  }

  function frame(now: number) {
    if (dead) return; raf = requestAnimationFrame(frame); const real = Math.min(0.05, (now - last) / 1000 || 0.016); last = now; const dt = real * speed; clock += real;
    const cur = jobs; jobs = []; for (const j of cur) { j.t += dt; const x = Math.min(1, j.t / j.d); j.f(x); if (x < 1) jobs.push(j); else j.ok(); }
    cheer = Math.max(0, cheer - real * 0.45); fans.forEach((f, i) => { f.position.y = calm ? 0 : Math.abs(Math.sin(clock * (2 + cheer * 7) + i * 1.6)) * (0.07 + cheer * 0.5); });
    if (!live && !calm) { if (view === 'home') { for (const [b, q] of [[me, 0], [foe, 1.4]] as const) { b.body.position.y = Math.abs(Math.sin(clock * 2.2 + q)) * 0.06; b.head.rotation.y = Math.sin(clock * 0.9 + q) * 0.3; b.body.position.y *= 0.25; b.arms[1].rotation.x = -0.25; b.elbows[1].rotation.x = -1.6; } } else if (keeper) { keeper.g.position.x = Math.sin(clock * 1.9) * 0.45; keeper.body.position.y = Math.abs(Math.sin(clock * 3.8)) * 0.07; keeper.arms[0].rotation.z = -1.15 + Math.sin(clock * 3.8) * 0.15; keeper.arms[1].rotation.z = 1.15 - Math.sin(clock * 3.8) * 0.15; const b = 0.42 + Math.sin(clock * 3.8) * 0.06; keeper.body.position.y -= 0.075; keeper.body.rotation.x = 0.14; keeper.legs.forEach((l, i) => { l.rotation.x = -b; l.rotation.z = i ? 0.2 : -0.2; }); keeper.knees.forEach(l => { l.rotation.x = b * 1.7; }); } }
    if (ring.visible) { ring.scale.setScalar(1 + Math.sin(clock * 6) * 0.1); ring.lookAt(cam.position); }
    if (wave > 0.01) { wave *= Math.pow(0.04, real); for (let i = 0; i < netPos.count; i++) { const dx = netPos.getX(i) - hitX, dy = netPos.getY(i) + GH / 2 - hitY; netPos.setZ(i, -Math.exp(-(dx * dx + dy * dy) * 1.1) * wave * 0.75 * (0.7 + 0.3 * Math.cos(clock * 16))); } netPos.needsUpdate = true; }
    if (party > 0) { party -= real; if (party <= 0) conf.visible = false; cp.forEach((c, i) => { c.v.y -= 5 * real; c.v.multiplyScalar(1 - 0.9 * real); c.p.addScaledVector(c.v, real); c.r += real * 6; o3.position.copy(c.p); o3.rotation.set(c.r, c.r * 0.7, 0); o3.updateMatrix(); conf.setMatrixAt(i, o3.matrix); }); conf.instanceMatrix.needsUpdate = true; }
    shB.position.set(ball.position.x, 0.02, ball.position.z); shB.scale.setScalar(1 + ball.position.y * 0.5); for (const [b, h] of [[me, shM], [foe, shF]] as const) h.position.set(b.g.position.x - Math.sin(b.g.rotation.z) * 0.8, 0.021, b.g.position.z);
    const q = calm ? 1 : 1 - Math.pow(0.012, real); camP.lerp(wantP, q); camL.lerp(wantL, q); cam.position.copy(camP); look.copy(camL); if (live && !calm) look.lerp(ball.position, 0.16); if (view === 'home' && !calm) cam.position.x += Math.sin(clock * 0.35) * 0.9;
    if (shake > 0.004) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; shake *= Math.pow(0.02, real); } cam.lookAt(look); gl.render(sc, cam);
    // Kuchsiz telefon: sekin chizsa, soyani o'chirib, aniqlikni pasaytiradi
    if (real > 0.034) slow++; else slow = Math.max(0, slow - 1); if (slow > 45 && low < 2) { slow = 0; low++; gl.setPixelRatio(low === 1 ? Math.min(window.devicePixelRatio || 1, 1.3) : 1); if (low === 2) sun.castShadow = false; fit(); }
  }
  set('home', true); raf = requestAnimationFrame(t => { last = t; frame(t); });
  return {
    set, fit, spot, aim, play,
    dispose() {
      dead = true; cancelAnimationFrame(raf); jobs.forEach(j => j.ok()); jobs = [];
      sc.traverse((o: any) => { o.geometry?.dispose?.(); for (const m of [].concat(o.material ?? []) as T.Material[]) { (m as any).map?.dispose?.(); m.dispose(); } }); (sc.background as T.Texture).dispose(); mesh.dispose(); gl.dispose(); gl.forceContextLoss();
    },
  };
}
export type Stage = ReturnType<typeof makeStage>;
