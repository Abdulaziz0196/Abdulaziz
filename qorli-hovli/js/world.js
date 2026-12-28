// Dunyo: relyef, tog'lar, osmon, daraxtlar, yog'in, qor maydoni, fasllar
const PLOT = 18, FIELD = 21, ROADZ = 27, POND = { x: 52, z: -46, r: 13, y: -.55 };
let scene, renderer, camera;
const _h = new Map();
function hash2(x, z) { let n = Math.imul(x, 374761393) + Math.imul(z, 668265263); n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
function vnoise(x, z) { const i = Math.floor(x), j = Math.floor(z); let u = x - i, v = z - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); return lerp(lerp(hash2(i, j), hash2(i + 1, j), u), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), u), v); }
function fbm(x, z, o = 4) { let a = .5, s = 0, t = 0; for (let i = 0; i < o; i++) { s += a * vnoise(x, z); t += a; a *= .5; x = x * 2.03 + 17; z = z * 2.03 + 31; } return s / t; }
function rawH(x, z) {
  const r = Math.max(Math.abs(x) - 24, Math.abs(z) - 24, 0), a = sstep(0, 45, r), b = sstep(7, 55, Math.abs(z - ROADZ));
  let h = (fbm(x * .012 + 5, z * .012 + 9) * 22 - 7 + fbm(x * .06, z * .06, 3) * 1.6) * a * b + sstep(70, 240, -z) * 34 * b;
  const d = Math.hypot(x - POND.x, z - POND.z); h *= sstep(17, 44, d); return h - (1 - sstep(8, 16, d)) * 2.2;
}
const TN = 160, TC = 3, TH = new Float32Array((TN + 1) * (TN + 1));
function terrainH(x, z) { const u = clamp(x / TC + TN / 2, 0, TN - .001), v = clamp(z / TC + TN / 2, 0, TN - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (TN + 1) + i; return lerp(lerp(TH[k], TH[k + 1], a), lerp(TH[k + TN + 1], TH[k + TN + 2], a), b); }

class SnowField {
  constructor(x0, z0, nx, nz, c, base, roof) {
    Object.assign(this, { x0, z0, nx: nx + 1, nz: nz + 1, c, roof }); const n = this.nx * this.nz; this.n = n;
    this.d = new Float32Array(n); this.base = new Float32Array(n); this.mask = new Uint8Array(n).fill(1); this.dirty = true;
    const P = new Float32Array(n * 3), uv = new Float32Array(n * 2), ix = [];
    for (let j = 0, i = 0; j < this.nz; j++) for (let k = 0; k < this.nx; k++, i++) { const x = x0 + k * c, z = z0 + j * c; this.base[i] = base(x, z); P[i * 3] = x; P[i * 3 + 2] = z; uv[i * 2] = x * .45; uv[i * 2 + 1] = z * .45; if (roof && (!j || !k || j === this.nz - 1 || k === this.nx - 1)) this.mask[i] = 0; if (k < nx && j < nz) ix.push(i, i + this.nx, i + 1, i + 1, i + this.nx, i + this.nx + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.BufferAttribute(new Float32Array(n), 1)); g.setIndex(ix);
    this.mesh = new THREE.Mesh(g, SnowField.mat || (SnowField.mat = patch(new THREE.MeshStandardMaterial({ map: TX.snow.d, normalMap: TX.snow.n, normalScale: new THREE.Vector2(.5, .5), roughness: .78 }), {
      snow: false, vhead: 'attribute float aD; varying float vD;', vert: 'vD=aD;', fhead: 'varying float vD;',
      frag: 'vec3 n9=texture2D(uN,vWP.xz*1.3).rgb; if(vD<.012+n9.g*.05) discard; diffuseColor.rgb*=mix(vec3(.62,.6,.58),vec3(1.),smoothstep(.02,.12,vD));',
      emis: 'float sp_=texture2D(uN,vWP.xz*7.3+cameraPosition.xz*.21).b*texture2D(uN,vWP.zx*9.1-cameraPosition.zx*.17).b; totalEmissiveRadiance+=vec3(.9,.95,1.)*smoothstep(.66,.8,sp_)*.35*(1.-uGlow);' })));
    this.mesh.receiveShadow = true; this.mesh.castShadow = false; this.mesh.frustumCulled = false; scene.add(this.mesh);
  }
  idx(x, z) { const k = Math.round((x - this.x0) / this.c), j = Math.round((z - this.z0) / this.c); return k < 0 || j < 0 || k >= this.nx || j >= this.nz ? -1 : j * this.nx + k; }
  at(x, z) { const u = (x - this.x0) / this.c, v = (z - this.z0) / this.c; if (u < 0 || v < 0 || u >= this.nx - 1 || v >= this.nz - 1) return -1; const i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * this.nx + i, d = this.d; return lerp(lerp(d[k], d[k + 1], a), lerp(d[k + this.nx], d[k + this.nx + 1], a), b); }
  each(x, z, r, f) { const c = this.c, k0 = Math.max(0, Math.ceil((x - r - this.x0) / c)), k1 = Math.min(this.nx - 1, (x + r - this.x0) / c | 0), j0 = Math.max(0, Math.ceil((z - r - this.z0) / c)), j1 = Math.min(this.nz - 1, (z + r - this.z0) / c | 0); for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) { const q = Math.hypot(this.x0 + k * c - x, this.z0 + j * c - z) / r; if (q < 1) f(j * this.nx + k, q, k, j); } }
  dig(x, z, r, amt) { let v = 0; this.each(x, z, r, (i, q) => { const t = Math.min(this.d[i], amt * (1 - q * q * q)); this.d[i] -= t; if (this.d[i] < .015) this.d[i] = 0; v += t; }); this.dirty = true; return v * this.c * this.c; }
  drop(x, z, r, vol) {
    let s = 0; this.each(x, z, r, (i, q) => { if (this.mask[i]) s += 1 - q * q; }); if (!s) return; const h = vol / (this.c * this.c) / s;
    this.each(x, z, r, (i, q) => { if (this.mask[i]) this.d[i] = Math.min(2, this.d[i] + h * (1 - q * q)); });
    for (let it = 0; it < 3; it++) this.each(x, z, r + .9, (i, q, k, j) => { if (k < 1 || j < 1 || k > this.nx - 2 || j > this.nz - 2) return; for (const o of [1, -1, this.nx, -this.nx]) { const e = this.d[i] - this.d[i + o]; if (e > this.c * .95 && this.mask[i + o]) { const t = (e - this.c * .95) * .25; this.d[i] -= t; this.d[i + o] += t; } } });
    this.dirty = true;
  }
  grow(a) { const d = this.d, m = this.mask; for (let i = 0; i < this.n; i++) if (m[i]) d[i] = a > 0 ? d[i] + a * clamp(1.3 - d[i]) : Math.max(0, d[i] + a); this.dirty = true; }
  fill(v) { for (let i = 0; i < this.n; i++) this.d[i] = this.mask[i] ? v * (.92 + .16 * hash2(i, 3)) : 0; this.dirty = true; }
  setMask(x0, x1, z0, z1, v) { for (let j = 0, i = 0; j < this.nz; j++) for (let k = 0; k < this.nx; k++, i++) { const x = this.x0 + k * this.c, z = this.z0 + j * this.c; if (x > x0 && x < x1 && z > z0 && z < z1) { this.mask[i] = v; if (!v) this.d[i] = 0; } } this.dirty = true; }
  stat(x0, x1, z0, z1, lim = .07) { let n = 0, c = 0, s = 0; for (let j = Math.max(0, Math.ceil((z0 - this.z0) / this.c)); j < this.nz && this.z0 + j * this.c <= z1; j++) for (let k = Math.max(0, Math.ceil((x0 - this.x0) / this.c)); k < this.nx && this.x0 + k * this.c <= x1; k++) { const i = j * this.nx + k; if (!this.mask[i]) continue; n++; s += this.d[i]; if (this.d[i] < lim) c++; } return { clear: n ? c / n : 1, avg: n ? s / n : 0 }; }
  update() {
    if (!this.dirty) return; this.dirty = false; const g = this.mesh.geometry, P = g.attributes.position.array, N = g.attributes.normal.array, A = g.attributes.aD.array, { nx, nz, d, base, n, c } = this; let any = false;
    for (let i = 0; i < n; i++) { const v = d[i]; A[i] = v; if (v > .01) any = true; P[i * 3 + 1] = v > .01 ? base[i] + v : base[i] - .05; }
    for (let j = 0, i = 0; j < nz; j++) for (let k = 0; k < nx; k++, i++) { const l = k ? i - 1 : i, r = k < nx - 1 ? i + 1 : i, u = j ? i - nx : i, w = j < nz - 1 ? i + nx : i; const a = -(base[r] + d[r] - base[l] - d[l]) / ((r - l) * c), b = -(base[w] + d[w] - base[u] - d[u]) / ((w - u) / nx * c), q = 1 / Math.hypot(a, b, 1); N[i * 3] = a * q; N[i * 3 + 1] = q; N[i * 3 + 2] = b * q; }
    this.mesh.visible = any; g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = g.attributes.aD.needsUpdate = true;
  }
  save() { let s = ''; for (let i = 0; i < this.n; i++) s += String.fromCharCode(Math.min(255, Math.round(this.d[i] * 100))); return btoa(s); }
  load(b) { try { const s = atob(b); if (s.length !== this.n) return false; for (let i = 0; i < this.n; i++) this.d[i] = this.mask[i] ? s.charCodeAt(i) / 100 : 0; this.dirty = true; return true; } catch (e) { return false; } }
}

const W = { month: 11.5, tod: 10, temp: -3, weather: 0, want: 0, prec: 0, cloud: 0, depth: 0, mode: 'real', clock: false, force: -1, nextW: 40, sunDir: new THREE.Vector3(0, 1, 0), night: 0, trees: [], leavesOn: 0 };
const TEMPS = [-4, -2, 5, 12, 18, 24, 27, 25, 19, 12, 4, -2];
const mlerp = (arr, m) => { m = ((m - .5) % 12 + 12) % 12; const i = m | 0, f = m - i; return lerp(arr[i], arr[(i + 1) % 12], f); };
const mcol = (arr, m, out) => { m = ((m - .5) % 12 + 12) % 12; const i = m | 0; return out.set(arr[i]).lerp(_c.set(arr[(i + 1) % 12]), m - i); };
const GRASS = ['#6d6440', '#6b6340', '#66703a', '#5f7836', '#586f30', '#5d7234', '#74793a', '#7d8038', '#7c7a38', '#7a6b36', '#6f6038', '#6c623e'];
const LEAFA = ['#6b4a26', '#6b4a26', '#8fae4e', '#6d9c36', '#4c8428', '#3f7524', '#3e7023', '#4a7225', '#7f8a2a', '#d08a1e', '#a4551c', '#6b4a26'], LEAFB = ['#6b4a26', '#6b4a26', '#a8bf60', '#83b044', '#5d9433', '#4c822a', '#4a7c28', '#5c7f2a', '#b0982c', '#c94f1c', '#7d3c18', '#6b4a26'];
const LEAF = [0, 0, .12, .7, 1, 1, 1, 1, .95, .7, .16, 0], BLOOM = [0, 0, .75, .8, 0, 0, 0, 0, 0, 0, 0, 0], DEPTH = [.42, .34, .04, 0, 0, 0, 0, 0, 0, 0, .05, .3];
const seasonOf = m => { m = Math.floor(m) % 12; return m < 2 || m === 11 ? 0 : m < 5 ? 1 : m < 8 ? 2 : 3; };

let terrain, sky, skyScene, pmrem, sun, hemi, field, precip, rain, grassM, leavesM, groundLeaves = [], envT = -99, envKey = '', smoke, puffs = [], lampPool = [], lamps = [], snowSlabs = [], water, QUAL = 1;
const FOGC = new THREE.Color(), SKYU = { uZ: { value: new THREE.Color() }, uH: { value: new THREE.Color() }, uG: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3() }, uSunC: { value: new THREE.Color() }, uCl: { value: 0 }, uNight: { value: 0 }, uTime: U.uTime, uDisc: { value: 1 }, uN: U.uN, uFogA: { value: 0 } };

function makeSky() {
  const mk = () => new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false, uniforms: SKYU,
    vertexShader: 'varying vec3 vP; void main(){ vP=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position*100.,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 vP; uniform vec3 uZ,uH,uG,uSun,uSunC; uniform float uCl,uNight,uTime,uDisc,uFogA; uniform sampler2D uN;
    float hs(vec3 p){ return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453); }
    void main(){ vec3 d=normalize(vP); float y=d.y; vec3 c=mix(uH,uZ,pow(clamp(y,0.,1.),.48)); float sd=max(dot(d,uSun),0.);
     c+=uSunC*(pow(sd,8.)*.16+pow(sd,90.)*.35)*(1.-uCl*.85); 
     if(uNight>.02&&y>0.){ vec3 q=floor(d*190.); float s=hs(q); vec3 f=fract(d*190.)-.5; c+=vec3(.9,.95,1.)*step(.9965,s)*smoothstep(.4,.05,length(f))*uNight*(1.-uCl)*1.2; vec3 md=normalize(vec3(-.35,.55,.6)); float m=dot(d,md); c+=vec3(.95,.96,1.)*smoothstep(.99955,.9997,m)*uNight*(1.-uCl)*2.2; c+=vec3(.25,.3,.42)*pow(max(m,0.),60.)*uNight*.5; }
     c+=uSunC*smoothstep(.9994,.9998,sd)*22.*uDisc*(1.-uCl);
     if(y>.01){ vec2 u=d.xz/(y+.12)*.09+uTime*.0011; float n=texture2D(uN,u).r*.6+texture2D(uN,u*2.7+.3).r*.28+texture2D(uN,u*7.1).g*.12; float k=smoothstep(.66-uCl*.62,.86-uCl*.42,n)*smoothstep(.01,.2,y); float n2=texture2D(uN,u+uSun.xz*.012).r; vec3 cc=mix(uH*1.02+uSunC*.22*(1.-uCl),uZ*.55+uH*.42,clamp(.35+uCl*.45+(n-n2)*1.4,0.,1.)); c=mix(c,cc,k*.92); }
     c=mix(c,uH,uFogA*smoothstep(.55,.0,y)); c=mix(c,uG,smoothstep(0.,-.08,y)); gl_FragColor=vec4(c,1.);
     #include <tonemapping_fragment>
     #include <colorspace_fragment>
    }` }));
  sky = mk(); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
  skyScene = new THREE.Scene(); const s2 = mk(); s2.frustumCulled = false; skyScene.add(s2); pmrem = new THREE.PMREMGenerator(renderer);
}
const TERR = { snow: false, vhead: 'attribute float aO; varying float vO;', vert: 'transformed.y+=uSnowH*aO; vO=aO;',
  fhead: 'varying float vO; uniform vec3 uGrass,uGrass2; uniform vec4 uPath; uniform float uSnowline; uniform sampler2D uTgrass,uTrock,uTasphalt,uTgravel;',
  frag: `vec3 a1=texture2D(uN,vWP.xz*.013).rgb,a2=texture2D(uN,vWP.xz*.11).rgb,a3=texture2D(uN,vWP.xz*.83).rgb; float up=normalize(vWN).y;
   vec3 pg=texture2D(uTgrass,vWP.xz*.42).rgb*4.4,pr=texture2D(uTrock,vWP.xz*.21).rgb*4.4,pa=texture2D(uTasphalt,vWP.xz*.3).rgb*4.4,pv=texture2D(uTgravel,vWP.xz*.8).rgb*4.4; vec3 gr=mix(uGrass,uGrass2,a1.r)*(.6+.5*a2.g+.2*a3.b)*pg; vec3 di=vec3(.17,.115,.07)*(.6+.6*a2.g)*(.4+.6*pg); vec3 g=mix(gr,di,smoothstep(.55,.8,a2.r*.6+a1.g*.4+.05));
   vec3 rk=vec3(.25,.235,.22)*(.6+a2.r*.6)*pr; g=mix(rk,g,smoothstep(.72,.86,up+(a2.g-.5)*.1));
   float pth=(1.-smoothstep(uPath.y*.85,uPath.y*1.15,abs(vWP.x-uPath.x)+(a3.g-.5)*.4))*step(uPath.z,vWP.z)*step(vWP.z,uPath.w+3.5); g=mix(g,vec3(.33,.31,.28)*(.75+a2.g*.4)*pv,pth);
   float rd=abs(vWP.z-27.); float asp=1.-smoothstep(3.3,3.6,rd+(a2.g-.5)*.4); vec3 as=vec3(.085,.087,.092)*(.8+a2.r*.35)*pa; as=mix(as,vec3(.6),step(abs(rd-.02),.07)*step(.5,fract(vWP.x/6.))*.7); g=mix(g,as,asp);
   float tr=smoothstep(.5,.2,abs(abs(rd-1.75)-.85)); float sc=uCover*vO; sn_=smoothstep(.25,.6,sc*1.25-(a2.g*.5+a3.g*.2)*(1.-uCover)); sn_*=1.-asp*(.18+.62*tr*(.5+.5*a3.g)); sn_*=smoothstep(.55,.72,up+(a2.g-.5)*.15);
   vec3 sw=mix(vec3(.88,.91,.96),vec3(.55,.55,.56),asp*.55)*(.93+a3.b*.09); diffuseColor.rgb=mix(g*(1.-.35*uWet),sw,sn_);`,
  norm: `{ vec2 e=vec2(.0035,0.); vec2 q=vWP.xz*.42; float h0=texture2D(uN,q).b*.6+texture2D(uN,q*.3).g; float hx=texture2D(uN,q+e.xy).b*.6+texture2D(uN,q*.3+e.xy).g; float hz=texture2D(uN,q+e.yx).b*.6+texture2D(uN,q*.3+e.yx).g; vec3 wn=normalize(vWN)+vec3(h0-hx,0.,h0-hz)*mix(1.5,.28,sn_)*exp(-length(vWP-cameraPosition)*.012); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }` };
function makeTerrain() {
  const n = TN + 1; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) TH[j * n + i] = rawH((i - TN / 2) * TC, (j - TN / 2) * TC);
  const P = new Float32Array(n * n * 3), O = new Float32Array(n * n), ix = [];
  for (let j = 0, k = 0; j < n; j++) for (let i = 0; i < n; i++, k++) { const x = (i - TN / 2) * TC, z = (j - TN / 2) * TC; P.set([x, TH[k], z], k * 3); const road = Math.abs(z - ROADZ) < 3.1; O[k] = Math.abs(x) >= FIELD || Math.abs(z) >= FIELD ? road ? .25 : 1 : 0; if (i < TN && j < TN) ix.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aO', new THREE.BufferAttribute(O, 1)); g.setIndex(ix); g.computeVertexNormals();
  terrain = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .95 }), TERR)); terrain.receiveShadow = true; scene.add(terrain);
  // Tog'lar halqasi
  const A = 200, R = 26, p2 = [], i2 = [];
  for (let r = 0; r <= R; r++) for (let a = 0; a <= A; a++) {
    const t = a / A * 6.2832, rr = 215 + Math.pow(r / R, 1.6) * 1500, x = Math.sin(t) * rr, z = -Math.cos(t) * rr, nn = .3 + .7 * sstep(-.35, .75, Math.cos(t)), f = r / R;
    const X = Math.sin(t % 6.2832), ridge = 1 - Math.abs(fbm(x * .0032 + 40, z * .0032 + 7, 6) * 2 - 1), h = Math.pow(ridge, 2.3) * 330 * nn * sstep(.12, .72, f) + fbm(x * .02, z * .02, 4) * 40 * sstep(0, .3, f) + rawEdge(x, z) - 3;
    p2.push(x, h, z); if (r < R && a < A) { const k = r * (A + 1) + a; i2.push(k, k + 1, k + A + 1, k + 1, k + A + 2, k + A + 1); }
  }
  const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(p2, 3)); m.setIndex(i2); m.computeVertexNormals();
  scene.add(new THREE.Mesh(m, patch(new THREE.MeshStandardMaterial({ roughness: 1, side: THREE.DoubleSide }), { snow: false, fhead: 'uniform vec3 uGrass,uGrass2; uniform float uSnowline; uniform sampler2D uTrock;',
    frag: 'vec3 bw=pow(abs(normalize(vWN)),vec3(3.)); bw/=bw.x+bw.y+bw.z; vec3 a1=texture2D(uN,vWP.xz*.0021).rgb,a2=texture2D(uN,vWP.xz*.011).rgb*bw.y+texture2D(uN,vWP.zy*.011).rgb*bw.x+texture2D(uN,vWP.xy*.011).rgb*bw.z,a3=texture2D(uN,vWP.xz*.043).rgb*bw.y+texture2D(uN,vWP.zy*.043).rgb*bw.x+texture2D(uN,vWP.xy*.043).rgb*bw.z; float up=abs(normalize(vWN).y); vec3 g=mix(uGrass*.55,uGrass2*.4,a1.r)*(.5+a2.g*.7); g=mix(g,vec3(.045,.07,.045),smoothstep(.45,.6,a2.r)*smoothstep(190.,90.,vWP.y)); vec3 rk=mix(vec3(.2,.185,.175),vec3(.32,.3,.28),a2.g)*(.7+a3.r*.4)*(texture2D(uTrock,vWP.zy*.02).rgb*bw.x+texture2D(uTrock,vWP.xy*.02).rgb*bw.z+texture2D(uTrock,vWP.xz*.02).rgb*bw.y)*4.; g=mix(rk,g,smoothstep(.72,.9,up+(a2.g-.5)*.2)*smoothstep(260.,120.,vWP.y+a1.g*60.)); sn_=smoothstep(-25.,35.,vWP.y-uSnowline+(a2.r-.5)*110.)*smoothstep(.42,.7,up+(a3.g-.5)*.35); diffuseColor.rgb=mix(g,vec3(.86,.9,.96),sn_);',
    norm: '{ vec2 q=vWP.xz*.014; float e=.004; float h0=texture2D(uN,q).r+texture2D(uN,q*3.).g*.4; float hx=texture2D(uN,q+vec2(e,0.)).r+texture2D(uN,q*3.+vec2(e,0.)).g*.4; float hz=texture2D(uN,q+vec2(0.,e)).r+texture2D(uN,q*3.+vec2(0.,e)).g*.4; vec3 wn=normalize(vWN)+vec3(h0-hx,0.,h0-hz)*mix(1.2,4.5,smoothstep(.5,.9,abs(normalize(vWN).y))); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }' })));
  // Hovuz
  water = new THREE.Mesh(new THREE.CircleGeometry(POND.r + 2, 48).rotateX(-Math.PI / 2), patch(new THREE.MeshStandardMaterial({ color: 0x16323a, roughness: .06, metalness: .1, envMapIntensity: 1.3 }), { snow: false,
    frag: 'float ice_=smoothstep(.3,.9,uCover); vec3 b1=texture2D(uN,vWP.xz*.09).rgb; diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.42,.55,.62),vec3(.85,.9,.95),smoothstep(.35,.7,b1.r)),ice_);', rough: 'roughnessFactor=mix(.05,.35,ice_);',
    norm: '{ vec2 q=vWP.xz*.16; float t=uTime*.018; vec3 w=texture2D(uN,q+t).rgb+texture2D(uN,q*1.7-t).rgb-1.; vec3 wn=normalize(vec3(w.r*.22*(1.-ice_),1.,w.g*.22*(1.-ice_))); normal=normalize((viewMatrix*vec4(wn,0.)).xyz); }' })); water.position.set(POND.x, POND.y, POND.z); water.receiveShadow = true; scene.add(water);
}
const rawEdge = (x, z) => rawH(clamp(x, -240, 240), clamp(z, -240, 240));

// Daraxtlar
function spruceGeo() {
  const r = rng(3), p = [], n = [], u = [], N = 17;
  for (let l = 0; l < N; l++) { const t = l / N, y = .9 + t * 8.2, len = (1 - t) * 2.7 + .35, c = 9 - (t * 4 | 0); for (let k = 0; k < c; k++) {
    const a = (k + (l % 2) * .5 + r() * .35) / c * 6.283, w = len * .42, s = Math.sin(a), co = Math.cos(a), L = len * (.85 + r() * .3), dr = .16 + (1 - t) * .3 + r() * .1, pt = (f, sd) => [s * L * f + co * w * sd, y + L * (.16 * f - dr * f * f * 1.5) - Math.abs(sd) * w * .22, co * L * f - s * w * sd];
    for (let q = 0; q < 2; q++) { const f0 = q / 2, f1 = (q + 1) / 2; for (const sd of [-1, 1]) { const A = pt(f0, 0), B = pt(f0, sd), C = pt(f1, sd), D = pt(f1, 0), uv = [[.5, f0], [.5 + sd * .5, f0], [.5 + sd * .5, f1], [.5, f1]], V = [A, B, C, D]; for (const i of sd > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) { p.push(...V[i]); u.push(...uv[i]); const o = _v.set(V[i][0], 0, V[i][2]).normalize(); const m = Math.hypot(o.x * .55, .85, o.z * .55); n.push(o.x * .55 / m, .85 / m, o.z * .55 / m); } } } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); return g;
}
function leafyGeo(poplar, seed) {
  const r = rng(seed), b = new Builder(), tips = [], up = new THREE.Vector3(0, 1, 0);
  const br = (p, d, len, rad, dep) => { const e = p.clone().addScaledVector(d, len), g = new THREE.CylinderGeometry(rad * .62, rad, len, dep > 2 ? 4 : 7, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); g.translate((p.x + e.x) / 2, (p.y + e.y) / 2, (p.z + e.z) / 2); b.add(g, 'bark', '#fff'); if (dep >= 2) tips.push(e.clone(), p.clone().lerp(e, .5)); if (dep >= 4) return; const c = poplar ? (dep ? 2 : 1) : dep ? 3 : 4; for (let i = 0; i < c; i++) { const sp = poplar ? .32 : .5 + r() * .45, a = (i + r()) / c * 6.283, v = d.clone().multiplyScalar(1).add(new THREE.Vector3(Math.cos(a) * sp, .18 + (poplar ? .5 : 0), Math.sin(a) * sp)).normalize(); br(e, v, len * (.62 + r() * .22), rad * .58, dep + 1); } };
  if (poplar) { b.cyl('bark', '#fff', .04, .17, 11, 0, 5.5, 0, 8); for (let i = 0; i < 40; i++) { const y = 1.6 + i * .24, a = i * 2.4, l = 1.5 * Math.sin(Math.PI * clamp((y - .6) / 11)) + .35; const d = new THREE.Vector3(Math.cos(a) * .42, 1, Math.sin(a) * .42).normalize(), p = new THREE.Vector3(0, y, 0), e = p.clone().addScaledVector(d, l), g = new THREE.CylinderGeometry(.012, .035, l, 4, 1, true); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d)); g.translate((p.x + e.x) / 2, (p.y + e.y) / 2, (p.z + e.z) / 2); b.add(g, 'bark', '#fff'); tips.push(e, p.clone().lerp(e, .55)); } }
  else br(new THREE.Vector3(0, -.1, 0), new THREE.Vector3(.04, 1, .02).normalize(), 1.7, .17, 0);
  const p = [], n = [], u = [], q = [], C = new THREE.Vector3(0, poplar ? 6 : 3.6, 0), st = Math.max(1, Math.ceil(tips.length / 170));
  tips.forEach((t, i) => { if (i % st) return; const s = (poplar ? .62 : .85) * (.8 + r() * .5), a = r() * 6.28, rr = r(); const nn = t.clone().sub(C).normalize(); nn.y += .35; nn.normalize(); for (let c = 0; c < 2; c++) { const x = Math.cos(a + c * 1.57) * s, z = Math.sin(a + c * 1.57) * s, V = [[-x, -s, -z], [x, -s, z], [x, s, z], [-x, s, -z]], uv = [[0, 0], [1, 0], [1, 1], [0, 1]]; for (const k of [0, 1, 2, 0, 2, 3]) { p.push(...V[k]); u.push(...uv[k]); n.push(nn.x, nn.y, nn.z); q.push(t.x, t.y, t.z, rr); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(q, 4)); return [Builder.merge(b.parts.bark), g];
}
const WINDV = 'float wv=(sin(uTime*1.3+transformed.x+transformed.y*.7)+sin(uTime*2.1+transformed.z*1.3))*.012*uWind*transformed.y; transformed.x+=wv; transformed.z+=wv*.6;';
let treeSets = [];
function makeTrees() {
  const R = rng(21), sets = { s: [], a: [], p: [] };
  const free = (x, z, m) => Math.max(Math.abs(x), Math.abs(z)) > 21 + m && Math.abs(z - ROADZ) > 6.5 && Math.hypot(x - POND.x, z - POND.z) > POND.r + 4 && !NEIGH.some(h => Math.abs(h[0] - x) < 9 && Math.abs(h[1] - z) < 8);
  const put = (k, x, z, s) => { const y = terrainH(x, z) - .06, t = { k, x, z, y, s, ry: R() * 6.28, i: sets[k].length, hp: 4, up: true }; sets[k].push(t); W.trees.push(t); };
  let c = 0; for (let i = 0; i < 4000 && c < 330; i++) { const x = (R() - .5) * 440, z = (R() - .62) * 400, d = fbm(x * .02 + 3, z * .02, 3) + sstep(20, 200, -z) * .16; if (d < .5 || !free(x, z, 2)) continue; put('s', x, z, .65 + R() * .9); c++; }
  c = 0; for (let i = 0; i < 2000 && c < 80; i++) { const x = (R() - .5) * 260, z = (R() - .45) * 200; if (free(x, z, 3)) { put('a', x, z, .8 + R() * .5); c++; } }
  for (let x = -200; x < 200; x += 8.5) if (Math.abs(x) > 24) { put('p', x + R(), ROADZ + 5.9, .8 + R() * .35); if (Math.abs(x) > 30) put('p', x + 4 + R(), ROADZ - 5.9, .8 + R() * .35); }
  for (const [x, z] of [[-15, 12], [-15.5, -14], [15, -15], [-14.5, 2]]) put('a', x, z, .95 + R() * .2); put('s', 15.5, 14.5, .8); put('s', -6, -16.5, .95); put('s', 9.5, -16.8, .85);
  const bark = patch(new THREE.MeshStandardMaterial({ map: TX.bark.d, normalMap: TX.bark.n, roughness: 1 }), { lo: '.2', hi: '.6' });
  const needle = patch(new THREE.MeshStandardMaterial({ map: TX.needle, alphaTest: .42, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .9 }), { lo: '.55', hi: '.95', vert: WINDV, frag: 'diffuseColor.rgb*=1.25;' });
  const leaf = bloom => patch(new THREE.MeshStandardMaterial({ map: TX.leaf, alphaTest: .45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .85 }), { lo: '.8', hi: '1.1', b: bloom, vhead: 'attribute vec4 aC; varying float vR;', vert: 'transformed*=step(aC.w,uLeaf*1.001-.001); vR=aC.w; transformed+=aC.xyz; ' + WINDV, fhead: 'varying float vR; uniform vec3 uLeafA,uLeafB; uniform float uBloom;', frag: `vec3 lc=mix(uLeafA,uLeafB,fract(vR*7.3)); ${bloom ? 'lc=mix(lc,vec3(.95,.74,.8),uBloom*step(fract(vR*13.7),.85));' : ''} diffuseColor.rgb*=lc*1.25;` });
  const depth = (tex, vh, v) => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: .45, side: THREE.DoubleSide }); if (v) { m.onBeforeCompile = s => { s.uniforms.uLeaf = U.uLeaf; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uLeaf;' + vh).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + v); }; m.customProgramCacheKey = () => 'ld'; } return m; };
  const inst = (g, m, list, dm) => { const M = new THREE.InstancedMesh(g, m, list.length); M.castShadow = M.receiveShadow = true; if (dm) M.customDepthMaterial = dm; M.frustumCulled = false; scene.add(M); return M; };
  const tr = new THREE.CylinderGeometry(.03, .2, 9, 8).translate(0, 4.5, 0), ld = depth(TX.leaf, 'attribute vec4 aC;', 'transformed*=step(aC.w,uLeaf*1.001-.001); transformed+=aC.xyz;');
  treeSets = { s: [inst(tr, bark, sets.s), inst(spruceGeo(), needle, sets.s, depth(TX.needle))] };
  const [ab, al] = leafyGeo(false, 8), [pb, pl] = leafyGeo(true, 4); treeSets.a = [inst(ab, bark, sets.a), inst(al, leaf(true), sets.a, ld)]; treeSets.p = [inst(pb, bark, sets.p), inst(pl, leaf(false), sets.p, ld)];
  W.trees.forEach(t => setTree(t));
}
function setTree(t, lean = 0, dir = 0) { _e.set(Math.cos(dir) * lean, t.ry, Math.sin(dir) * lean, 'XZY'); const s = t.up || lean ? t.s : 0.0001; _m.compose(_v.set(t.x, t.y, t.z), _q.setFromEuler(_e), _s.set(s, s, s)); for (const M of treeSets[t.k]) { M.setMatrixAt(t.i, _m); M.instanceMatrix.needsUpdate = true; } }

function makeGrass() {
  const p = [], n = [], r = rng(6); for (let i = 0; i < 9; i++) { const a = r() * 6.28, x = (r() - .5) * .32, z = (r() - .5) * .32, h = .16 + r() * .22, w = .013, l = (r() - .5) * .2, c = Math.cos(a) * w, s = Math.sin(a) * w; p.push(x - c, 0, z - s, x + c, 0, z + s, x + l, h, z + l * .7); n.push(0, 1, 0, 0, 1, 0, 0, 1, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
  const cnt = [5000, 14000, 26000][QUAL]; if (grassM) { grassM.removeFromParent(); }
  grassM = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9 }), { snow: false, vhead: 'varying float vY;', vert: 'vY=transformed.y; { vec3 ip=(instanceMatrix*vec4(0.,0.,0.,1.)).xyz; float w=(sin(uTime*2.+ip.x*.6+ip.z*.4)+sin(uTime*3.3+ip.x*1.7))*.05*uWind*vY*4.; transformed.x+=w; }', fhead: 'varying float vY; uniform vec3 uGrass,uGrass2;', frag: 'diffuseColor.rgb=mix(uGrass,uGrass2,texture2D(uN,vWP.xz*.05).r)*(.75+vY*2.6);' }), cnt);
  grassM.receiveShadow = true; grassM.frustumCulled = false; grassM.userData = { x: new Float32Array(cnt).fill(1e9), z: new Float32Array(cnt), k: 0 }; scene.add(grassM);
}
function updateGrass(px, pz, all) {
  const vis = U.uCover.value < .45; grassM.visible = vis; if (!vis) return; const u = grassM.userData, n = grassM.count, R = 24, c = all ? n : Math.min(n, 1500); let ch = false;
  for (let q = 0; q < c; q++) { const i = u.k = (u.k + 1) % n; if (Math.abs(u.x[i] - px) < R && Math.abs(u.z[i] - pz) < R) continue; ch = true; const far = u.x[i] > 1e8; let x = px + (Math.random() * 2 - 1) * R, z = pz + (Math.random() * 2 - 1) * R; if (!far) { if (Math.abs(u.x[i] - px) >= R) x = px + Math.sign(px - u.x[i]) * R * (.9 + Math.random() * .1); else z = pz + Math.sign(pz - u.z[i]) * R * (.9 + Math.random() * .1); }
    u.x[i] = x; u.z[i] = z; const bad = Math.abs(z - ROADZ) < 3.9 || inFoot(x, z, .3) || (Math.abs(x - U.uPath.value.x) < 1.2 && z > U.uPath.value.z && z < 24) || Math.hypot(x - POND.x, z - POND.z) < POND.r || fbm(x * .11, z * .11, 2) < .36, s = bad ? 0.0001 : .7 + Math.random() * .7;
    _m.compose(_v.set(x, terrainH(x, z) - .01, z), _q.setFromAxisAngle(_s.set(0, 1, 0), Math.random() * 6.28), new THREE.Vector3(s, s * (.7 + Math.random() * .6), s)); grassM.setMatrixAt(i, _m); }
  if (ch) grassM.instanceMatrix.needsUpdate = true;
}
function makePrecip() {
  const mk = (N, line) => { const p = new Float32Array(N * 3), a = new Float32Array(N * 2); for (let i = 0; i < N; i++) { if (line && i % 2) { p.set(p.subarray(i * 3 - 3, i * 3), i * 3); a[i * 2] = a[i * 2 - 2]; a[i * 2 + 1] = 1; } else { p[i * 3] = Math.random(); p[i * 3 + 1] = Math.random(); p[i * 3 + 2] = Math.random(); a[i * 2] = Math.random(); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(a, 2)); return g; };
  const mat = line => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, uWind: U.uWind, uHB: U.uHB, uHR: U.uHR, uDot: { value: TX.dot }, uC: { value: new THREE.Color() }, uPx: { value: 500 }, uCam: { value: new THREE.Vector3() } },
    vertexShader: `attribute vec2 aS; uniform float uTime,uWind,uPx; uniform vec4 uHB,uHR; uniform vec3 uCam; varying float vA; void main(){ vec3 B=vec3(${line ? '26.,16.,26.' : '34.,20.,34.'}); vec3 q=position*B; q.y-=uTime*(${line ? '15.+aS.x*4.' : '.9+aS.x*.9+uWind*.5'}); q.x+=uTime*uWind*${line ? '2.' : '(1.6+aS.x)'}+${line ? '0.' : 'sin(uTime*(.6+aS.x)+aS.x*40.)*.5'}; q.z+=${line ? '0.' : 'cos(uTime*(.5+aS.x*.7)+aS.x*70.)*.45'}; q=mod(q-uCam+B*.5,B)-B*.5+uCam; ${line ? 'q.y+=aS.y*.42; q.x-=aS.y*.05*uWind;' : ''}
     vA=1.; if(uHR.w>.5&&q.x>uHB.x-.2&&q.x<uHB.y+.2&&q.z>uHB.z-.2&&q.z<uHB.w+.2&&q.y<uHR.x+3.) vA=0.; vec4 mv=viewMatrix*vec4(q,1.); float d=-mv.z; vA*=smoothstep(.3,1.4,d)*smoothstep(18.,11.,d); gl_Position=projectionMatrix*mv; ${line ? '' : 'gl_PointSize=clamp((.022+aS.x*.032)*uPx/max(d,.1),1.5,26.);'} }`,
    fragmentShader: `uniform sampler2D uDot; uniform vec3 uC; varying float vA; void main(){ if(vA<.01) discard; gl_FragColor=vec4(uC,vA*${line ? '.32' : 'texture2D(uDot,gl_PointCoord).a*.95'});\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const n = [2200, 6000, 10000][QUAL]; if (precip) { precip.removeFromParent(); rain.removeFromParent(); }
  precip = new THREE.Points(mk(n), mat(false)); rain = new THREE.LineSegments(mk(n, true), mat(true)); for (const m of [precip, rain]) { m.frustumCulled = false; m.renderOrder = 5; m.userData.n = n; scene.add(m); }
  if (!smoke) { // zarralar: qor changi, tutun
    const N = 400, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); g.setAttribute('aP', new THREE.BufferAttribute(new Float32Array(N * 3), 3)); // size, alpha, dark
    smoke = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uDot: { value: TX.dot }, uC: precip.material.uniforms.uC, uPx: precip.material.uniforms.uPx }, vertexShader: 'attribute vec3 aP; varying vec2 vA; uniform float uPx; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vA=aP.yz; gl_Position=projectionMatrix*mv; gl_PointSize=aP.x*uPx/max(-mv.z,.2); }', fragmentShader: 'uniform sampler2D uDot; uniform vec3 uC; varying vec2 vA; void main(){ gl_FragColor=vec4(uC*vA.y,texture2D(uDot,gl_PointCoord).a*vA.x);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' })); smoke.frustumCulled = false; smoke.renderOrder = 6; scene.add(smoke);
  } else { smoke.material.uniforms.uC = precip.material.uniforms.uC; smoke.material.uniforms.uPx = precip.material.uniforms.uPx; }
}
function puff(x, y, z, vx, vy, vz, size, life, a = .8, shade = 1, grav = 0, grow = 0) { if (puffs.length > 380) puffs.shift(); puffs.push({ x, y, z, vx, vy, vz, size, life, t: 0, a, shade, grav, grow }); }
function updatePuffs(dt) { const P = smoke.geometry.attributes.position.array, A = smoke.geometry.attributes.aP.array; puffs = puffs.filter(p => (p.t += dt) < p.life); puffs.forEach((p, i) => { p.vy -= p.grav * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; const k = p.t / p.life; P[i * 3] = p.x; P[i * 3 + 1] = p.y; P[i * 3 + 2] = p.z; A[i * 3] = p.size + p.grow * p.t; A[i * 3 + 1] = p.a * (1 - k) * Math.min(1, k * 8); A[i * 3 + 2] = p.shade; }); smoke.geometry.setDrawRange(0, puffs.length); smoke.geometry.attributes.position.needsUpdate = smoke.geometry.attributes.aP.needsUpdate = true; }

// Yerga to'kilgan barglar
function makeLeaves() { const N = 900, r = rng(77), g = new THREE.PlaneGeometry(.11, .15).rotateX(-1.35); leavesM = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9 }), { snow: false }), N); const c = ['#b5651d', '#d08a1e', '#a23c17', '#8a5a22', '#c9a227']; for (let i = 0; i < N; i++) { let x, z; do { x = (r() - .5) * 34; z = (r() - .5) * 34; } while (inFoot(x, z, .6)); groundLeaves.push({ x, z, ry: r() * 6.28, on: false }); leavesM.setColorAt(i, _c.set(c[i % 5])); } leavesM.receiveShadow = true; leavesM.frustumCulled = false; scene.add(leavesM); drawLeaves(); }
function drawLeaves() { let n = 0; groundLeaves.forEach((l, i) => { const on = l.on && !inFoot(l.x, l.z, .2); if (on) n++; _m.compose(_v.set(l.x, terrainH(l.x, l.z) + .02, l.z), _q.setFromAxisAngle(_s.set(0, 1, 0), l.ry), new THREE.Vector3().setScalar(on ? 1 : 0)); leavesM.setMatrixAt(i, _m); }); leavesM.instanceMatrix.needsUpdate = true; leavesM.visible = n > 0; W.leavesOn = n; }

// Mahalla: qo'shni uylar, simyog'ochlar, eski panjara
const NEIGH = [[-32, 44, 1], [0, 45, 1], [31, 44, 1], [66, 45, 1], [-68, 45, 1], [-50, 8, 0], [52, 8, 0], [-86, 6, 0], [90, 6, 0]], chimneys = [];
function makeVillage() {
  const b = new Builder(), sl = new Builder(), R = rng(15), wc = ['#f1e9db', '#e8d6b8', '#ffffff', '#dfe6ea', '#f0dcc8'], rc = ['#7d2b22', '#3f4a52', '#2f5a44', '#6b3a24', '#27405e'];
  NEIGH.forEach(([x, z, f], i) => {
    const y = Math.min(terrainH(x - 5, z), terrainH(x + 5, z), terrainH(x, z - 4), terrainH(x, z + 4)) - .1, w = 9 + R() * 3, d = 7.4, h = 3, t = .62, at = () => b.at(x, y, z, f ? Math.PI : 0), m = i % 3 === 1 ? 'brick' : 'plaster', col = m === 'brick' ? '#fff' : wc[i % 5];
    at(); b.box('conc', '#aaa', w + .3, 1.2, d + .3, 0, 0, 0); b.box(m, col, w, h, d, 0, .6 + h / 2, 0); const top = .6 + h, ov = .6, half = d / 2 + ov, L = half / Math.cos(Math.atan(t));
    for (const s of [1, -1]) { b.box('roof', rc[i % 5], w + 1.1, .1, L, 0, top + (half * t) / 2 - ov * t, s * half / 2, 0, s * Math.atan(t)); sl.at(x, y, z, f ? Math.PI : 0); sl.box('snow', '#fff', w + 1.05, .3, L - .1, 0, top + (half * t) / 2 - ov * t + .2, s * half / 2, 0, s * Math.atan(t)); }
    const sh = new THREE.Shape(); sh.moveTo(-d / 2, 0); sh.lineTo(d / 2, 0); sh.lineTo(0, d / 2 * t); const eg = new THREE.ExtrudeGeometry(sh, { depth: .2, bevelEnabled: false }); for (const s of [-1, 1]) b.add(eg, m, col, s * (w / 2 - .1) - .1, top, 0, 0, Math.PI / 2, 0);
    for (const k of [-1, 0, 1]) { if (k) { b.box('nwin', '#fff', 1.3, 1.3, .06, k * w * .3, 2.15, d / 2 + .01); b.box('plain', '#fff', 1.5, .1, .16, k * w * .3, 2.85, d / 2); b.box('plain', '#fff', 1.6, .1, .24, k * w * .3, 1.45, d / 2 + .03); b.box('plain', '#fff', .07, 1.3, .1, k * w * .3, 2.15, d / 2 + .02); for (const e of [-.7, .7]) b.box('plain', '#fff', .1, 1.4, .14, k * w * .3 + e, 2.15, d / 2); } else { b.box('wood', '#5b3a22', 1, 2.1, .1, 0, 1.65, d / 2 + .02); b.box('conc', '#999', 1.8, .6, 1.2, 0, .3, d / 2 + .6); } }
    b.box('brick', '#fff', .55, 1.9, .55, w * .28, top + 1.6, -d * .15); const q = new THREE.Vector3(w * .28, top + 2.6, -d * .15).applyMatrix4(b.base); chimneys.push(q);
    for (let k = -4; k <= 4; k++) { if (Math.abs(k) < 1) continue; const zz = d / 2 + 5.2; b.box('wood', '#8b7a63', 1.9, 1.1, .05, k * 2, 1.1, zz); b.box('wood', '#6d5c47', .1, 1.5, .1, k * 2 - 1, 1.1, zz); }
  });
  b.at(); for (let x = -180; x <= 180; x += 30) { const y = terrainH(x, ROADZ + 4.4); b.cyl('bark', '#cbb79c', .09, .13, 8, x, y + 4, ROADZ + 4.4, 8); b.box('wood', '#8b7a63', .1, .1, 1.6, x, y + 7.4, ROADZ + 4.4); if (x < 180) { const y2 = terrainH(x + 30, ROADZ + 4.4); for (const s of [-.7, .7]) b.tube('metal', '#222', [[x, y + 7.45, ROADZ + 4.4 + s], [x + 15, (y + y2) / 2 + 6.7, ROADZ + 4.4 + s], [x + 30, y2 + 7.45, ROADZ + 4.4 + s]], .012, 10); } }
  const F = PLOT + .6, seg = (x, z, ry) => { b.at(x, 0, z, ry); b.box('wood', '#7a6147', .11, 1.35, .11, -1.2, .6, 0); for (const y of [.35, .95]) b.box('wood', '#8f7759', 2.4, .08, .04, 0, y, .05); for (let k = 0; k < 9; k++) b.box('wood', k % 3 ? '#9a8263' : '#8a7152', .15, 1.05 + hash2(k, x | 0) * .12, .025, -1.06 + k * .265, .66, .085); };
  for (let i = 0; i < 16; i++) { const p = -F + 1.2 + i * 2.4; if (p > F) break; seg(p, -F, Math.PI); seg(-F, p, -Math.PI / 2); seg(F, p, Math.PI / 2); if (Math.abs(p) > 3.1) seg(p, F, 0); }
  const G = b.build(); scene.add(G); const s = sl.build(); s.children.forEach(m => m.castShadow = false); scene.add(s); snowSlabs.push(s);
}

function makeLights() {
  sun = new THREE.DirectionalLight(0xffffff, 3); sun.castShadow = true; const c = sun.shadow.camera; c.left = c.bottom = -30; c.right = c.top = 30; c.near = 1; c.far = 160; sun.shadow.bias = -.0004; sun.shadow.normalBias = .035; scene.add(sun, sun.target); hemi = new THREE.HemisphereLight(0xd2ecf5, 0xb9b3a4, .25); scene.add(hemi);
  for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xffb066, 0, 9, 1.8); lampPool.push(l); scene.add(l); }
}
const col = (a, b, t, o) => o.set(a).lerp(_c.set(b), t);
function updateSky(dt, cam) {
  const day = W.month * 30.42, dec = -.4091 * Math.cos(6.2832 * (day + 10) / 365), H = (W.tod - 12.4) * .2618, la = .72, sd = Math.sin(dec), cd = Math.cos(dec), sy = Math.sin(la) * sd + Math.cos(la) * cd * Math.cos(H);
  W.sunDir.set(-cd * Math.sin(H), sy, Math.sin(la) * cd * Math.cos(H) - Math.cos(la) * sd).normalize();
  const el = W.sunDir.y, d = sstep(-.12, .22, el), gold = sstep(-.12, .03, el) * (1 - sstep(.08, .38, el)), cl = W.cloud, nt = W.night = 1 - sstep(-.14, .06, el);
  const Z = SKYU.uZ.value, Ho = SKYU.uH.value; col('#04070f', '#2b74b8', d, Z); Z.lerp(_c.set('#5b6b9a'), gold * .4); col('#0d1524', '#bcdcea', d, Ho); Ho.lerp(_c.set('#ffb27a'), gold * .6 * (1 - cl * .8));
  const gy = new THREE.Color().set('#0b0f16').lerp(_c.set('#a9b3bd'), d); Z.lerp(gy, cl * .82); Ho.lerp(gy.clone().multiplyScalar(1.12), cl * .8); SKYU.uSun.value.copy(W.sunDir); col('#ff7a3a', '#fff2dc', sstep(0, .35, el), SKYU.uSunC.value).multiplyScalar(sstep(-.1, .05, el)); SKYU.uCl.value = cl; SKYU.uNight.value = nt;
  col('#4f4a34', '#d9e2ec', U.uCover.value, SKYU.uG.value).multiplyScalar(lerp(.02, .42, d)); const fogD = lerp(.00055, .0035, cl * .5) + W.prec * (W.temp < 1.2 ? .007 : .004); SKYU.uFogA.value = clamp(fogD * 55);
  FOGC.copy(Ho); scene.fog.color.copy(Ho); scene.fog.density = fogD;
  const moon = el < -.03; sun.color.copy(moon ? _c.set('#9db8e8') : SKYU.uSunC.value); sun.intensity = moon ? .32 * nt * (1 - cl * .7) : 3.6 * sstep(-.03, .16, el) * (1 - cl * .88); const D = moon ? _v.set(-.35, .55, .6).normalize() : _v.copy(W.sunDir); if (D.y < .06) D.y = .06; const tx = Math.round(cam.x * 2) / 2, tz = Math.round(cam.z * 2) / 2; sun.target.position.set(tx, 0, tz); sun.position.set(tx, 0, tz).addScaledVector(D, 80);
  hemi.intensity = .1 + 1.05 * d; renderer.toneMappingExposure = lerp(1.3, .86, d); U.uGlow.value = sstep(.12, -.04, el) * .999 + cl * .25 * d * (1 - sstep(.12, -.04, el));
  precip.material.uniforms.uC.value.copy(Ho).lerp(_c.set('#ffffff'), .55 * d + .1); rain.material.uniforms.uC.value.copy(precip.material.uniforms.uC.value);
  envT -= dt; if (Math.abs(W.tod - (W._pt || 0)) > .3) envT = 0; W._pt = W.tod; const key = [W.tod * 4 | 0, cl * 8 | 0, U.uCover.value * 4 | 0].join(); if (envT < 0 && key !== envKey) { envKey = key; envT = 2.5; SKYU.uDisc.value = 0; const old = scene.environment, tm = renderer.toneMapping; const rt = pmrem.fromScene(skyScene, 0, .1, 10); scene.environment = rt.texture; if (old && old.userData.rt) old.userData.rt.dispose(); rt.texture.userData = { rt }; renderer.toneMapping = tm; SKYU.uDisc.value = 1; }
}
function applySeason() {
  const m = W.month; mcol(GRASS, m, U.uGrass.value); U.uGrass2.value.copy(U.uGrass.value).multiplyScalar(.62); mcol(LEAFA, m, U.uLeafA.value); mcol(LEAFB, m, U.uLeafB.value); U.uLeaf.value = mlerp(LEAF, m); U.uBloom.value = mlerp(BLOOM, m); U.uSnowline.value = mlerp([-60, -60, 90, 200, 290, 370, 440, 460, 380, 260, 120, -40], m);
}
function setDepth(v) { W.depth = v; field.fill(v); if (typeof house !== 'undefined' && house && house.roofField) house.roofField.fill(v); coverNow(); }
function coverNow() { U.uCover.value = clamp(W.depth / .07); U.uSnowH.value = W.depth; for (const s of snowSlabs) { s.visible = W.depth > .04; s.position.y = Math.min(0, (W.depth - .3)) * .55; } }
let wt = 0;
function updateWeather(dt) {
  if (W.mode === 'real') { const n = new Date(); W.month = n.getMonth() + (n.getDate() - .5) / 31; } else if (W.mode === 'fast' && !net.guest) W.month = (W.month + dt / 180) % 12;
  if (W.clock) { const n = new Date(); W.tod = n.getHours() + n.getMinutes() / 60; } else W.tod = (W.tod + dt / 45) % 24; // o'yin kuni = 18 daqiqa
  if (!net.guest) { W.nextW -= dt; if (W.nextW < 0) { W.nextW = 60 + Math.random() * 120; const r = Math.random(), wet = [.55, .5, .45, .4, .3, .12, .05, .05, .12, .3, .45, .6][W.month | 0]; W.want = r < wet ? (Math.random() < .25 ? 3 : 2) : r < wet + .25 ? 1 : 0; } if (W.force >= 0) W.want = W.force; }
  const k = clamp(dt * .12); W.cloud = lerp(W.cloud, [.08, .6, .88, 1][W.want], k); const pw = [0, 0, .5, 1][W.want]; W.prec = lerp(W.prec, W.cloud > .5 ? pw : 0, k); if (W.prec < .01) W.prec = 0;
  W.temp = mlerp(TEMPS, W.month) + Math.cos((W.tod - 15) * .2618) * (5 - W.cloud * 3.4) - W.cloud * 1.2 - W.want * .3; U.uWind.value = .3 + W.prec * .9;
  const cold = W.temp < 1.2; precip.visible = cold && W.prec > .02; rain.visible = !cold && W.prec > .02; precip.geometry.setDrawRange(0, precip.userData.n * W.prec | 0); rain.geometry.setDrawRange(0, (rain.userData.n * W.prec >> 1) * 2); U.uWet.value = lerp(U.uWet.value, !cold && W.prec > .1 ? 1 : 0, k * .5);
  wt += dt; if (wt > 1) { let g = 0; if (cold && W.prec > .05) g = W.prec * .00065 * wt; else if (W.temp > 2) g = -Math.min(.012, W.temp * .00025) * wt; if (g && (g > 0 ? W.depth < .75 : W.depth > 0 || field.mesh.visible)) { W.depth = Math.max(0, W.depth + g * clamp(1.3 - W.depth)); field.grow(g); if (house && house.roofField) house.roofField.grow(g); coverNow(); } wt = 0; }
  applySeason();
}
function updateLamps(p) { const L = lamps.map(l => [l, (l.x - p.x) ** 2 + (l.z - p.z) ** 2]).sort((a, b) => a[1] - b[1]); lampPool.forEach((q, i) => { const e = L[i] && L[i][0]; if (!e || L[i][1] > 1600) { q.intensity = 0; return; } q.position.set(e.x, e.y, e.z); q.color.set(e.c || '#ffb469'); q.distance = e.r || 9; q.intensity = e.i * (e.always ? 1 : e.in ? Math.max(.6, U.uGlow.value) : U.uGlow.value) * (e.fl ? .8 + Math.sin(U.uTime.value * 11) * .1 + Math.sin(U.uTime.value * 17.3) * .1 : 1); }); }
