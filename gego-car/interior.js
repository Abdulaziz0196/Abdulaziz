// Salon: o'rindiqlar, torpedo, konsol, rul, eshik ichki qoplamasi. O'lchovlar metrda.
import * as THREE from 'three';
import * as S from './surface.js';

const g2 = (x, s) => Math.exp(-((x / s) ** 2)), ramp = (a, b, t) => { t = Math.min(1, Math.max(0, (t - a) / (b - a))); return t * t * (3 - 2 * t); };

export function interior(K) {
  const { M, mesh, box, tube, cyl, slab, soft, mirror, decal, group } = K;
  const skin = (P, mat, ref) => S.panel(S.mesh(P, ref), mat);
  // Choklar: uzunligi bo'yicha takrorlanadigan ip
  const seam = (pts, r = .0011) => { const o = tube(pts, r, M.stitch, Math.max(16, Math.round(pts.length * 1.8)), .5, 3), c = o.geometry.parameters.path, u = o.geometry.attributes.uv, L = c.getLength() / .0085; for (let i = 0; i < u.count; i++) u.setX(i, u.getX(i) * L); return o; };

  /* ---------- O'RINDIQ ---------- */
  function seat(x, z, k = 1) {
    const g = new THREE.Group(); g.position.set(x, .205, z); g.scale.setScalar(k);
    // Suyanchiq: balandlik bo'yicha kenglik, yon yostiq chiqishi, old yuza
    const W = S.curve([[0, .20], [.08, .232], [.2, .262], [.32, .272], [.42, .258], [.5, .222], [.56, .165], [.605, .128], [.66, .124], [.74, .118], [.79, .098], [.825, .05], [.835, .012]]);
    const Bo = S.curve([[0, .045], [.1, .085], [.25, .105], [.38, .09], [.48, .05], [.56, .012], [.62, .004], [.7, .008], [.835, 0]]);
    const F = S.curve([[0, .012], [.12, .03], [.25, .026], [.42, .008], [.55, .0], [.61, .004], [.68, .028], [.76, .022], [.81, .0], [.835, -.03]]);
    const T = S.curve([[0, .07], [.2, .085], [.45, .075], [.6, .05], [.72, .055], [.835, .012]]);
    const rows = []; for (let i = 0; i <= 22; i++) { const y = .835 * i / 22, w = W(y), b = Bo(y), f = F(y), t = T(y); rows.push([[f, y, 0], [f + .002, y, w * .28], [f + .003, y, w * .5], [f + .014 + b * .42, y, w * .66], [f + .006 + b, y, w * .82], [f - .012 + b * .8, y, w * .95], [f - .03 + b * .2, y, w], [f - t * .75, y, w * .95], [f - t, y, w * .7], [f - t - .012, y, w * .3], [f - t - .014, y, 0]]); }
    const P = S.loft(rows, 62, 42), inner = y => W(y) * .56;
    for (const r of P) for (const p of r) { // chok ariqchalari va gorizontal bo'lak
      const y = p[1], w = W(Math.max(0, Math.min(.835, y))), front = p[0] > F(Math.max(0, Math.min(.835, y))) - .02;
      if (!front) continue; let d = 0;
      if (y < .52) d += .0065 * g2(p[2] - w * .56, .006) + .004 * g2(p[2] - .022, .005) * ramp(.03, .06, y);
      for (const q of [.13, .43, .535, .615]) d += (q > .5 ? .009 : .0055) * g2(y - q - p[2] * (q === .43 ? .18 : 0), .006) * (p[2] < w * .6 || q > .5 ? 1 : 0);
      if (y > .62) d += .005 * g2(p[2] - w * .72, .005);
      if (y < .52 && p[2] < w * .5) d -= .004 * Math.abs(Math.sin(p[2] / w * Math.PI * 2)); p[0] -= d;
    }
    let B = S.mesh(P); const pull = (f) => { const [a, b] = S.split(B, f, 0); B = b; return a; }, fr = v => v.x > F(Math.min(.835, Math.max(0, v.y))) - .022;
    const strap = pull(v => fr(v) ? .0085 - Math.max(Math.abs((v.y - .578) / 1.7), Math.abs(v.z - .108) - .026) : -1);
    const stripe = pull(v => fr(v) ? Math.min(.0095 - v.z, v.y - .045, .425 - v.y) : -1);
    const edge = pull(v => { const y = Math.min(.835, Math.max(0, v.y)); return v.y > .03 && v.y < .60 && fr(v) ? .0075 + .006 * g2(y - .3, .2) - Math.abs(v.z - W(y) * .86) : -1; });
    const cen = pull(v => fr(v) && v.y < .53 ? W(Math.max(0, v.y)) * .56 - v.z : -1), head = pull(v => fr(v) && v.y > .615 ? W(Math.min(.835, v.y)) * .72 - v.z : -1);
    const shell = pull(v => F(Math.min(.835, Math.max(0, v.y))) - .028 - v.x);
    const [mid, rest] = S.split(cen, v => v.y - .13, 0), [mp, ms] = S.split(mid, v => .43 + v.z * .18 - v.y, 0);
    const bk = new THREE.Group(); bk.position.set(-.18, .135, 0); bk.rotation.z = .30; const pan = (t, m) => bk.add(mirror(S.panel(t, m)));
    pan(strap, M.dark); pan(stripe, M.accent); pan(edge, M.accent); pan(mp, M.perf); pan(ms, M.suede); pan(rest, M.suede); pan(head, M.suede); pan(shell, M.carbon); pan(B, M.leather);
    const at = (y, zf) => { const z = typeof zf === 'function' ? zf(y) : zf, q = S.project(P2, 'x', 1, z, y, .0004); return q; }, P2 = S.mesh(P);
    const run = (y0, y1, f, n = 16) => bk.add(mirror(seam(Array.from({ length: n + 1 }, (_, i) => at(y0 + (y1 - y0) * i / n, f)).filter(Boolean))));
    run(.02, .51, y => W(y) * .56 + .009); run(.02, .51, y => W(y) * .56 - .009); run(.05, .42, .0175); run(.05, .55, y => W(y) * .86 - .021); run(.64, .80, y => W(y) * .72 + .008); run(.05, .55, y => W(y) * .86 + .02);
    const w1 = decal('dCabWord', .115, .0216); w1.position.set(.0335, .685, 0); w1.rotation.y = Math.PI / 2; const l1 = decal('dCabLogo', .05, .05); l1.position.set(.029, .738, 0); l1.rotation.set(0, Math.PI / 2, 0); bk.add(w1, l1); g.add(bk);
    // O'tirgich
    const cw = S.curve([[-.24, .20], [-.1, .235], [.08, .255], [.22, .25], [.31, .225], [.335, .2]]), cy = S.curve([[-.24, .105], [-.1, .112], [.1, .135], [.22, .152], [.285, .145], [.325, .11], [.335, .07]]), cb = S.curve([[-.24, .03], [-.05, .055], [.15, .062], [.25, .045], [.31, .02], [.335, 0]]);
    const cr = []; for (let i = 0; i <= 18; i++) { const q = -.24 + .575 * i / 18, w = cw(q), y = cy(q), b = cb(q); cr.push([[q, y, 0], [q, y, w * .3], [q, y + .002, w * .5], [q, y + .012 + b * .45, w * .66], [q, y + b, w * .82], [q, y + b * .75 - .008, w * .95], [q, y - .05, w * 1.0], [q - .01, y * .35, w * .96], [q - .02, .012, w * .86]]); }
    const n = cr.length - 1; cr.push(cr[n].map(([a, b, c]) => [a - .012, Math.min(b, .035), c * .97])); cr.push(cr[n].map(([a, b, c]) => [a - .05, .008, c * .9]));
    const C = S.loft(cr, 46, 30), cl = q => Math.min(.335, Math.max(-.24, q));
    for (const r of C) for (const p of r) { const w = cw(cl(p[0])); if (p[1] < cy(cl(p[0])) - .03) continue; let d = .0065 * g2(p[2] - w * .56, .006) + .004 * g2(p[2] - .022, .005); if (p[2] < w * .56) for (const q of [-.03, .215]) d += .005 * g2(p[0] - q, .006); if (p[2] < w * .5) d -= .004 * Math.abs(Math.sin(p[2] / w * Math.PI * 2)); p[1] -= d; }
    let Q = S.mesh(C); const Q2 = Q, cut = f => { const [a, b] = S.split(Q, f, 0); Q = b; return a; }, up = v => v.y > cy(cl(v.x)) - .025, add = (t, m) => g.add(mirror(S.panel(t, m)));
    add(cut(v => up(v) ? .0095 - v.z : -1), M.accent); add(cut(v => up(v) && v.x < .30 ? .0065 + .007 * g2(v.x - .1, .18) - Math.abs(v.z - cw(cl(v.x)) * .86) : -1), M.accent);
    const cc = cut(v => up(v) ? cw(cl(v.x)) * .56 - v.z : -1), [c1, c2] = S.split(cc, v => Math.min(v.x + .03, .215 - v.x), 0); add(c1, M.perf); add(c2, M.suede); add(cut(v => .03 - v.y), M.gloss2); add(Q, M.leather);
    const runC = f => g.add(mirror(seam(Array.from({ length: 17 }, (_, i) => { const q = -.2 + .51 * i / 16; return S.project(Q2, 'y', 1, q, f(q), .0004); }).filter(Boolean))));
    runC(q => cw(q) * .56 + .009); runC(q => cw(q) * .56 - .009); runC(() => .0175); runC(q => cw(q) * .86 - .02);
    g.add(box(.40, .05, .40, M.dark, .03, -.0, 0, .01), mirror(box(.42, .016, .03, M.steel, .03, -.012, .17, .004)));
    // Kamar qulfi
    g.add(box(.03, .075, .022, M.gloss, -.13, .19, z > 0 ? -.262 : .262, .008), box(.024, .012, .017, M.red, -.13, .229, z > 0 ? -.262 : .262, .003)); return g;
  }
  const two = group('two'), four = group('four'), cab = group('cab');
  two.add(seat(.08, -.375), seat(.08, .375)); four.add(seat(-.37, -.32, .80), seat(-.37, .32, .80));

  /* ---------- TORPEDO ---------- */
  const st = []; const bin = z => g2(z + .37, .17) ** 1.2;
  for (let i = 0; i <= 28; i++) {
    const z = -.705 + 1.41 * i / 28, e = ramp(.46, .70, Math.abs(z)), b = bin(z), c = g2(z, .16), dx = -.075 * e, q = (x, y) => [x + dx, y, z];
    st.push([q(1.40, .775), q(1.2, .825), q(1.0, .848 + b * .03), q(.875, .853 + b * .055 - e * .012), q(.815 - b * .03, .845 + b * .058 - e * .015), q(.795 - b * .03, .826 + b * .05 - e * .012), q(.822, .806 + b * .02), q(.842, .79), q(.828, .772), q(.815, .735), q(.818, .70), q(.848, .682), q(.852, .66), q(.832, .63), q(.838, .56), q(.885, .49), q(1.0, .43), q(1.15, .40)]);
  }
  const D = S.loft(st, 104, 66, false); for (const r of D) for (const p of r) { const z = p[2]; if (p[1] > .8 && p[0] > .84) p[1] -= .003 * g2(p[0] - .93, .005); if (p[1] < .655 && p[0] < .9 && z > .13 && z < .62) { const a = Math.min(z - .13, .62 - z, .648 - p[1], p[1] - .52); p[0] += .006 * g2(a, .004); } }
  let T = S.mesh(D, [.2, 1.1, 0]); const T0 = T, take = f => { const [a, b] = S.split(T, f, 0); T = b; return a; }, put = (t, m) => cab.add(S.panel(t, m));
  const face = v => v.a < -.3;
  put(take(v => face(v) && v.y < .80 ? Math.min(v.y - .688, .789 - v.y) : -1), M.carbon);
  put(take(v => v.y < .80 && v.y > .62 && v.x < .95 ? Math.min(v.y - .652, .81 - v.y) : -1), M.gloss); put(take(v => .80 - v.y), M.leather); put(T, M.suede);
  const dp = (z, y, l = .003) => S.project(T0, 'x', -1, z, y, l), path = (p, l) => p.map(([z, y]) => dp(z, y, l)).filter(Boolean);
  const led = (p, r = .0042, m = M.cabin, k = .35) => { if (p.length > 1) cab.add(tube(p, r, m, 90, k)); };
  // Yo'lovchi tomoni LED konturi va haydovchi tomoni
  led(path([[.135, .792], [.25, .793], [.45, .792], [.60, .788], [.665, .775], [.685, .752], [.665, .725], [.60, .70], [.45, .692], [.28, .686], [.17, .672], [.135, .655]]));
  led(path([[-.215, .70], [-.52, .693], [-.62, .70], [-.672, .722], [-.688, .75], [-.665, .775], [-.60, .788], [-.585, .789]]));
  led(path([[-.115, .655], [-.15, .672], [-.20, .69]])); cab.add(seam(path([[-.68, .846], [-.55, .88], [-.37, .905], [-.19, .88], [0, .846], [.3, .842], [.68, .826]], .0015).map(p => p.add(new THREE.Vector3(.012, .004, 0)))));
  const pw = decal('dCabWord', .15, .028); const pp = dp(.415, .74, .002); pw.position.copy(pp); pw.rotation.y = -Math.PI / 2; pw.rotateX(.1); cab.add(pw);
  // Havo deflektorlari
  for (const [z, w] of [[-.60, .105], [.215, .13], [.60, .095], [-.155, .07]]) {
    const p = dp(z, .74), h = .052, v = new THREE.Group(); v.position.set(p.x + .002, .74, z); v.rotation.y = z > .4 ? .22 : z < -.4 ? -.22 : 0; const o = soft([[-w / 2, -h / 2 + .008], [-w / 2 - .012, 0], [-w / 2, h / 2], [w / 2, h / 2], [w / 2 + .012, 0], [w / 2, -h / 2 + .004]], 2);
    v.add(slab(o, .012, M.steel, 'zy', -.010, .0015, [o.map(([a, b]) => [a * .93, b * .86])]), slab(o.map(([a, b]) => [a * .95, b * .9]), .003, M.dark, 'zy', .004, 0));
    for (let i = -2; i <= 2; i++) { const s = box(.02, .0016, w * .97, M.gloss, .0, i * .0088, 0, .0007); s.rotation.z = .25; v.add(s); } v.add(box(.012, .012, .009, M.steel, -.010, 0, 0, .003)); cab.add(v);
  }
  // Qo'lqop qutisi tutqichi
  { const p = dp(.38, .615); cab.add(box(.010, .013, .075, M.gloss, p.x, .615, .38, .004), box(.005, .003, .068, M.steel, p.x - .004, .6215, .38, .001)); }

  /* ---------- ASBOBLAR PANELI ---------- */
  const cz = -.37, hx = (w, h, t = .045) => [[-w / 2, 0], [-w / 2 + t, h / 2], [w / 2 - t, h / 2], [w / 2, 0], [w / 2 - t, -h / 2], [-w / 2 + t, -h / 2]];
  const pod = new THREE.Group(); pod.position.set(.792, .822, cz); pod.rotation.z = -.12; cab.add(pod);
  pod.add(slab(soft(hx(.40, .158), 1), .09, M.leather, 'zy', 0, .006), slab(soft(hx(.385, .146), 1), .004, M.gloss, 'zy', -.0075, .001)); const cl = mesh(new THREE.PlaneGeometry(.325, .131), M.cluster, -.0125, 0, 0); cl.rotation.y = -Math.PI / 2; pod.add(cl);
  { const e = hx(.392, .152).map(([z, y]) => [-.010, y, z]); pod.add(tube([...e, e[0]], .0022, M.cabin, 120, .04)); }

  /* ---------- MARKAZIY EKRAN ---------- */
  const sc = new THREE.Group(); sc.position.set(.765, .735, .01); sc.rotation.z = -.16; sc.add(box(.013, .322, .232, M.gloss, 0, 0, 0, .006), box(.011, .325, .235, M.steel, .003, 0, 0, .005)); const sp = mesh(new THREE.PlaneGeometry(.214, .304), M.screen, -.0068, 0, 0); sp.rotation.y = -Math.PI / 2; sc.add(sp, box(.06, .12, .10, M.gloss, .035, -.03, 0, .01)); cab.add(sc);

  /* ---------- KONSOL ---------- */
  const kh = S.curve([[-.34, .50], [-.12, .505], [.1, .50], [.16, .455], [.35, .45], [.52, .47], [.66, .52], [.80, .585], [.88, .62]]), kw = S.curve([[-.34, .095], [.1, .098], [.3, .092], [.5, .10], [.66, .125], [.80, .135], [.88, .13]]);
  const cr = []; for (let i = 0; i <= 26; i++) { const x = -.34 + 1.22 * i / 26, y = kh(x), w = kw(x); cr.push([[x, y, 0], [x, y, w * .6], [x, y + .002, w * .86], [x, y - .004, w * .97], [x, y - .03, w * 1.03], [x, y - .12, w * 1.06], [x, .19, w * 1.1]]); }
  let N = S.mesh(S.loft(cr, 60, 24)); const [ct, cs] = S.split(N, v => Math.min(v.y - kh(Math.min(.88, Math.max(-.34, v.x))) + .012, v.x - .13), 0); cab.add(mirror(S.panel(ct, M.carbon)), mirror(S.panel(cs, M.leather)));
  const el = Array.from({ length: 16 }, (_, i) => { const x = .13 + .70 * i / 15; return [x, kh(x) + .003, kw(x) * .93]; }); cab.add(mirror(tube(el, .004, M.cabin, 90, .5))); cab.add(mirror(seam(Array.from({ length: 12 }, (_, i) => { const x = -.3 + 1.1 * i / 11; return [x, kh(x) - .045, kw(x) * 1.035 + .0015]; }))));
  // Tirsak yostig'i
  { const r = []; for (let i = 0; i <= 14; i++) { const x = -.30 + .42 * i / 14, t = Math.min(1, Math.min(i, 14 - i) / 2.2), y = .505 + .038 * Math.sqrt(t); r.push([[x, y + .004, 0], [x, y + .003, .045], [x, y, .072], [x, y - .012, .089], [x, .497, .092]]); } const A = S.loft(r, 50, 24); for (const q of A) for (const p of q) p[1] -= .003 * g2(p[2] - .06, .003); const [a, b] = S.split(S.mesh(A), v => .06 - v.z, 0); cab.add(mirror(S.panel(a, M.suede)), mirror(S.panel(b, M.leather)), mirror(seam(Array.from({ length: 10 }, (_, i) => [-.27 + .36 * i / 9, .5445, .065])))); const l = decal('dCabLogo', .055, .055); l.position.set(-.08, .5478, 0); l.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); cab.add(l); }
  // Tanlagich, aylanma tugma, stakan o'rni
  const top = x => kh(x) + .002; { const b = box(.13, .008, .10, M.gloss, .47, top(.47) + .002, 0, .004); b.rotation.z = .12; cab.add(b);
    const kn = mesh(new THREE.LatheGeometry([[0, .062], [.014, .061], [.021, .056], [.023, .046], [.019, .034], [.0165, .02], [.024, .012], [.030, .008], [.031, 0]].map(p => new THREE.Vector2(...p)), 40), M.steel, .49, top(.49) + .006, 0); kn.scale.set(1.25, 1.1, 1); cab.add(kn, box(.03, .003, .02, M.gloss, .49, top(.49) + .075, 0, .001));
    const dl = cyl(.027, .018, M.steel, .30, top(.30) + .009, 0); cab.add(cyl(.036, .006, M.gloss, .30, top(.30) + .002, 0), dl, cyl(.022, .004, M.gloss, .30, top(.30) + .0195, 0)); for (let i = 0; i < 36; i++) { const a = i / 36 * Math.PI * 2; cab.add(box(.0022, .015, .0022, M.gloss, .30 + Math.cos(a) * .0272, top(.30) + .009, Math.sin(a) * .0272, .0004)); }
    const rg = mesh(new THREE.TorusGeometry(.0335, .0012, 8, 48), M.cabin, .30, top(.30) + .006, 0); rg.rotation.x = Math.PI / 2; cab.add(rg);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const b2 = box(.024, .006, .018, M.gloss, .375 + i * .034, top(.375 + i * .034) + .003, s * .062, .002); cab.add(b2); }
    for (let i = -2; i <= 2; i++) { const b3 = box(.022, .007, .030, i ? M.gloss : M.red, .625, top(.625) + .004, i * .035, .0025); b3.rotation.z = .4; cab.add(b3); }
    const cup = mesh(new THREE.LatheGeometry([[0, -.05], [.031, -.05], [.034, 0], [.038, .004], [.040, 0]].map(p => new THREE.Vector2(...p)), 40), M.dark2, .205, top(.205) + .001, 0), ch = mesh(new THREE.TorusGeometry(.038, .0018, 8, 48), M.steel, .205, top(.205) + .004, 0); ch.rotation.x = Math.PI / 2; cab.add(cup, ch, cyl(.034, .001, M.dark, .205, top(.205) + .002, 0)); }

  /* ---------- RUL ---------- */
  const sw = new THREE.Group(); sw.position.set(.605, .705, cz); sw.rotation.z = -.40; sw.userData.rig = 'steer'; cab.add(sw); {
    const n = 72, pt = i => { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let y = s * .172, z = c * .184; const f = ramp(-.55, -.78, s); y = y * (1 - f) + (-.128 - .004 * c * c) * f; return new THREE.Vector3(0, y, z); };
    const cv = new THREE.CatmullRomCurve3(Array.from({ length: n }, (_, i) => pt(i)), true), U = 130, R = 14, P = [];
    for (let i = 0; i <= U; i++) { const t = i / U, c = cv.getPointAt(t % 1), tg = cv.getTangentAt(t % 1), out = new THREE.Vector3(0, -tg.z, tg.y).normalize(); if (out.dot(c) < 0) out.negate(); const an = Math.atan2(c.y, c.z), grip = Math.max(g2(an - .52, .22), g2(an - Math.PI + .52, .22)), r0 = .0168 + .0035 * grip; const r = []; for (let j = 0; j <= R; j++) { const b = j / R * Math.PI * 2, q = r0 * (1 + .06 * Math.cos(2 * b)); r.push([c.x + Math.cos(b) * q * 1.08, c.y + out.y * Math.sin(b) * q, c.z + out.z * Math.sin(b) * q]); } P.push(r); }
    const g = new THREE.BufferGeometry(), v = [], ix = []; P.forEach((r, i) => r.forEach((p, j) => { v.push(...p); if (i < U && j < R) { const a = i * (R + 1) + j; ix.push(a, a + 1, a + R + 1, a + 1, a + R + 2, a + R + 1); } })); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v.length / 3 * 2), 2)); g.setIndex(ix); g.computeVertexNormals();
    { // yo'nalishni tekshirish: normal markazdan tashqariga
      const nn = g.attributes.normal, c0 = cv.getPointAt(0), a = new THREE.Vector3(...P[0][0]).sub(c0); if (a.dot(new THREE.Vector3().fromBufferAttribute(nn, 0)) < 0) { for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; g.setIndex(ix); g.computeVertexNormals(); } }
    sw.add(mesh(g, M.suede)); const ring = Array.from({ length: 60 }, (_, i) => { const c = cv.getPointAt((i % 60) / 60), o = c.clone().normalize().multiplyScalar(-.0166); return c.clone().add(o).add(new THREE.Vector3(-.005, 0, 0)); }); ring.push(ring[0].clone()); sw.add(seam(ring, .0009));
    const mk = mesh(new THREE.TorusGeometry(.0178, .0022, 10, 28), M.accent, 0, .172, 0); mk.scale.z = 4; sw.add(mk);
    // Markaz: qalqonsimon yostiq
    const hub = []; const hw = S.curve([[-.062, .028], [-.045, .046], [-.01, .064], [.025, .066], [.045, .055], [.052, .035]]); for (let i = 0; i <= 14; i++) { const y = -.062 + .114 * i / 14, w = hw(y), e = Math.sqrt(Math.min(1, Math.min(i, 14 - i) / 3)); hub.push([[-.012 - .020 * e, y, 0], [-.012 - .019 * e, y, w * .5], [-.012 - .013 * e, y, w * .82], [-.004, y, w], [.03, y, w * .95]]); }
    sw.add(mirror(S.panel(S.mesh(S.loft(hub, 44, 26)), M.leather)), box(.03, .09, .10, M.trim, .018, -.005, 0, .015)); const hs = Array.from({ length: 13 }, (_, i) => { const y = -.05 + .092 * i / 12; return [-.027, y, hw(y) * .80]; }); sw.add(mirror(seam(hs)));
    const l = decal('dCabLogo', .058, .058); l.position.set(-.0335, .002, 0); l.rotation.y = -Math.PI / 2; sw.add(l);
    for (const s of [-1, 1]) { sw.add(slab(soft([[s * .055, .026], [s * .115, .022], [s * .176, .030], [s * .176, -.012], [s * .115, -.020], [s * .06, -.022]], 1), .012, M.gloss, 'zy', -.008, .003)); const bb = mesh(new THREE.PlaneGeometry(.052, .026), M.btns, -.0118, .004, s * .108); bb.rotation.y = -Math.PI / 2; sw.add(bb);
      sw.add(slab([[s * .02, -.05], [s * .036, -.045], [s * .058, -.128], [s * .038, -.132]], .010, M.steel, 'zy', -.004, .003)); sw.add(slab(soft([[s * .10, .02], [s * .14, .085], [s * .165, .082], [s * .16, .0], [s * .12, -.03]], 1), .004, M.carbon, 'zy', .034, .0015)); }
    sw.add(slab(soft([[-.045, -.112], [.045, -.112], [.055, -.128], [-.055, -.128]], 1), .012, M.gloss, 'zy', -.005, .002)); sw.add(cyl(.034, .26, M.trim, .15, 0, 0, 'x')); for (const s of [-1, 1]) { const a = cyl(.006, .10, M.gloss, .075, .03, s * .085, 'z'); a.rotation.y = s * .2; sw.add(a); }
  }

  /* ---------- POL, PEDALLAR, KAMARLAR ---------- */
  cab.add(box(1.86, .02, 1.46, M.carpet, .32, .185, 0, .004));
  for (const s of [-1, 1]) { const m = soft([[.52, s * .37 - .165], [.52, s * .37 + .165], [1.10, s * .37 + .15], [1.10, s * .37 - .13]], 1); cab.add(slab(m, .008, M.suede, 'xz', .198, .002)); const e = m.map(([a, b]) => [a * .985 + .012, .2095, s * .37 + (b - s * .37) * .95]); cab.add(seam([...e, e[0]])); const w = decal('dCabWord', .15, .028); w.position.set(.68, .2085, s * .37); w.rotation.set(-Math.PI / 2, 0, -Math.PI / 2); cab.add(w); cab.add(tube([[1.085, .222, s * .37 - .11], [1.085, .222, s * .37 + .11]], .003, M.cabin, 8)); const wl = box(.02, .36, .60, M.carpet, 1.16, .34, s * .40, .004); wl.rotation.z = -.35; cab.add(wl); }
  for (const [z, w, h, y] of [[-.245, .05, .19, .33], [-.36, .085, .06, .37], [-.475, .06, .16, .32]]) { const p = new THREE.Group(); p.position.set(1.02, y, z); p.rotation.z = -.42; p.add(box(.009, h, w, M.steel, 0, 0, 0, .004)); const r = Math.max(2, Math.round(h / .026)), c = Math.max(2, Math.round(w / .02)); for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) p.add(cyl(.0055, .005, M.rubberIn, -.006, (i - (r - 1) / 2) * .024, (j - (c - 1) / 2) * .018, 'x')); p.add(box(.012, .16, .014, M.gloss, .02, h / 2 + .05, 0, .004)); cab.add(p); }
  // Orqa devor, neon, kamarlar
  { const r = []; for (let i = 0; i <= 12; i++) { const y = .19 + .67 * i / 12, f = -.60 - .055 * ramp(.6, .86, y) + .008 * Math.sin(i * 1.3); r.push([[f, y, 0], [f, y, .2], [f + .006, y, .45], [f + .03, y, .62], [f + .09, y, .70]]); } const [a, b] = S.split(S.mesh(S.loft(r, 40, 30), [1, .5, 0]), v => v.y - .62, 0); cab.add(mirror(S.panel(a, M.suede)), mirror(S.panel(b, M.carpet))); cab.add(mirror(seam([[-.603, .62, .02], [-.6, .62, .25], [-.59, .62, .5], [-.57, .62, .62]]))); }
  { const gl = slab([[-.50, .85], [-.43, 1.05], [.43, 1.05], [.50, .85]], .004, M.glass, 'zy', -.648, 0); cab.add(gl); const w = decal('dCabWord', .30, .056); w.position.set(-.638, .955, 0); w.rotation.y = Math.PI / 2; cab.add(w); cab.add(mirror(tube([[-.64, .86, .50], [-.64, 1.04, .435]], .003, M.cabin, 12))); }
  cab.add(mirror(slab([[-.50, .28], [-.44, .28], [-.40, .98], [-.44, .98]], .0016, M.rubberIn, 'xy', .655, 0)), mirror(box(.05, .06, .012, M.gloss, -.42, .985, .652, .004)), mirror(box(.028, .06, .006, M.steel, -.452, .52, .649, .002)));
  // Tom konsoli va ko'zgu
  cab.add(box(.20, .03, .20, M.suede, .40, 1.178, 0, .012), mirror(tube([[.31, 1.1605, .07], [.49, 1.1605, .07]], .003, M.cabin, 8)), box(.05, .006, .10, M.gloss, .40, 1.162, 0, .002));
  const rv = slab(soft([[-.125, -.028], [-.118, .030], [.118, .030], [.125, -.028]], 2), .016, M.gloss, 'zy', .545, .004); rv.position.y = 1.118; rv.scale.set(1, .82, .82); const rf = slab(soft([[-.116, -.023], [-.110, .025], [.110, .025], [.116, -.023]], 2), .001, M.mirror, 'zy', .5395, 0); rf.position.y = 1.118; rf.scale.set(1, .82, .82); cab.add(rv, rf, cyl(.009, .07, M.gloss, .565, 1.14, 0));

  /* ---------- ESHIK ICHI ---------- */
  function door(D0) {
    const zi = (x, y) => .772 + .012 * ramp(.5, -.3, x) - .02 * ramp(.62, .80, y) ** 2; const rw = [];
    const X0 = .80, X1 = -.385, top = S.curve([[.80, .80], [.4, .822], [0, .835], [-.385, .855]]), bot = S.curve([[.80, .52], [.72, .33], [.6, .27], [0, .26], [-.12, .30], [-.25, .46], [-.385, .70]]);
    for (let i = 0; i <= 22; i++) { const x = X0 + (X1 - X0) * i / 22, t = top(x), b = bot(x), r = [], ar = ramp(.55, .40, x) * ramp(-.36, -.2, x), ya = .585 + .02 * ramp(.4, -.2, x); for (const y of [t, t - .03, .755, .70, .655, .625, ya + .012, ya - .01, ya - .045, .50, .42, .34, b + .02, b]) { const yy = Math.min(t, Math.max(b, y)); let z = zi(x, yy); z -= .068 * ar * g2(yy - ya, .035) + .018 * ar * g2(yy - .66, .02) * 0 + .012 * g2(yy - .78, .03); r.push([x, yy, z]); } rw.push(r); }
    for (const r of rw) for (let j = 1; j < r.length; j++) if (r[j - 1][1] - r[j][1] < .006) r[j][1] = r[j - 1][1] - .006;
    const Gd = S.loft(rw, 72, 48, false); for (const r of Gd) for (const p of r) { p[2] += .004 * g2(p[1] - .70 - (p[0] < .3 ? 0 : (p[0] - .3) * .08), .004); }
    let A = S.mesh(Gd, [.2, .7, -.5]); const A0 = A, ct = f => { const [a, b] = S.split(A, f, 0); A = b; return a; }, on = p => p.map(([x, y]) => S.project(A0, 'z', -1, x, y, .002)).filter(Boolean), pn = (t, m) => D0.add(S.panel(t, m));
    const spk = S.poly([[.71, .52], [.62, .56], [.55, .55], [.52, .34], [.60, .31], [.68, .36]]); pn(ct(v => spk(v.x, v.y)), M.grille); const spo = [[.71, .52], [.62, .56], [.55, .55], [.52, .34], [.60, .31], [.68, .36], [.71, .52]];
    pn(ct(v => v.y - .70 - Math.max(0, v.x - .3) * .08), M.suede); const arm = S.poly([[.50, .64], [.44, .655], [-.30, .665], [-.37, .62], [-.2, .53], [.42, .52]]); pn(ct(v => arm(v.x, v.y)), M.leather); pn(ct(v => v.y - .50), M.carbon); pn(A, M.suede);
    const L = (p, r = .0036) => { const q = on(p); D0.add(tube(q, r, M.cabin, 80, .3)); }; L([[.76, .755], [.5, .752], [.2, .757], [-.1, .765], [-.36, .776]], .0046); L([[-.36, .672], [-.1, .672], [.25, .667], [.44, .662], [.51, .635], [.47, .56], [.40, .515]]); L(spo, .0026);
    for (const y of [.695, .50]) D0.add(seam(on(Array.from({ length: 14 }, (_, i) => [.48 - i * .06, y])))); D0.add(seam(on(Array.from({ length: 12 }, (_, i) => [.44 - i * .062, .618]))));
    const h = on([[.40, .71]])[0]; if (h) D0.add(slab(soft([[.33, .690], [.36, .735], [.47, .728], [.445, .688]], 1), .008, M.steel, 'xy', h.z - .008, .002, [soft([[.348, .698], [.368, .727], [.452, .722], [.435, .696]], 1)]), slab([[.36, .70], [.375, .72], [.44, .717], [.43, .70]], .005, M.gloss, 'xy', h.z - .012, .001)); const b = on([[.28, .60]])[0]; if (b) for (let i = 0; i < 3; i++) D0.add(box(.028, .007, .018, M.gloss, .33 - i * .04, .612, b.z + .012, .002));
  }
  return { door };
}
