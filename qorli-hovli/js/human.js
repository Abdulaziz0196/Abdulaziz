// Realistik odamlar: MakeHuman asosidagi tana, teri, soch va kiyim (hum/*.json, base64), bitta umumiy suyak tizimi
const HM = {}, HT = {}, HMAT = {};
const HDEF = { // model: teri, kiyim, poyabzal, soch
  m1: { skin: 'skin_m', suit: 'suit_m1', shoes: 'sh_01', hair: 'hair_m1', brow: 'brow4' }, m2: { skin: 'skin_m', suit: 'suit_m2', shoes: 'sh_05', hair: 'hair_m2', brow: 'brow3' },
  m3: { skin: 'skin_m2', suit: 'suit_m3', shoes: 'sh_03', hair: 'hair_m3', brow: 'brow3' }, f1: { skin: 'skin_f', suit: 'suit_f1', shoes: 'sh_05', hair: 'hair_f1', brow: 'brow6' }
};
const DOWN = new THREE.Vector3(0, -1, 0);
async function loadHumans() {
  const L = new THREE.TextureLoader(), tex = (n, srgb, rep) => new Promise(r => { if (HT[n]) return r(HT[n]); L.load('hum/' + n, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; HT[n] = t; r(t); }, undefined, () => r(null)); });
  await Promise.all([...Object.keys(HDEF).map(async k => { try { const r = await fetch('hum/' + k + '.json'); if (r.ok) HM[k] = parseHuman(Uint8Array.from(atob((await r.json()).bin), c => c.charCodeAt(0)).buffer); } catch (e) { } }),
    ...Object.values(HDEF).flatMap(d => [tex(d.skin + '.jpg', 1), tex(d.suit + '.jpg', 1), tex(d.suit + '_n.jpg'), tex(d.shoes + '.jpg', 1), tex(d.hair + '.webp', 1), tex(d.brow + '.webp', 1)]), tex('sh_01_n.jpg'), tex('eye.jpg', 1), tex('lash.webp', 1), tex('jacket.jpg', 1), tex('jacket_n.jpg'), tex('hat_n.jpg')]);
}
function parseHuman(buf) {
  const n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let base = 4 + n;
  h.geo = {}; for (const p of h.parts) {
    let o = base + p.o; const take = (T, c) => { const a = new T(buf.slice(o, o + c * T.BYTES_PER_ELEMENT)); o += Math.ceil(c * T.BYTES_PER_ELEMENT / 4) * 4; return a; };
    const g = new THREE.BufferGeometry(), P = Float32Array.from(take(Int16Array, p.nv * 3), v => v / 10000), T = Float32Array.from(take(Int16Array, p.nv * 2), v => v / 10922), I = take(Uint16Array, p.ni), N = take(Int8Array, p.nv * 3), SI = take(Uint8Array, p.nv * 4), SW = take(Uint8Array, p.nv * 4);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(T, 2)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(SI, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(SW, 4, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); h.geo[p.k] = g;
  }
  // suyaklar: bog'lash holatida qo'llar yoyilgan, animatsiyada esa tinch holat "tik pastga"
  const J = h.j, ix = n => J.findIndex(j => j.n === n), X = J.map(j => new THREE.Vector3(...j.x)); h.Q = J.map(() => new THREE.Quaternion());
  for (const s of 'LR') { const D = (a, b, ...to) => { const q = new THREE.Quaternion().setFromUnitVectors(DOWN, X[ix(b)].clone().sub(X[ix(a)]).normalize()); for (const t of to) h.Q[ix(t + s)] = q; }; D('arm' + s, 'fore' + s, 'arm'); D('fore' + s, 'hand' + s, 'fore'); D('hand' + s, 'fg' + s, 'hand', 'fg', 'ft', 'th'); D('leg' + s, 'shin' + s, 'leg'); D('shin' + s, 'foot' + s, 'shin'); }
  h.inv = J.map((j, i) => new THREE.Matrix4().compose(X[i], h.Q[i], new THREE.Vector3(1, 1, 1)).invert());
  h.pos = J.map((j, i) => j.p < 0 ? X[i].clone() : X[i].clone().sub(X[j.p]).applyQuaternion(h.Q[j.p].clone().invert()));
  const d = (a, b) => X[ix(a)].distanceTo(X[ix(b)]); h.L = { th: d('legL', 'shinL'), sh: d('shinL', 'footL'), an: X[ix('footL')].y, hp: X[0].y - X[ix('legL')].y, ua: d('armL', 'foreL'), fa: d('foreL', 'handL') }; return h;
}
function humanMat(kind, d, col) {
  const key = kind + '|' + (d[kind] || '') + '|' + (col || ''); if (HMAT[key]) return HMAT[key]; const t = n => HT[n] || null, S = (p, o = {}) => patch(new THREE.MeshStandardMaterial(p), { snow: false, ...o }); let m;
  if (kind === 'skin') m = S({ map: t(d.skin + '.jpg'), roughness: .5, color: col || '#f4e0d0' }, { h: 1, emis: 'totalEmissiveRadiance+=diffuseColor.rgb*vec3(.055,.018,.01);' });
  else if (kind === 'suit') m = S({ map: t(d.suit + '.jpg'), normalMap: t(d.suit + '_n.jpg'), roughness: .88, side: THREE.DoubleSide, color: col || '#fff' });
  else if (kind === 'shoes') m = S({ map: t(d.shoes + '.jpg'), normalMap: d.shoes === 'sh_01' ? t('sh_01_n.jpg') : null, roughness: .55 });
  else if (kind === 'eye') m = S({ map: t('eye.jpg'), roughness: .06, envMapIntensity: .7 });
  else if (kind === 'hair') m = S({ map: t(d.hair + '.webp'), alphaTest: .38, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .62, color: col || '#fff' });
  else if (kind === 'brow') m = S({ map: t(d.brow + '.webp'), transparent: true, depthWrite: false, roughness: .9, polygonOffset: true, polygonOffsetFactor: -2, color: col || '#fff' });
  else if (kind === 'lash') m = S({ map: t('lash.webp'), transparent: true, depthWrite: false, side: THREE.DoubleSide, roughness: 1 });
  else if (kind === 'jacket') m = S({ map: t('jacket.jpg'), normalMap: t('jacket_n.jpg'), normalScale: new THREE.Vector2(.9, .9), roughness: .58, side: THREE.DoubleSide, color: col });
  else if (kind === 'hat') m = S({ normalMap: t('hat_n.jpg'), roughness: 1, side: THREE.DoubleSide, color: col });
  else if (kind === 'glove') m = S({ map: TX.fabric.d, normalMap: TX.fabric.n, roughness: .95, color: col });
  else m = S({ normalMap: TX.fabric.n, roughness: .7, side: THREE.DoubleSide, color: '#3b2b1f' });
  return HMAT[key] = m;
}
const _h1 = new THREE.Vector3(), _h2 = new THREE.Vector3(), _h3 = new THREE.Vector3(), _h4 = new THREE.Vector3(), _h5 = new THREE.Vector3(), _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion(), _hm = new THREE.Matrix4(), _hX = new THREE.Vector3(), _hY = new THREE.Vector3(), _hZ = new THREE.Vector3();
class HumanReal extends Human {
  build() {
    const o = this.o, h = this.h = HM[o.m], d = HDEF[o.m]; this.B = h.j.map((j, i) => { const b = new THREE.Bone(); b.name = j.n; b.position.copy(h.pos[i]); return b; }); h.j.forEach((j, i) => { (j.p < 0 ? this.g : this.B[j.p]).add(this.B[i]); this.j[j.n] = this.B[i]; }); this.sk = new THREE.Skeleton(this.B, h.inv);
    this.parts = h.parts.map(p => { const col = { jacket: o.coat, hat: o.hat, glove: o.glove || '#2b2f36', suit: o.tint && p.k === 'top' ? o.tint : null, skin: o.skinc, hair: o.hairc, brow: o.hairc }[p.m]; const m = new THREE.SkinnedMesh(h.geo[p.k], humanMat(p.m, d, col)); m.bind(this.sk, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.6); m.castShadow = !['lash', 'brow', 'eyes'].includes(p.k); m.receiveShadow = true; m.userData.f = p.f; this.g.add(m); return m; });
    this.scale = o.size || 1; this.g.scale.setScalar(this.scale); this.blink = 2; this.grip = 0;
  }
  dress() { if (!this.sk) this.build(); const cold = W.temp < 11; if (cold === this.cold) return; this.cold = cold; for (const m of this.parts) m.visible = m.userData.f === 'b' || (m.userData.f === 'w') === cold; }
  setTool(i) { if (i === this.tool) return; disposeGroup(this.toolG); this.toolG = null; this.tool = i; if (i > 0) { this.toolG = toolGeo(i); this.toolG.position.set(.035, -.085, .012); this.j.handR.add(this.toolG); } }
  reach(s, T, pole) { // ikki bo'g'inli IK: kaftni T nuqtaga olib boradi
    const J = this.j, A = J['arm' + s], F = J['fore' + s], ua = this.h.L.ua * this.scale, fa = this.h.L.fa * this.scale; A.parent.updateWorldMatrix(true, false); const S = _h1.setFromMatrixPosition(_hm.multiplyMatrices(A.parent.matrixWorld, A.matrix.compose(A.position, A.quaternion, A.scale))); const D = _h2.copy(T).sub(S); let l = D.length(); D.normalize(); l = clamp(l, .12, (ua + fa) * .995); const x = (ua * ua - fa * fa + l * l) / (2 * l), y = Math.sqrt(Math.max(0, ua * ua - x * x)); const Pp = _h3.copy(pole).addScaledVector(D, -pole.dot(D)).normalize(); const E = _h4.copy(D).multiplyScalar(x).addScaledVector(Pp, y), Fd = _h5.copy(D).multiplyScalar(l).sub(E).normalize(); _hY.copy(E).normalize().negate(); _hX.crossVectors(_hY, Fd).normalize(); _hZ.crossVectors(_hX, _hY); _hm.makeBasis(_hX, _hY, _hZ); _hq.setFromRotationMatrix(_hm); A.parent.getWorldQuaternion(_hq2).invert(); A.quaternion.copy(_hq2.multiply(_hq)); _hY.copy(Fd).negate(); _hZ.crossVectors(_hX, _hY); _hm.makeBasis(_hX, _hY, _hZ); _hq2.setFromRotationMatrix(_hm); F.quaternion.copy(_hq.invert().multiply(_hq2));
  }
  update(dt, spd, use) {
    const J = this.j, L = this.h.L, k = clamp(dt * 12), R = (n, x, y = 0, z = 0) => { const r = J[n].userData.r || (J[n].userData.r = [0, 0, 0]); r[0] = lerp(r[0], x, k); r[1] = lerp(r[1], y, k); r[2] = lerp(r[2], z, k); J[n].rotation.set(r[0], r[1], r[2]); };
    this.spd = lerp(this.spd, spd, clamp(dt * 9)); this.ph += dt * (3 + this.spd * 2.1) * (this.spd > .15 ? 1 : 0); const v = this.spd, a = clamp(v / 1.6), run = clamp((v - 3.2) / 1.8), sn = Math.sin(this.ph), cs = Math.cos(this.ph), t = U.uTime.value + (this.o.off || 0), br = Math.sin(t * 1.6), T = this.tool, w = use >= 0 ? use : 0, on = use >= 0;
    const long = T === 1 || T === 5 || T === 2; let lean = .02 * a + run * .17, twist = -sn * .1 * a, crouch = 0, sid = 0;
    let aL = [sn * (.42 + run * .4) * a, 0, .1], aR = [-sn * (.42 + run * .4) * a, 0, -.1], fL = -.22 - a * .12 - run * 1.15 - Math.max(0, -sn) * .25 * a, fR = -.22 - a * .12 - run * 1.15 - Math.max(0, sn) * .25 * a, tr = .55, hand = 0, gy = 0, look = 0;
    if (!a && !on) { sid = Math.sin(t * .31) > .2 ? 1 : -1; }
    if (long) {
      aR = [-.42 + br * .01, .15, -.12]; fR = -.95; tr = .62; gy = T === 2 ? -.55 : -.48; crouch = .04;
      if (on) if (T === 2) { const p = -1.55 + Math.sin(w * 6.283) * .4; aR = [p, .15, 0]; fR = -.5; tr = .5; lean = -.1; look = -.25; }
      else { // belkurak: suqish, ko'tarish, yonga otish
        const d1 = sstep(0, .42, w), up = sstep(.45, .7, w), th = sstep(.62, .85, w), back = sstep(.86, 1, w); lean = (.28 + d1 * .32) * (1 - up) + .1; crouch = (.12 + d1 * .2) * (1 - up) + .05; twist = -.95 * th * (1 - back); aR = [-.5 - d1 * .55 - up * .35 + back * .6, .1, -.1]; fR = -.75 + d1 * .35 - up * .5; tr = .45 + d1 * .25 + up * .45 - back * .5; look = d1 * .15 * (1 - up);
      }
    } else if (T === 3) { fR = -1.05; aR = [-.25 + aR[0] * .4, 0, -.1]; tr = 1.45; if (on) { const q = (w * 3) % 1, u = q < .55 ? sstep(0, .55, q) : 1 - sstep(.55, .72, q); aR = [-.95 - u * .95, .1, -.12]; fR = -.75 - u * .75; tr = 1.45; aL = [-1.15, -.25, .05]; fL = -.55; lean = .1; look = .05; } }
    else if (T === 4) { fR = -.9; aR = [-.25, .1, -.1]; tr = 1.2; if (on) { const q = w < .5 ? sstep(0, .5, w) : 1 - sstep(.5, .66, w); aR = [-.75 - q * 1.7, 0, -.05]; fR = -.45 - q * .9; tr = 1.35; gy = -.22; lean = .22 - q * .3; twist = .25 * q; crouch = .12; } }
    else if (T === 6) { fR = -1.2; aR = [-.3, 0, -.1]; if (on) { const q = sstep(0, .4, w), r = sstep(.4, .7, w); aR = [-2.4 * q + 1.5 * r, 0, -.35 * q]; fR = -1.5 + r * 1.2; twist = -.5 * q + .9 * r; lean = .1 * r; } }
    else if (on) { const s = Math.sin(w * Math.PI); aR = [-1.25 * s, 0, 0]; fR = -.55; }
    if (this.wave > 0) { this.wave -= dt; aL = [-2.55, 0, .35 + Math.sin(t * 9) * .22]; fL = -.55; gy = 0; }
    if (this.sit) { crouch = 0; aL = [-.5, 0, .1]; aR = [-.5, 0, -.1]; fL = fR = -.9; }
    // oyoqlar: son, tizza, to'piq; tos balandligi tik turgan oyoqdan hisoblanadi
    const A = a * (.4 + run * .42); let hy = 0; const leg = (s, q, c) => { const th = q * A + .05 * a + crouch * 1.1, kn = a * (.08 + (.72 + run * .75) * Math.max(0, c) ** 1.2) + a * run * .25 + crouch * 2, foot = th - kn; if (this.sit) { R('leg' + s, -1.5); R('shin' + s, 1.45); R('foot' + s, 0); hy = Math.max(hy, .02); return; } R('leg' + s, -th, 0, (s === 'L' ? 1 : -1) * (.03 + crouch * .25)); R('shin' + s, kn); const push = Math.max(0, -q) * a * .35; R('foot' + s, foot * .75 + push - lean * 0); const r1 = -J['leg' + s].userData.r[0], r2 = J['shin' + s].userData.r[0]; hy = Math.max(hy, L.th * Math.cos(r1) + L.sh * Math.cos(r1 - r2)); };
    leg('L', sn, cs); leg('R', -sn, -cs); this.hy = lerp(this.hy === undefined ? hy : this.hy, hy, clamp(dt * 20)); J.hips.position.y = L.an + L.hp + (this.sit ? .02 : this.hy) + run * Math.abs(cs) * .05; J.hips.position.x = sid * .012 + sn * .012 * a;
    R('hips', lean * .25, sn * .09 * a, cs * .03 * a); R('spine', lean * .4, twist * .45 - sn * .05 * a, -cs * .02 * a); R('chest', lean * .35 + br * .012, twist * .55 - sn * .06 * a); const g = Math.sin(t * .37) * Math.sin(t * .23); R('neck', -lean * .45 + (this.look || 0) * .4 + look, g * .12 * (1 - a) - twist * .3); R('head', -lean * .45 + (this.look || 0) * .6 + look, g * .22 * (1 - a) - twist * .35, Math.sin(t * .29) * .025);
    for (const [s, q] of [['L', 1], ['R', -1]]) { R('sh' + s, 0, 0, q * (-.13 + br * .012 + (Math.min(0, (s === 'L' ? aL : aR)[0] + 1.2) * -.16))); }
    R('armR', ...aR); R('foreR', fR); R('handR', 0, 0, 0); if (this.toolG) { this.tr = lerp(this.tr === undefined ? tr : this.tr, tr, k); this.toolG.rotation.x = this.tr; }
    if (gy && this.toolG) { this.g.updateMatrixWorld(true); const P = _hZ.set(0, gy, 0).applyMatrix4(this.toolG.matrixWorld), y = this.g.rotation.y, tp = new THREE.Vector3(P.x + Math.cos(y) * .055, P.y + .03, P.z - Math.sin(y) * .055), pole = new THREE.Vector3(Math.cos(y) * .55 - Math.sin(y) * .35, -.75, -Math.sin(y) * .55 - Math.cos(y) * .35), D = _h5.copy(tp).sub(_h4.setFromMatrixPosition(J.armL.matrixWorld)).normalize(); tp.addScaledVector(D, -.075); this.reach('L', tp, pole); J.armL.userData.r = [J.armL.rotation.x, J.armL.rotation.y, J.armL.rotation.z]; J.foreL.userData.r = [J.foreL.rotation.x, 0, 0]; R('handL', 0, 0, 0); } else { R('armL', ...aL); R('foreL', fL); }
    const gr = T > 0 ? 1.25 : .28 + run * .7, gl = gy ? 1.2 : .28 + run * .7; R('fgR', 0, 0, gr); R('ftR', 0, 0, gr * 1.1); R('fgL', 0, 0, -gl); R('ftL', 0, 0, -gl * 1.1); R('thR', gr * -.2, 0, gr * .3); R('thL', gl * -.2, 0, -gl * .3);
    this.blink -= dt; const bl = this.blink < .16 ? Math.sin(clamp(this.blink / .16) * Math.PI) : 0; if (this.blink < 0) this.blink = 1.5 + Math.random() * 4; J.lidL.rotation.x = J.lidR.rotation.x = bl * .42; J.jaw.rotation.x = this.talk > 0 ? (this.talk -= dt, .05 + .05 * Math.sin(t * 17) * Math.sin(t * 7)) : 0; J.head.scale.setScalar(J.head.visible ? 1 : .001);
    if (W.temp < 3 && Math.random() < dt * .5) { const y = this.g.rotation.y; puff(this.g.position.x + Math.sin(y) * .2, this.g.position.y + 1.6, this.g.position.z + Math.cos(y) * .2, Math.sin(y) * .25, .08, Math.cos(y) * .25, .1, 1.1, .2, 1, 0, .22); }
  }
  destroy() { disposeGroup(this.toolG); this.toolG = null; scene.remove(this.g); if (this.sk) this.sk.dispose(); }
}
const mkHuman = o => HM[o.m] ? new HumanReal(o) : new Human(o);
