// Modelni bitta car-data.js fayliga yig'adi: panellar birlashtiriladi, soya (AO) va LED yog'dusi nurlar bilan hisoblanadi.
import * as THREE from 'three';
import { MeshBVH, acceleratedRaycast } from 'three-mesh-bvh';
import { buildCar } from './car.js';
export function bake(RAYS = 40) {
  const { car, M } = buildCar(1); car.updateMatrixWorld(true);
  const rigs = {}, bins = new Map(), solid = { all: [], two: [], four: [] }, leds = [];
  const clear = new Set(['glass', 'lens', 'dWord', 'dWide', 'dLogo', 'dCabWord', 'dCabLogo', 'dPrint', 'stitch', 'cabin', 'edge', 'led', 'tail']), wp = new THREE.Vector3();
  const visit = (o, rig) => {
    if (o.userData.rig) { rig = o.userData.rig; if (!rigs[rig]) { o.getWorldPosition(wp); rigs[rig] = wp.toArray(); } }
    if (o.isMesh) {
      const name = o.material.name; if (!M[name]) throw new Error('material: ' + name + ' ' + rig);
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, a = g.attributes, n = a.position.count, W = o.matrixWorld, N = new THREE.Matrix3().getNormalMatrix(W), flip = W.determinant() < 0, keep = M[name].userData.keepUV;
      const key = rig + '|' + name; if (!bins.has(key)) bins.set(key, []); const out = bins.get(key), p = new THREE.Vector3(), q = new THREE.Vector3();
      const vs = []; for (let i = 0; i < n; i++) { p.fromBufferAttribute(a.position, i).applyMatrix4(W); q.fromBufferAttribute(a.normal, i).applyMatrix3(N).normalize(); vs.push([p.x, p.y, p.z, q.x, q.y, q.z, keep ? a.uv.getX(i) : 0, keep ? a.uv.getY(i) : 0]); }
      const bad = vs.findIndex(v => v.some(x => !Number.isFinite(x)) || Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) > 9); if (bad >= 0) throw new Error(`buzuq nuqta: ${rig} ${name} ${o.geometry.type} ${vs[bad]} / ${o.position.toArray()}`);
      const L = keep || clear.has(name) || M[name].isMeshBasicMaterial ? 9 : ['dark', 'dark2', 'trim', 'trim2', 'carpet'].includes(name) ? .13 : .085, d = (x, y) => Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]), mid = (x, y) => { const m = x.map((v, i) => (v + y[i]) / 2), l = Math.hypot(m[3], m[4], m[5]) || 1; m[3] /= l; m[4] /= l; m[5] /= l; return m; };
      const tri = (x, y, z) => { const A = d(x, y), B = d(y, z), C = d(z, x), q = Math.max(A, B, C); if (q <= L) out.push([x, y, z]); else if (q === A) { const u = mid(x, y); tri(x, u, z); tri(u, y, z); } else if (q === B) { const v = mid(y, z); tri(x, y, v); tri(x, v, z); } else { const w = mid(z, x); tri(x, y, w); tri(w, y, z); } };
      for (let i = 0; i < n; i += 3) flip ? tri(vs[i], vs[i + 2], vs[i + 1]) : tri(vs[i], vs[i + 1], vs[i + 2]);
    }
    o.children.forEach(c => visit(c, rig));
  };
  visit(car, 'fixed');
  for (const [k, T] of bins) { const [rig, name] = k.split('|'); if (!clear.has(name)) (solid[rig] || solid.all).push(...T); if (name === 'cabin') for (const [a, b, c] of T) { const m = [0, 1, 2].map(i => (a[i] + b[i] + c[i]) / 3), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]; leds.push([...m, Math.hypot(u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]) / 2, rig]); } }
  // LED nuqtalarini 3 sm katakka yig'ish
  const cell = new Map(); for (const [x, y, z, w, rig] of leds) { const k = [x, y, z].map(v => Math.round(v / .03)).join() + (rig === 'two' || rig === 'four' ? rig : ''), c = cell.get(k) || [0, 0, 0, 0]; c[0] += x * w; c[1] += y * w; c[2] += z * w; c[3] += w; cell.set(k, c); } const lamp = [...cell.values()].map(c => [c[0] / c[3], c[1] / c[3], c[2] / c[3], c[3]]);
  const bvh = T => { const p = new Float32Array(T.length * 9); T.forEach((t, i) => t.forEach((v, j) => p.set([v[0], v[1], v[2]], i * 9 + j * 3))); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); return new MeshBVH(g, { maxLeafTris: 4 }); };
  const acc = { two: bvh([...solid.all, ...solid.two]), four: bvh([...solid.all, ...solid.two, ...solid.four]) };
  const dirs = Array.from({ length: RAYS }, (_, i) => { const r = Math.sqrt((i + .5) / RAYS), a = i * 2.399963; return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - r * r)]; });
  const ray = new THREE.Ray(), n = new THREE.Vector3(), t = new THREE.Vector3(), b = new THREE.Vector3(), MAX = 1.1;
  const shade = (v, B) => {
    n.set(v[3], v[4], v[5]); t.set(Math.abs(n.y) < .9 ? 0 : 1, Math.abs(n.y) < .9 ? 1 : 0, 0).cross(n).normalize(); b.crossVectors(n, t);
    ray.origin.set(v[0] + n.x * .003, v[1] + n.y * .003, v[2] + n.z * .003); let occ = 0; const o = ray.origin;
    for (const d of dirs) { ray.direction.set(t.x * d[0] + b.x * d[1] + n.x * d[2], t.y * d[0] + b.y * d[1] + n.y * d[2], t.z * d[0] + b.z * d[1] + n.z * d[2]); const h = B.raycastFirst(ray, THREE.DoubleSide); if (h && h.distance < MAX) occ += 1 - .55 * (h.distance / MAX) ** 1.5; else if (ray.direction.y < -.01 && o.y / -ray.direction.y < .6) occ += .7; }
    let g = 0; for (const l of lamp) { const x = l[0] - o.x, y = l[1] - o.y, z = l[2] - o.z, d2 = x * x + y * y + z * z; if (d2 > .16) continue; const d = Math.sqrt(d2), c = (x * n.x + y * n.y + z * n.z) / d; if (c <= .02) continue; const e = l[3] * c / (d2 + .0005); if (e < .004) continue; if (d > .03) { ray.direction.set(x / d, y / d, z / d); const h = B.raycastFirst(ray, THREE.DoubleSide); if (h && h.distance < d - .014) continue; } g += e; }
    return [Math.max(.04, 1 - occ / RAYS), g];
  };
  const meta = { rigs, meshes: [] }, parts = []; let off = 0, nv = 0, nt = 0;
  const push = a => { const o = off; const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); parts.push(u); off += u.length; const pad = (4 - off % 4) % 4; if (pad) { parts.push(new Uint8Array(pad)); off += pad; } return o; };
  for (const [k, T] of bins) {
    const [rig, name] = k.split('|'), keep = M[name].userData.keepUV, piv = rigs[rig], ids = new Map(), V = [], I = [];
    for (const tr of T) {
      const [x, y, z] = tr, u = [y[0] - x[0], y[1] - x[1], y[2] - x[2]], w = [z[0] - x[0], z[1] - x[1], z[2] - x[2]], f = [Math.abs(u[1] * w[2] - u[2] * w[1]), Math.abs(u[2] * w[0] - u[0] * w[2]), Math.abs(u[0] * w[1] - u[1] * w[0])]; if (f[0] + f[1] + f[2] < 1e-12) continue; const ax = f[0] >= f[1] && f[0] >= f[2] ? 0 : f[1] >= f[2] ? 1 : 2;
      for (const v of tr) { const uv = keep ? [v[6], v[7]] : ax === 0 ? [v[2], v[1]] : ax === 1 ? [v[0], v[2]] : [v[0], v[1]]; const id = `${Math.round(v[0] * 2e4)},${Math.round(v[1] * 2e4)},${Math.round(v[2] * 2e4)},${Math.round(v[3] * 60)},${Math.round(v[4] * 60)},${Math.round(v[5] * 60)},${Math.round(uv[0] * 1e3)},${Math.round(uv[1] * 1e3)}`; let i = ids.get(id); if (i === undefined) { ids.set(id, i = V.length); V.push([...v.slice(0, 6), ...uv]); } I.push(i); }
    }
    const c = [0, 1, 2].map(i => { let a = 1e9, z = -1e9; for (const v of V) { a = Math.min(a, v[i]); z = Math.max(z, v[i]); } return [(a + z) / 2, Math.max((z - a) / 2, 1e-5)]; }); let us = 1e-5; for (const v of V) us = Math.max(us, Math.abs(v[6]), Math.abs(v[7]));
    const P = new Int16Array(V.length * 4), N = new Int16Array(V.length * 4), U = new Int16Array(V.length * 2), B = rig === 'four' ? acc.four : acc.two, lit = !M[name].isMeshBasicMaterial && !M[name].transparent;
    const cache = new Map(); V.forEach((v, i) => { let s = [1, 0]; if (lit) { const k2 = `${Math.round(v[0] * 5e3)},${Math.round(v[1] * 5e3)},${Math.round(v[2] * 5e3)},${Math.round(v[3] * 12)},${Math.round(v[4] * 12)},${Math.round(v[5] * 12)}`; s = cache.get(k2); if (!s) cache.set(k2, s = shade(v, B)); } P.set([0, 1, 2].map(j => Math.round((v[j] - c[j][0]) / c[j][1] * 32767)).concat(Math.round(s[0] * 32767)), i * 4); N.set([3, 4, 5].map(j => Math.round(v[j] * 32767)).concat(Math.round(Math.min(1, Math.sqrt(s[1] / 4)) * 32767)), i * 4); U.set([v[6] / us * 32767, v[7] / us * 32767], i * 2); });
    meta.meshes.push({ rig, mat: name, n: V.length, i: I.length, c: c.map((q, i) => q[0] - piv[i]), s: c.map(q => q[1]), us, P: push(P), N: push(N), U: push(U), I: push(V.length < 65536 ? new Uint16Array(I) : new Uint32Array(I)) }); nv += V.length; nt += I.length / 3;
  }
  let js = JSON.stringify(meta); while (js.length % 4) js += ' '; const H = new TextEncoder().encode(js), out = new Uint8Array(4 + H.length + off); new DataView(out.buffer).setUint32(0, H.length, true); out.set(H, 4); let o = 4 + H.length; for (const p of parts) { out.set(p, o); o += p.length; }
  return { out, nv, nt, meshes: meta.meshes.length, lamps: lamp.length };
}
