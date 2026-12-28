// GEGO Super Car modeli. O'lchamlar chizmadan: baza 2.856, uzunlik 4.75, eni 2.0, balandlik 1.26 m.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as S from './surface.js';
import { materials } from './materials.js';
import { interior } from './interior.js';

export const DIM = { length: 4.75, width: 2.0, height: 1.26, base: 2.856, tyre: .355 };
const AX = DIM.base / 2, v3 = (a, b, c) => new THREE.Vector3(a, b, c);

// Kuzov nazorat nuqtalari: markazdan (z=0) ostonagacha 9 ta chiziq, olddan orqaga qatorlar
const BODY = [
  [[2.40, .17, 0], [2.385, .17, .35], [2.32, .17, .6], [2.18, .17, .78], [2.05, .17, .88], [1.96, .17, .93], [1.92, .17, .955], [1.89, .17, .965], [1.86, .17, .97]],
  [[2.41, .30, 0], [2.395, .30, .35], [2.32, .31, .6], [2.18, .32, .79], [2.06, .32, .89], [1.97, .29, .94], [1.92, .25, .96], [1.88, .21, .97], [1.845, .17, .975]],
  [[2.45, .435, 0], [2.42, .435, .35], [2.33, .45, .6], [2.17, .47, .79], [2.05, .47, .90], [1.96, .42, .95], [1.91, .34, .968], [1.87, .25, .975], [1.83, .17, .978]],
  [[2.40, .485, 0], [2.36, .49, .35], [2.25, .515, .59], [2.09, .555, .785], [1.98, .55, .905], [1.90, .48, .957], [1.86, .37, .972], [1.83, .26, .978], [1.80, .17, .98]],
  [[2.14, .575, 0], [2.10, .575, .34], [2.02, .59, .57], [1.91, .685, .775], [1.82, .67, .905], [1.77, .58, .967], [1.74, .43, .98], [1.73, .29, .982], [1.72, .17, .982]],
  [[1.80, .67, 0], [1.78, .67, .33], [1.74, .665, .56], [1.68, .80, .78], [1.64, .78, .91], [1.62, .67, .98], [1.61, .48, .992], [1.61, .31, .985], [1.61, .16, .98]],
  [[1.45, .745, 0], [1.45, .74, .33], [1.44, .72, .56], [1.43, .858, .785], [1.43, .835, .91], [1.43, .70, .988], [1.43, .5, 1.0], [1.43, .3, .985], [1.43, .15, .97]],
  [[1.12, .79, 0], [1.12, .785, .32], [1.12, .755, .58], [1.12, .855, .785], [1.12, .825, .895], [1.12, .70, .97], [1.12, .5, .965], [1.12, .3, .945], [1.12, .14, .935]],
  [[.80, .80, 0], [.80, .80, .32], [.80, .79, .60], [.80, .838, .775], [.80, .80, .88], [.80, .675, .932], [.80, .5, .90], [.80, .3, .905], [.80, .14, .925]],
  [[.40, .80, 0], [.40, .80, .32], [.40, .80, .60], [.40, .84, .765], [.40, .805, .868], [.40, .69, .922], [.40, .51, .885], [.40, .31, .90], [.40, .14, .925]],
  [[0, .81, 0], [0, .81, .3], [0, .81, .55], [0, .855, .74], [0, .82, .86], [0, .70, .925], [0, .52, .887], [0, .31, .90], [0, .14, .93]],
  [[-.40, .83, 0], [-.40, .83, .28], [-.40, .83, .5], [-.40, .88, .69], [-.40, .85, .85], [-.40, .73, .945], [-.40, .53, .915], [-.40, .32, .92], [-.40, .14, .935]],
  [[-.72, .85, 0], [-.72, .85, .26], [-.72, .85, .47], [-.72, .885, .67], [-.72, .885, .85], [-.72, .76, .975], [-.72, .54, .965], [-.72, .33, .955], [-.72, .14, .95]],
  [[-1.08, .87, 0], [-1.08, .87, .24], [-1.08, .865, .45], [-1.08, .895, .67], [-1.08, .915, .85], [-1.08, .79, .987], [-1.08, .55, .995], [-1.08, .34, .98], [-1.08, .15, .97]],
  [[-1.43, .87, 0], [-1.43, .87, .22], [-1.43, .855, .43], [-1.43, .90, .67], [-1.43, .938, .85], [-1.43, .80, .993], [-1.43, .56, 1.0], [-1.43, .36, .99], [-1.43, .2, .98]],
  [[-1.78, .855, 0], [-1.78, .855, .22], [-1.78, .845, .43], [-1.77, .87, .67], [-1.76, .895, .845], [-1.75, .765, .977], [-1.75, .55, .985], [-1.75, .4, .978], [-1.75, .27, .97]],
  [[-2.08, .835, 0], [-2.075, .835, .22], [-2.06, .83, .43], [-2.03, .835, .67], [-1.99, .84, .82], [-1.94, .71, .935], [-1.92, .53, .95], [-1.90, .41, .95], [-1.88, .29, .95]],
  [[-2.18, .815, 0], [-2.175, .815, .22], [-2.155, .81, .43], [-2.11, .805, .66], [-2.06, .79, .81], [-2.0, .675, .905], [-1.97, .52, .93], [-1.94, .41, .935], [-1.91, .31, .94]],
  [[-2.15, .62, 0], [-2.145, .62, .22], [-2.13, .62, .43], [-2.095, .62, .66], [-2.05, .61, .80], [-2.0, .56, .885], [-1.975, .47, .915], [-1.95, .39, .925], [-1.93, .32, .93]],
  [[-2.10, .40, 0], [-2.095, .40, .22], [-2.08, .40, .43], [-2.05, .40, .66], [-2.02, .39, .78], [-1.99, .37, .86], [-1.97, .35, .89], [-1.96, .34, .905], [-1.94, .33, .92]],
];
// Salon gumbazi
const top = S.curve([[1.56, .735], [1.4, .83], [1.2, .93], [1, 1.02], [.75, 1.125], [.5, 1.205], [.25, 1.25], [0, 1.26], [-.35, 1.243], [-.65, 1.195], [-1, 1.105], [-1.4, .99], [-1.7, .90], [-1.95, .83]]);
const base = S.curve([[1.56, .03], [1.5, .2], [1.4, .38], [1.25, .555], [1.1, .67], [.9, .745], [.6, .765], [.2, .748], [-.2, .70], [-.6, .605], [-1, .49], [-1.5, .37], [-1.95, .26]]);
const sill = S.curve([[1.56, .72], [1.2, .735], [.8, .79], [.4, .80], [0, .81], [-.4, .835], [-.8, .845], [-1.95, .80]]);
const canopy = () => {
  const P = [];
  for (let i = 0; i <= 116; i++) {
    const x = 1.558 - 3.5 * i / 116, h = top(x) - sill(x), r = [];
    for (let j = 0; j <= 30; j++) { const t = Math.PI / 2 * j / 30; r.push([x, sill(x) + h * Math.cos(t) ** .88, base(x) * Math.sin(t) ** .92]); }
    P.push(r);
  }
  return S.mesh(P);
};

export function buildCar(q = 1) {
  const M = materials();
  const car = new THREE.Group(), fixed = new THREE.Group(); fixed.userData.rig = 'fixed'; car.add(fixed);
  const group = n => { const g = new THREE.Group(); g.userData.rig = n; car.add(g); return g; };
  const add = (p, ...o) => (o.forEach(k => p.add(k)), o[0]);
  const mirror = o => { const g = new THREE.Group(), c = o.clone(true); c.scale.z *= -1; c.position.z *= -1; g.add(o, c); return g; };
  const hinge = (x, y, z, n, p = car) => { const h = new THREE.Group(), i = new THREE.Group(); h.position.set(x, y, z); i.position.set(-x, -y, -z); h.add(i); p.add(h); h.inner = i; h.userData.rig = n; return h; };
  const mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; return o; };
  const box = (w, h, d, m, x, y, z, r = .02) => mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), m, x, y, z);
  const tube = (pts, r, m, seg = 40, tight = .12, rad = 6) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : v3(...p)), false, 'catmullrom', tight), seg, r, rad), m);
  const cyl = (r, l, m, x, y, z, ax = 'y', r2 = r) => { const o = mesh(new THREE.CylinderGeometry(r2, r, l, 28), m, x, y, z); if (ax === 'x') o.rotation.z = Math.PI / 2; if (ax === 'z') o.rotation.x = Math.PI / 2; return o; };
  // Shakl (2D) dan bo'rtma: plane 'zy' - x bo'ylab, 'xy' - z bo'ylab, 'xz' - y bo'ylab cho'ziladi
  const slab = (pts, depth, m, plane, at, bevel = .006, holes = []) => {
    const s = new THREE.Shape(pts.map(p => new THREE.Vector2(...p))); holes.forEach(h => s.holes.push(new THREE.Path(h.map(p => new THREE.Vector2(...p)))));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
    if (plane === 'zy') g.rotateY(-Math.PI / 2).scale(-1, 1, 1); if (plane === 'xz') g.rotateX(Math.PI / 2).scale(1, -1, 1);
    if (plane !== 'xy') { const i = g.index, a = g.attributes; if (!i) for (const k in a) { const t = a[k], n = t.itemSize; for (let f = 0; f < t.count; f += 3) for (let c = 0; c < n; c++) { const u = t.array[(f + 1) * n + c]; t.array[(f + 1) * n + c] = t.array[(f + 2) * n + c]; t.array[(f + 2) * n + c] = u; } } g.computeVertexNormals(); }
    { const u = g.attributes.uv; for (let i = 0; i < u.array.length; i++) u.array[i] *= 3.2; } const o = mesh(g, m); o.position[plane === 'zy' ? 'x' : plane === 'xy' ? 'z' : 'y'] = at; return o;
  };
  // Burchaklarni yumshatish (Chaykin)
  const soft = (p, k = 2) => { while (k--) p = p.flatMap((a, i) => { const b = p[(i + 1) % p.length]; return [[a[0] * .8 + b[0] * .2, a[1] * .8 + b[1] * .2], [a[0] * .2 + b[0] * .8, a[1] * .2 + b[1] * .8]]; }); return p; };
  const decal = (name, w, h) => new THREE.Mesh(new THREE.PlaneGeometry(w, h), M[name]);

  /* ---------- KUZOV ---------- */
  const P = S.loft(BODY, Math.round(196 * q), Math.round(78 * q));
  // Yon tomondagi ikki keskin chiziq (chizmadagi yon ko'rinishdan)
  const c1 = S.curve([[1.12, .60], [.8, .635], [.4, .685], [.1, .70], [-.2, .67], [-.45, .62], [-.7, .57]]), c2 = S.curve([[1.0, .25], [.7, .265], [.2, .285], [-.1, .325], [-.4, .43], [-.6, .56], [-.7, .64]]);
  const ramp = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (const row of P) for (const p of row) {
    const [x, y, z] = p; if (z < .7 || x > 1.12 || x < -.7) continue;
    const w = ramp(1.12, .85, x) * ramp(-.7, -.4, x), d = c1(x) - y, e = c2(x) - y;
    p[2] += w * (-.034 * ramp(-.004, .022, d) * Math.exp(-Math.max(0, d) / .13) + .022 * ramp(-.12, .02, x) * ramp(-.012, .03, e) * Math.exp(-Math.max(0, e) / .10));
  }
  const raw = S.mesh(P);
  const wheelGap = v => v.z < .56 ? .1 : Math.min(Math.hypot(v.x - AX, v.y - .36), Math.hypot(v.x + AX, v.y - .365)) - .392;
  let B = S.clip(raw, wheelGap);
  B = S.clip(B, v => (v.x < 1.5 && v.x > -1.9 && v.y > .6) ? v.z - base(v.x) + .012 : .05);
  const G = .0022, side = p => { const f = S.poly(p); return v => v.z > .5 ? f(v.x, v.y) : -.05; }, plan = (p, y = .5) => { const f = S.poly(p); return v => v.y > y && v.b > .15 ? f(v.x, v.z) : -.05; };
  const front = p => { const f = S.poly(p); return v => v.x > 1.55 ? f(v.z, v.y) : -.05; }, back = p => { const f = S.poly(p); return v => v.x < -1.9 && v.a < -.25 ? f(v.z, v.y) : -.05; };
  const take = (f, g = G) => { const [a, b] = S.split(B, f, g); B = b; return a; };
  const put = (t, m, i = M.trim, d = .025) => add(fixed, mirror(S.panel(t, m, i, d))), sink = (t, m, d, w = M.gloss2) => add(fixed, mirror(S.recess(t, m, w, d)));

  // Old: panjara, havo olgichlar, faralar
  sink(take(front([[-.5, .40], [.40, .40], [.47, .36], [.34, .215], [-.5, .215]]), .001), M.honey, .05, M.gloss2);
  sink(take(front([[.55, .355], [.78, .40], [.85, .395], [.885, .30], [.85, .215], [.60, .215], [.50, .27]]), .001), M.honey, .07, M.gloss2);
  const lampT = take(front([[.40, .452], [.66, .478], [.81, .525], [.885, .60], [.925, .745], [.90, .765], [.845, .715], [.77, .625], [.62, .535]]), .001);
  sink(lampT, M.dark, .045); fixed.add(mirror(new THREE.Mesh(S.panel(lampT, M.lens).children[0].geometry, M.lens)));
  // Karbon qismlar
  const flare = (t, d = .010) => put(S.shift(t, d), M.carbon, M.carbon, .03);
  flare(take(side([[2.12, .12], [1.985, .41], [1.80, .41], [1.80, .1]])));
  flare(take(v => v.x > 1.7 ? .213 - v.y : -.05), .006);
  flare(take(side([[1.2, .605], [.93, .605], [.80, .48], [.70, .27], [.76, .08], [1.2, .08]])));
  // Orqa: qora panel va panjara
  const tailT = take(back([[-.5, .775], [.60, .775], [.83, .76], [.845, .66], [.60, .60], [-.5, .60]]), .001);
  sink(tailT, M.gloss, .02, M.trim2);
  const wedge = S.clip(tailT, (f => v => f(v.z, v.y))(S.poly([[.46, .742], [.835, .738], [.85, .724], [.805, .690], [.53, .690]]))); fixed.add(mirror(S.panel(S.shift(wedge, -.012), M.tailGlow)));
  sink(take(back([[-.5, .60], [.60, .60], [.845, .66], [.90, .58], [.925, .42], [.90, .3], [-.5, .3]]), .001), M.honey, .05, M.gloss2);
  // Yon havo olgich
  sink(take(side([[-.447, .80], [-.72, .855], [-.70, .74], [-.60, .57], [-.46, .40], [-.29, .30], [-.325, .46], [-.43, .69]]), .001), M.dark, .13, M.gloss2);

  // Eshik kesimi: kuzov qismi
  const doorB = take(side([[1.02, 1.0], [1.05, .80], [1.12, .62], [.94, .60], [.81, .48], [.71, .27], [.70, .225], [-.17, .225], [-.30, .45], [-.415, .70], [-.425, 1.0]]));
  // Old kapot, orqa kapot
  const hoodT = take(plan([[2.21, -.5], [2.21, .10], [2.18, .30], [2.10, .45], [1.95, .555], [1.72, .605], [1.42, .64], [1.37, .60], [1.37, -.5]]));
  const clamT = take(plan([[-.66, -.5], [-.66, .72], [-.8, .765], [-1.4, .785], [-1.85, .765], [-2.02, .70], [-2.06, .3], [-2.06, -.5]], .6));
  const skirt = take(v => v.x < .8 && v.x > -1.2 && v.z > .5 ? .205 - v.y : -.05, .001); put(skirt, M.carbon);
  flare(take(side([[-.42, .19], [-.60, .24], [-.78, .345], [-1.2, .36], [-1.2, .05], [-.42, .05]])), .014);
  flare(take(side([[-1.7, .44], [-1.93, .455], [-2.1, .30], [-1.7, .2]])), .008);
  put(B, M.paint, M.trim, .03);

  /* ---------- GUMBAZ ---------- */
  let C = canopy(); const cut = (f, g = G) => { const [a, b] = S.split(C, f, g); C = b; return a; };
  const xz = p => { const f = S.poly(p); return v => f(v.x, v.z); }, xy = p => { const f = S.poly(p); return v => v.z > .3 ? f(v.x, v.y) : -.05; };
  const winF = [[1.0, .872], [.80, .965], [.55, 1.075], [.3, 1.135], [.05, 1.15], [-.2, 1.135], [-.375, 1.105], [-.395, .915], [-.1, .885], [.4, .868]];
  let doorC = cut(xz([[1.07, 1], [1.03, .72], [.80, .655], [.60, .565], [.47, .43], [.36, .25], [.24, .20], [-.425, .20], [-.425, 1]]));
  let clamC = cut(v => -.66 - v.x);
  const wind = cut(xz([[1.6, -.5], [1.52, .1], [1.42, .30], [1.25, .50], [1.08, .625], [.98, .67], [.76, .60], [.585, .48], [.545, .3], [.53, -.5]]), .001);
  const quarter = cut(xy([[-.45, 1.09], [-.585, 1.045], [-.63, .99], [-.60, .935], [-.45, .918]]), .001);
  fixed.add(mirror(S.panel(wind, M.glass)), mirror(S.panel(quarter, M.glass))); put(C, M.carbon, M.trim, .03);
  // Yulduzli shift
  const roofIn = S.clip(S.shift(canopy(), -.045), v => Math.min(.42 - v.x, v.x + .62, v.y - 1.12)); const sm = S.panel(roofIn, M.stars); sm.children[0].castShadow = false; fixed.add(mirror(sm));

  /* ---------- ESHIKLAR ---------- */
  const inside = interior({ M, mesh, box, tube, cyl, slab, soft, mirror, decal, group });
  const doors = [1, -1].map(s => {
    const holder = new THREE.Group(); holder.scale.z = s; car.add(holder);
    const h = hinge(.98, .80, .78, s > 0 ? 'doorR' : 'doorL', holder), D = h.inner, [dg, df] = S.split(doorC, xy(winF), .001);
    D.add(S.panel(doorB, M.paint, M.dark, .045), S.panel(dg, M.glass), S.panel(df, M.carbon, M.trim, .03)); inside.door(D);
    // Ko'zgu
    const m = new THREE.Group(); m.add(tube([[.80, .80, .86], [.79, .87, .93], [.78, .925, 1.0]], .017, M.carbon));
    const pod = mesh(new THREE.SphereGeometry(1, 28, 18), M.carbon, .775, .945, 1.055); pod.scale.set(.075, .058, .115); pod.rotation.y = .18;
    const face = mesh(new THREE.CircleGeometry(1, 28), M.mirror, .715, .945, 1.052); face.scale.set(.088, .043, 1); face.rotation.y = -Math.PI / 2 - .1; m.add(pod, face); D.add(m);
    return h;
  });

  /* ---------- KAPOTLAR ---------- */
  const hood = hinge(2.17, .56, 0, 'hood'), clam = hinge(-.67, 1.18, 0, 'clam');
  let [vent, hoodP] = S.split(hoodT, xz([[1.93, -.5], [1.90, .22], [1.78, .40], [1.42, .56], [1.30, .57], [1.30, -.5]]), .001);
  const slots = S.poly([[1.80, .10], [1.76, .30], [1.50, .43], [1.50, .10]]); const [hole, ventP] = S.split(vent, v => slots(v.x, v.z), 0);
  hood.inner.add(mirror(S.panel(hoodP, M.paint, M.carbon, .02)), mirror(S.panel(ventP, M.carbon, M.carbon, .02)), mirror(S.recess(hole, M.dark, M.gloss2, .03)));
  for (let i = 0; i < 4; i++) { const x = 1.735 - i * .062, y = S.project(raw, 'y', 1, x, .24).y - .012; hood.inner.add(mirror(box(.045, .006, .14 + i * .035, M.gloss, x, y, .20 + i * .017, .003))); }
  let [rear, flank] = S.split(clamC, xz([[-.70, -.5], [-.70, .40], [-1.05, .33], [-1.62, .235], [-1.80, .20], [-1.80, -.5]]), .001);
  clam.inner.add(mirror(S.panel(rear, M.glass)), mirror(S.panel(flank, M.paint, M.carbon, .025)), mirror(S.panel(clamT, M.paint, M.carbon, .025)));
  for (let i = 0; i < 5; i++) { const x = -.92 - i * .17; clam.inner.add(box(.035, .008, 2 * base(x) * .62, M.carbon, x, top(x) + .006, 0, .003)); }
  clam.inner.add(box(1.05, .035, .012, M.carbon, -1.18, 1.075, 0, .004)); clam.inner.children.at(-1).rotation.z = .275;

  // Orqa lab
  { const e = []; for (let i = 0; i <= 14; i++) e.push(S.project(raw, 'y', 1, -2.03 - .07 * (1 - (i / 14) ** 2), .74 * i / 14, .006)); fixed.add(mirror(tube(e.filter(Boolean), .013, M.carbon, 60, .5))); }
  // Antiqanot
  const wing = new THREE.Group(); clam.inner.add(wing); {
    const af = []; for (let i = 0; i <= 40; i++) { const a = Math.PI * 2 * i / 40, c = (Math.cos(a) + 1) / 2; af.push([c, Math.sin(a) * .032 * Math.sqrt(c + .02) * (1.05 - c) * 2 - .05 * Math.sin(c * Math.PI)]); }
    const P = []; for (let j = 0; j <= 40; j++) { const z = -.86 + 1.72 * j / 40, k = Math.abs(z / .86) ** 2.6; P.push(af.map(([c, h]) => [-1.86 - .02 * k - (1 - c) * (.29 - .05 * k), 1.045 + h + (1 - c) * .055 + .012 * (1 - k), z])); }
    const g = new THREE.BufferGeometry(), p = [], uv = [], ix = [], n = af.length;
    P.forEach((r, j) => r.forEach((q, i) => { p.push(...q); uv.push(q[2] * 3.2, q[0] * 3.2); if (j < 40 && i < n - 1) { const a = j * n + i; ix.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); } }));
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals();
    wing.add(mesh(g, M.carbon2));
    wing.add(mirror(slab([[-1.85, 1.01], [-1.87, 1.075], [-2.17, 1.14], [-2.23, 1.13], [-2.15, .985], [-1.98, .95]], .012, M.carbon, 'xy', .86, .004)));
    wing.add(mirror(slab([[-1.78, .84], [-1.90, 1.0], [-1.97, 1.05], [-2.06, 1.05], [-2.01, .98], [-1.98, .82]], .014, M.carbon, 'xy', .40, .004)));
  }

  /* ---------- CHIROQLAR VA YOZUVLAR ---------- */
  const on = (ax, sg, pts, lift = .004) => pts.map(p => S.project(raw, ax, sg, p[0], p[1], lift)).filter(Boolean);
  const line = (ax, sg, pts, r, m, lift, seg = 60, k = .5) => { const p = on(ax, sg, pts, lift); if (p.length > 1) add(fixed, mirror(tube(p, r, m, seg, k))); };
  line('x', 1, [[.43, .457], [.55, .467], [.66, .482], [.75, .505], [.81, .53], [.855, .572], [.885, .625], [.905, .69], [.918, .745]], .0095, M.led, .002);
  line('x', 1, [[.835, .395], [.855, .355], [.875, .305], [.86, .26], [.838, .222]], .0085, M.led, .003, 60, .08);
  line('x', 1, [[.60, .553], [.70, .588], [.79, .645], [.85, .705], [.895, .752]], .003, M.led, -.006);
  for (const [z, y] of [[.67, .528], [.755, .572], [.825, .632]]) { const p = S.project(raw, 'x', 1, z, y, -.026); if (p) { const l = new THREE.Group(); l.position.copy(p); l.rotation.set(0, -.55, .35); l.add(box(.05, .036, .058, M.gloss, 0, 0, 0, .008)); const e = mesh(new THREE.SphereGeometry(.0155, 24, 16), M.mirror, .024, 0, 0); e.scale.x = .55; const h = mesh(new THREE.TorusGeometry(.0165, .0014, 8, 32), M.led, .0265, 0, 0); h.rotation.y = Math.PI / 2; l.add(e, h); fixed.add(mirror(l)); } }
  line('x', -1, [[0, .744], [.25, .744], [.5, .744], [.7, .742], [.82, .739], [.848, .724], [.806, .691], [.70, .689], [.53, .689], [.49, .705], [.44, .738]], .0055, M.tail, -.006, 160, .06);
  const badge = (n, w, h, p, ry, tilt = 0) => { const d = decal(n, w, h); d.position.copy(p); d.rotation.set(0, ry, 0); d.rotateX(tilt); fixed.add(d); };
  const at = (sg, y, l = .004) => S.project(raw, 'x', sg, 1e-4, y, l).setZ(0);
  fixed.add(box(.012, .098, .47, M.gloss, 2.398, .312, 0, .005)); badge('dWord', .38, .0712, v3(2.4055, .313, 0), Math.PI / 2);
  badge('dWide', .42, .0788, at(-1, .675, -.012), -Math.PI / 2, .1); badge('dLogo', .085, .085, at(-1, .795, .003).add(v3(-.004, .004, 0)), -Math.PI / 2, -.75); badge('dLogo', .08, .08, at(1, .475).add(v3(0, .008, 0)), Math.PI / 2, -.95);

  /* ---------- PASTKI QISM ---------- */
  const lip = [[2.475, 0], [2.465, .35], [2.40, .62], [2.25, .82], [2.09, .955], [1.82, 1.0], [1.82, .9], [2.0, .3], [2.0, 0]];
  fixed.add(mirror(slab(lip, .018, M.carbon, 'xz', .135)), box(.10, .055, .006, M.carbon, 2.42, .18, 0, .002));
  fixed.add(mirror(slab([[1.05, .93], [.75, .965], [-.35, .97], [-.75, 1.0], [-1.03, 1.015], [-1.03, .8], [1.05, .8]], .016, M.carbon, 'xz', .125)));
  fixed.add(box(1.98, .03, 1.5, M.dark, 0, .15, 0), box(.95, .03, 1.1, M.dark, 1.5, .15, 0), box(1.1, .03, 1.1, M.dark, -1.5, .17, 0));
  fixed.add(mirror(box(1.24, .10, .15, M.carbon, .28, .185, .80, .03)), mirror(tube([[.8, .243, .84], [-.1, .243, .84]], .004, M.cabin)));
  const archs = [AX, -AX].map(x => { const g = new THREE.CylinderGeometry(.395, .395, .42, 40, 1, true, -.45, Math.PI + .9); g.rotateX(Math.PI / 2).rotateZ(0); const o = mesh(g, M.dark2, x, .36, .76); o.geometry.rotateZ(Math.PI / 2 * 0); return o; });
  archs.forEach(a => fixed.add(mirror(a)));
  const ramp2 = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };
  // Orqa bamper: kuzov egriligini davom ettiruvchi yaxlit karbon panel, pasti oldinga ko'tariladi
  const bx = S.curve([[0, -2.128], [.25, -2.122], [.45, -2.108], [.66, -2.078], [.8, -2.04], [.89, -1.985], [.935, -1.93]]);
  const hill = z => Math.exp(-(((z - .50) / .20) ** 2)), by = z => .385 + .055 * hill(z) - .05 * Math.max(0, (z - .75) / .185);
  const ry = z => .515 - .225 * ramp2(.60, .935, z), bp = [];
  for (let i = 0; i <= 104; i++) { const z = .955 * i / 104, r = []; for (let j = 0; j <= 38; j++) { const t = j / 38, k = Math.min(1, t / .16), o = Math.sin(k * Math.PI / 2); r.push([bx(z) + .015 - .085 * o * (1 - .45 * ramp2(.7, .95, z)) + .10 * Math.max(0, t - .3) ** 1.4, ry(z) - .012 * (1 - Math.cos(k * Math.PI / 2)) * 0 + (.118 - ry(z)) * Math.max(0, t - .04) / .96, z]); } bp.push(r); }
  let R = S.mesh(bp); const R0 = R, cutR = p => { const f = S.poly(p), [a, b] = S.split(R, v => f(v.z, v.y), .0006); R = b; return a; }, onR = (p, l) => p.map(([z, y]) => S.project(R0, 'x', -1, z, y, l)).filter(Boolean);
  const arc = [[.165, .10], [.215, .33], [.255, .405], [.315, .447], [.60, .447], [.665, .425], [.715, .375], [.895, .10]];
  fixed.add(mirror(S.recess(cutR(arc), M.dark, M.carbon2, .17))); fixed.add(mirror(S.recess(cutR([[.032, .385], [.168, .385], [.176, .365], [.150, .305], [.060, .305], [.040, .34]]), M.honey, M.gloss2, .035)));
  fixed.add(mirror(S.panel(R, M.carbon)));
  const den = p => p.flatMap((a, i) => i < p.length - 1 ? Array.from({ length: 6 }, (_, k) => [a[0] + (p[i + 1][0] - a[0]) * k / 6, a[1] + (p[i + 1][1] - a[1]) * k / 6]) : [a]);
  fixed.add(mirror(tube(onR(den([[.168, .125], ...arc.slice(1, -1), [.876, .13]]), .001), .0032, M.edge, 160, .4)));
  fixed.add(mirror(tube(onR(den([[.032, .385], [.168, .385], [.176, .365], [.150, .305], [.060, .305], [.040, .34], [.032, .385]]), .0005), .0016, M.steel, 90, .1)));
  for (const [z, y] of [[.385, .40], [.50, .40], [.615, .39]]) { const x = bx(z); fixed.add(mirror(slab([[x + .11, y], [x - .02, y - .03], [x - .048, y - .10], [x - .015, .12], [x + .14, .12]], .005, M.gloss, 'xy', z, .0015))); }
  { const p = onR([[1e-4, .36], [1e-4, .30], [1e-4, .22], [1e-4, .135]], .010).map(q => q.setZ(0)); fixed.add(tube(p, .0065, M.tail, 24, .5)); const b = tube(p.map(q => q.clone().add(v3(.012, 0, 0))), .017, M.gloss, 24, .5); fixed.add(b); }

  /* ---------- G'ILDIRAKLAR ---------- */
  const wheels = [];
  for (const [x, w, R] of [[AX, .265, .355], [-AX, .33, .362]]) for (const s of [1, -1]) {
    const g = new THREE.Group(); g.position.set(x, R, s * (.968 - w / 2)); g.scale.z = s; car.add(g); const spin = new THREE.Group(); spin.userData.rig = 'w' + wheels.length; g.add(spin); wheels.push(spin);
    const h = w / 2, r = .262, L = (pts, m) => { const o = mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(...p)), 72), m); o.rotation.x = Math.PI / 2; spin.add(o); return o; };
    const tm = M.rubber2; { const o = L([[r + .031, h + .0006], [R - .036, h + .0045]], M.side), u = o.geometry.attributes.uv; if (s > 0) for (let i = 0; i < u.count; i++) u.setX(i, 1 - u.getX(i)); }
    L([[r, -h + .02], [r + .03, -h], [R - .035, -h + .004], [R - .008, -h + .022], [R, -h + .05], [R, -.055], [R - .007, -.053], [R - .007, -.045], [R, -.043], [R, -.004], [R - .007, -.003], [R - .007, .003], [R, .004], [R, .043], [R - .007, .045], [R - .007, .053], [R, .055], [R, h - .05], [R - .008, h - .022], [R - .035, h - .004], [r + .03, h], [r, h - .02]], tm);
    L([[r + .006, h - .012], [r - .006, h - .008], [r - .014, h - .03], [r - .03, h - .06], [r - .035, -h + .03], [r + .004, -h + .015]], M.rim2);
    for (let i = 0; i < 10; i++) { // 10 kegay
      const a = i * Math.PI / 5, sh = new THREE.Shape([[-.017, .05], [-.0085, .15], [-.0135, .247], [.0135, .247], [.0085, .15], [.017, .05]].map(p => new THREE.Vector2(...p)));
      const sg = new THREE.ExtrudeGeometry(sh, { depth: .018, bevelEnabled: true, bevelSize: .004, bevelThickness: .006, bevelSegments: 2 }), p = sg.attributes.position;
      for (let k = 0; k < p.count; k++) p.setZ(k, p.getZ(k) - .035 * Math.cos(Math.min(1, p.getY(k) / .245) * Math.PI / 2)); sg.computeVertexNormals();
      const o = mesh(sg, M.rim, 0, 0, h - .045); o.rotation.z = a; spin.add(o);
    }
    spin.add(cyl(.056, .05, M.rim, 0, 0, h - .07, 'z'), cyl(.028, .035, M.accent, 0, 0, h - .045, 'z', .024));
    spin.add(cyl(.19, .026, M.disc, 0, 0, h - .13, 'z')); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, q = .12 + (i % 3) * .024; spin.add(cyl(.005, .028, M.dark, Math.cos(a) * q, Math.sin(a) * q, h - .13, 'z')); }
    const cal = mesh(new THREE.ExtrudeGeometry(new THREE.Shape().absarc(0, 0, .205, -.55, .55).absarc(0, 0, .125, .55, -.55, true), { depth: .075, bevelEnabled: true, bevelSize: .005, bevelThickness: .005, bevelSegments: 2 }), M.caliper, 0, 0, h - .168); cal.rotation.z = x > 0 ? Math.PI : 0; const cg = new THREE.Group(); cg.position.copy(g.position); cg.userData.rig = 'c' + (wheels.length - 1); cg.scale.z = s; cg.add(cal); fixed.add(cg);
  }

  /* ---------- DVIGATEL ---------- */
  const eng = group('eng');
  eng.add(box(1.25, .03, 1.02, M.dark, -1.36, .33, 0), box(.72, .30, .46, M.trim, -1.06, .50, 0, .03), box(.35, .24, .34, M.disc, -1.58, .46, 0, .04));
  const gs = slab([[-.55, .35], [-.55, .82], [.55, .82], [.55, .35]], .008, M.gold, 'zy', -.70, 0); eng.add(gs);
  for (const s of [-1, 1]) {
    const hd = box(.64, .10, .17, M.red, -1.05, .655, s * .285, .025); hd.rotation.x = s * .5; eng.add(hd);
    for (let i = 0; i < 6; i++) { eng.add(cyl(.018, .03, i % 2 ? M.steel : M.accent, -.80 - i * .10, .712, s * .325), tube([[-.80 - i * .10, .64, s * .36], [-.80 - i * .10, .60, s * .45], [-.86 - i * .10, .48, s * .47]], .017, M.gold, 16)); }
    const pl = mesh(new THREE.CapsuleGeometry(.092, .44, 10, 28), M.carbon, -1.03, .80, s * .125); pl.rotation.z = Math.PI / 2; pl.scale.set(.85, 1, 1.05); eng.add(pl);
    const t = decal('dPrint', .30, .056); t.position.set(-1.05, .8795, s * .125); t.rotation.set(-Math.PI / 2, 0, s > 0 ? Math.PI / 2 * 0 : 0); eng.add(t);
    eng.add(cyl(.066, .05, M.steel, -1.37, .795, s * .125, 'x'), tube([[-1.39, .795, s * .125], [-1.50, .78, s * .125], [-1.57, .70, s * .14], [-1.60, .56, s * .17]], .056, M.gloss, 30), cyl(.062, .025, M.steel, -1.44, .79, s * .125, 'x'));
    eng.add(tube([[-.72, .82, s * .47], [-1.25, .72, s * .42], [-1.72, .66, s * .36]], .014, M.gloss, 20), cyl(.12, .1, M.disc, -1.44, .47, s * .36, 'x'), cyl(.07, .13, M.steel, -1.44, .47, s * .36, 'x'));
    const co = coil(M); co.position.set(-1.52, .66, s * .46); co.rotation.set(s * 1.05, 0, 0); eng.add(co);
    const cf = coil(M); cf.position.set(1.47, .60, s * .44); cf.rotation.set(s * 1.15, 0, 0); eng.add(cf);
    eng.add(tube([[1.62, .36, s * .3], [1.43, .36, s * .72]], .014, M.disc, 8), tube([[1.26, .36, s * .3], [1.43, .36, s * .72]], .014, M.disc, 8), tube([[1.55, .52, s * .32], [1.43, .50, s * .7]], .012, M.disc, 8));
  }
  for (let i = 0; i < 7; i++) eng.add(cyl(.017, .03, i % 2 ? M.steel : M.accent, -.78 - i * .085, .715, 0));
  eng.add(cyl(.085, .52, M.steel, -1.80, .60, 0, 'z'), cyl(.09, .03, M.disc, -1.80, .60, .2, 'z'), cyl(.09, .03, M.disc, -1.80, .60, -.2, 'z'), box(.05, .05, 1.0, M.trim, -1.70, .70, 0));
  // Old yukxona
  const tray = slab([[1.35, -.34], [1.35, .34], [1.92, .27], [1.98, .2], [1.98, -.2], [1.92, -.27]], .05, M.carbon, 'xz', .565, .008, [[[1.40, -.29], [1.87, -.23], [1.93, -.17], [1.93, .17], [1.87, .23], [1.40, .29]]]);
  eng.add(tray, slab([[1.38, -.31], [1.38, .31], [1.94, .2], [1.94, -.2]], .01, M.trim, 'xz', .34, 0), box(.02, .24, .60, M.trim, 1.385, .46, 0), box(.02, .24, .36, M.trim, 1.94, .46, 0), box(.75, .03, 1.0, M.dark, 1.65, .27, 0));
  { const a = box(.56, .24, .015, M.trim, 1.665, .46, .245); a.rotation.y = .12; eng.add(mirror(a)); eng.add(tube([[1.42, .565, .26], [1.86, .565, .21]], .004, M.cabin, 8), tube([[1.42, .565, -.26], [1.86, .565, -.21]], .004, M.cabin, 8)); const f = decal('dCabLogo', .13, .13); f.position.set(1.66, .356, 0); f.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); eng.add(f); }

  return { car, M };
}
function coil(M) {
  const g = new THREE.Group(), p = []; for (let i = 0; i <= 90; i++) { const a = i / 90 * Math.PI * 2 * 6; p.push(new THREE.Vector3(Math.cos(a) * .036, -.11 + .22 * i / 90, Math.sin(a) * .036)); }
  g.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 110, .0065, 6), M.accent)); const b = new THREE.Mesh(new THREE.CylinderGeometry(.02, .02, .34, 16), M.steel); g.add(b);
  for (const y of [-.12, .12]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(.042, .042, .02, 20), M.gold); c.position.y = y; g.add(c); } return g;
}
