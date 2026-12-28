import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CORE, CREVASSE, GATES, LAB, PYLONS, RELAY, ROCKS, SOLIDS, SPAWN, TRACES, TREES, clamp, height, rng, smooth } from '../shared/world.js';
import { silhouette } from './character.js';
import { branchTexture, footTexture, glowTexture, makeTextures } from './textures.js';

export const SUN = new THREE.Vector3(-0.72, 0.3, 0.5).normalize();
const FOG = 0x8a94aa;

// ECHO to'lqini: barcha materiallar ustidan o'tadigan yorug' halqa
export const wave = { uWave: { value: new THREE.Vector4(0, 0, 0, -1) }, uTime: { value: 0 } };
function echoed(mat, glint, near) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, wave);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vN;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vec4 wp=vec4(transformed,1.);
        #ifdef USE_INSTANCING
          wp=instanceMatrix*wp;
        #endif
        vW=(modelMatrix*wp).xyz;vN=normal;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vW,vN;uniform vec4 uWave;')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        if(uWave.w>0.){float d=distance(vW,uWave.xyz),b=uWave.w-d,f=1.-smoothstep(10.,46.,d);
          float ring=smoothstep(-.25,0.,b)*exp(-max(b,0.)*.9);
          float grid=step(.93,fract(d*1.4))*smoothstep(0.,.1,b)*exp(-max(b,0.)*.22)*.35;
          totalEmissiveRadiance+=vec3(.55,1.,.86)*(ring*1.3+grid)*f;}` + (glint ? `
          {vec2 q=floor(vW.xz*70.);float h=fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5);vec3 vd=normalize(cameraPosition-vW);float tw=fract(h*97.+dot(vd,vec3(9.,5.,11.)));totalEmissiveRadiance+=vec3(1.,.93,.86)*step(.988,h)*smoothstep(.93,1.,tw)*(1.-smoothstep(5.,16.,distance(cameraPosition,vW)))*1.4;}` : ''));
    // Kameraga tegib turgan shoxlar ko'rinishni to'smasin
    if (near) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>
      if(distance(vW,cameraPosition)<1.2+2.2*fract(52.9829*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584)))))discard;`);
    // Yer: yaqinda mayda qor donalari, uzoqda piksel aniqligidagi qoya va qor chegarasi
    if (glint) s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      float far=smoothstep(66.,78.,length(vW.xz)),rockK=0.;
      if(far>0.){float a=texture2D(normalMap,vec2(vW.x+vW.z,vW.y)*.03).r,b=texture2D(normalMap,vec2(vW.x-vW.z,vW.y*1.6)*.11).g,e=texture2D(normalMap,vec2(vW.x+vW.z,vW.y*2.)*.37).r;
        float n=(a-.5)*.5+(b-.5)*.45+(e-.5)*.3;rockK=far*smoothstep(.80,.70,normalize(vN).y+n);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.085,.09,.12)*(1.+n*2.6),rockK);}`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', `vec2 fineN=texture2D(normalMap,vNormalMapUv*6.7).xy*2.-1.,grainN=texture2D(normalMap,vNormalMapUv*23.).xy*2.-1.;float dn=distance(vW,cameraPosition);
        mapN.xy+=fineN*.55*(1.-smoothstep(14.,40.,dn))+grainN*.5*(1.-smoothstep(3.,14.,dn))+fineN*rockK*1.2;mapN.xy*=normalScale;`));
  };
  mat.customProgramCacheKey = () => glint ? 'glint' : near ? 'near' : 'echo';
  return mat;
}

const NOISE = `float h2(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}`;

function makeSky() {
  return new THREE.Mesh(new THREE.SphereGeometry(400, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { ...wave, uSun: { value: SUN }, uAurora: { value: 0.55 } },
    vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 d;uniform float uTime,uAurora;uniform vec3 uSun;${NOISE}
    void main(){vec3 n=normalize(d);float y=max(n.y,0.),s=max(dot(n,normalize(vec3(uSun.x,.06,uSun.z))),0.);
      vec3 c=mix(vec3(.25,.29,.39),vec3(.06,.1,.2),smoothstep(0.,.45,y));c=mix(c,vec3(.012,.02,.065),smoothstep(.35,1.,y));
      c+=vec3(1.,.42,.2)*pow(s,5.)*.55*exp(-y*4.5)+vec3(1.,.62,.35)*pow(s,40.)*.6*exp(-y*6.);
      vec2 cl=n.xz/(n.y+.18)*1.6;float cloud=smoothstep(.5,.85,vn(cl+uTime*.006)*.6+vn(cl*2.3)*.4)*smoothstep(.02,.2,n.y)*(1.-smoothstep(.3,.7,n.y));
      c=mix(c,vec3(.5,.3,.34)*(.45+s),cloud*.4);
      vec2 g=n.xz/(n.y+.35)*70.;vec2 id=floor(g);float st=step(.985,h2(id))*smoothstep(.42,.0,length(fract(g)-.5));
      c+=st*smoothstep(.12,.5,y)*(.5+.5*sin(uTime*2.+h2(id+3.)*60.))*.8;
      if(n.y>.04){vec2 a=n.xz/(n.y+.25);float w=a.y+.45*sin(a.x*1.3+uTime*.05)+.25*vn(a*2.+uTime*.04)+1.15;
        float band=exp(-abs(w)*(w>0.?9.:2.6)),ray=.55+.45*vn(vec2(a.x*13.+uTime*.12,uTime*.1));
        c+=(vec3(.1,.85,.5)*band+vec3(.45,.15,.6)*band*band*.35)*ray*uAurora*smoothstep(.04,.3,n.y);}
      gl_FragColor=vec4(c,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  }));
}

function terrain(tex) {
  const ax = []; for (let v = -210; v < -72; v += 3) ax.push(v); for (let v = -72; v <= 72; v++) ax.push(v); for (let v = 75; v <= 212; v += 3) ax.push(v);
  const n = ax.length, pos = new Float32Array(n * n * 3), uv = new Float32Array(n * n * 2), col = new Float32Array(n * n * 3), idx = [];
  const snow = new THREE.Color(0xe9f0fa), ice = new THREE.Color(0x4f9fc4), trod = new THREE.Color(0xb9c4d6), c = new THREE.Color();
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = ax[i], z = ax[j], k = j * n + i, h = height(x, z);
    pos.set([x, h, z], k * 3); uv.set([x / 7, z / 7], k * 2);
    c.copy(snow);
    c.lerp(ice, smooth(-0.3, -3, h));
    // Bosib o'tilgan yo'llar
    const path = Math.min(Math.abs(x + Math.sin(z * .2) * 1.2) + (z < -26 || z > 46 ? 9 : 0), Math.abs(z - 6 + Math.sin(x * .2)) + (Math.abs(x) > 26 ? 9 : 0));
    c.lerp(trod, (1 - smooth(0.6, 2.6, path)) * 0.75);
    col.set([c.r, c.g, c.b], k * 3);
    if (i < n - 1 && j < n - 1) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
  }
  tex.snow.repeat.set(5, 5);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, echoed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, map: tex.snow, normalMap: tex.snowN, normalScale: new THREE.Vector2(.55, .55) }), true));
  m.receiveShadow = true; return m;
}

// Bir xil materialdagi shakllarni bitta chizishga birlashtiradi (telefon uchun muhim)
class Batch {
  constructor() { this.map = new Map(); }
  add(mat, geo, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, color) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), new THREE.Vector3(1, 1, 1)));
    const c = new THREE.Color(color ?? 0xffffff), n = g.attributes.position.count, a = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g);
  }
  build(parent) { for (const [mat, list] of this.map) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = !mat.userData.flat; m.receiveShadow = !mat.userData.flat; parent.add(m); } }
}

const rbox = (w, h, d, r = 0.08) => { const g = new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1)); return g; };
// Panel teksturasi hamma devorda bir xil o'lchamda ko'rinsin
function boxUV(g, k = 0.4) {
  const p = g.attributes.position, n = g.attributes.normal, u = g.attributes.uv;
  for (let i = 0; i < p.count; i++) { const x = Math.abs(n.getX(i)), y = Math.abs(n.getY(i)), z = Math.abs(n.getZ(i)); if (y > x && y > z) u.setXY(i, p.getX(i) * k, p.getZ(i) * k); else if (x > z) u.setXY(i, p.getZ(i) * k, p.getY(i) * k); else u.setXY(i, p.getX(i) * k, p.getY(i) * k); }
  return g;
}

export function shapeGeometry(kind, s = 0.34) {
  const sh = new THREE.Shape(), pts = { triangle: [[0, 1], [.95, -.7], [-.95, -.7]], square: [[-.78, .78], [.78, .78], [.78, -.78], [-.78, -.78]], diamond: [[0, 1.1], [.72, 0], [0, -1.1], [-.72, 0]] }[kind];
  if (pts) pts.forEach(([x, y], i) => sh[i ? 'lineTo' : 'moveTo'](x * s, y * s)); else sh.absarc(0, 0, .88 * s, 0, 6.283);
  return new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: false, curveSegments: 20 });
}

export function buildWorld(scene, renderer) {
  const tex = makeTextures(), glow = glowTexture(), W = { mixers: [] };
  scene.fog = new THREE.Fog(FOG, 70, 300);
  const sky = makeSky(); scene.add(sky); W.sky = sky;
  const envScene = new THREE.Scene(); envScene.add(sky.clone());
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(envScene, 0.03, 1, 1000).texture; scene.environmentIntensity = 0.9; pm.dispose();

  const sun = new THREE.DirectionalLight(0xffc79e, 2.7); sun.castShadow = true;
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 1, far: 130 }); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05;
  scene.add(sun, sun.target); W.sun = sun;
  scene.add(new THREE.HemisphereLight(0x9db4d8, 0x6b7488, 1.05));
  scene.add(terrain(tex));

  const std = o => echoed(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }));
  const M = {
    panel: std({ map: tex.panel, normalMap: tex.panelN, roughness: .5, metalness: .25 }),
    metal: std({ roughness: .38, metalness: .8 }), dark: std({ roughness: .75, metalness: .2 }),
    snow: std({ roughness: .85, normalMap: tex.snowN }),
    ice: std({ roughness: .12, metalness: .05, normalMap: tex.rockN, normalScale: new THREE.Vector2(.5, .5), transparent: false }),
    glass: std({ roughness: .05, metalness: .3, transparent: true, opacity: .35 }),
    lit: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  };
  M.lit.userData.flat = M.glass.userData.flat = true;
  const B = new Batch(), WARM = 0xffc27a, TAU = Math.PI * 2;
  const cyl = (r, h, r2 = r, s = 14) => new THREE.CylinderGeometry(r, r2, h, s);
  const glows = [];
  const lamp = (x, y, z, color = 0xffb066, size = 2.4) => glows.push([x, y, z, color, size]);
  const window3 = (x, y, z, w, h, ry) => {
    B.add(M.metal, rbox(w + .22, h + .22, .12, .05), x, y, z, ry, 0, 0, 0x3a404c);
    B.add(M.lit, rbox(w, h, .16, .05), x, y, z, ry, 0, 0, WARM);
    B.add(M.metal, rbox(.05, h, .19, .01), x, y, z, ry, 0, 0, 0x2b3039);
  };

  const jr = rng(77);
  // Shamol uyib ketgan qor va muz sumalaklari
  const drift = (x, z, w, d) => { for (const [ax, az, len, ry] of [[x - w / 2, z, d, 0], [x + w / 2, z, d, 0], [x, z - d / 2, w, 1]]) for (let i = 0; i < len / 1.6; i++) { const t = (i + jr()) * 1.6 - len / 2, g = new THREE.SphereGeometry(1, 14, 8); g.scale(ry ? 1.7 + jr() : .8 + jr() * .5, .3 + jr() * .4, ry ? .8 + jr() * .5 : 1.7 + jr()); B.add(M.snow, g, ax + (ry ? t : 0), -.08, az + (ry ? 0 : t)); } };
  const icicles = (x, z, w, d, y) => { for (const q of [-1, 1]) for (let i = 0; i < w * 2.2; i++) { const l = .08 + jr() ** 3 * .6; B.add(M.ice, new THREE.ConeGeometry(.018 + l * .05, l, 5), x + (jr() - .5) * w * .97, y - l / 2, z + q * (d / 2 + .06), 0, Math.PI, 0, 0xcfe6f2); } };
  for (const s of SOLIDS) {
    const { x, z, w, d, y0, y1, kind } = s, h = y1 - y0, y = (y0 + y1) / 2;
    if (kind === 'labwall') B.add(M.panel, boxUV(new THREE.BoxGeometry(w, h, d)), x, y, z, 0, 0, 0, 0xd9dde4);
    else if (kind === 'labroof') { B.add(M.panel, boxUV(rbox(w, h, d, .12)), x, y, z, 0, 0, 0, 0x8d4630); B.add(M.snow, rbox(w - .1, .42, d - .1, .18), x, y1 + .08, z); drift(0, z, 16.4, 14); icicles(x, z, w, d, y0 + .02); }
    else if (kind === 'crate' || kind === 'hurdle') {
      const nx = Math.max(1, Math.round(w / 2.2)), nz = Math.max(1, Math.round(d / 2.2)), long = kind === 'hurdle';
      for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
        const cw = w / nx, cd = d / nz, cx = x - w / 2 + cw * (i + .5), cz = z - d / 2 + cd * (j + .5);
        B.add(M.panel, boxUV(rbox(cw - .06, h, cd - .06, .07), .55), cx, y, cz, 0, 0, 0, long ? (i + j) % 2 ? 0xa9a59b : 0x9a4a30 : [0x4c5a62, 0x7c5636, 0x565d48][Math.abs(Math.round(x * 3)) % 3]);
        B.add(M.snow, rbox(cw - .2, .12, cd - .2, .06), cx, y1 - .01, cz);
      }
    } else if (kind === 'hab') {
      B.add(M.panel, boxUV(rbox(w, 2.9, d, .16)), x, 2.15, z, 0, 0, 0, s.color);
      B.add(M.metal, rbox(w + .05, .28, d + .05, .12), x, 1.15, z, 0, 0, 0, 0x8f918f);
      B.add(M.snow, rbox(w + .15, .34, d + .15, .16), x, 3.68, z); drift(x, z, w, d); icicles(x, z, w, d, 3.55);
      for (let k = -4; k <= 4; k++) for (const q of [-1, 1]) B.add(M.metal, rbox(.07, 2.8, .07, .02), x + k * 1.2 + .35, 2.15, z + q * (d / 2 + .02), 0, 0, 0, 0x4d4038);
      { const q = z > 9 ? -1 : 1, dz = z + q * d / 2; B.add(M.metal, rbox(1.15, 2.2, .12, .05), x + 3.9, 2.2, dz + q * .05, 0, 0, 0, 0x5c6470); B.add(M.metal, rbox(.3, .3, .06, .03), x + 3.9, 2.7, dz + q * .12, 0, 0, 0, 0x20262e); for (let i = 0; i < 4; i++) B.add(M.metal, rbox(1.3, .06, .32, .01), x + 3.9, 1.05 - i * .27, dz + q * (.35 + i * .3), 0, 0, 0, 0x6a707a); for (const h of [-1, 1]) B.add(M.metal, cyl(.022, 1.7), x + 3.9 + h * .65, 1.25, dz + q * .8, 0, 0, 0, 0xa06a2c); }
      B.add(M.dark, new THREE.BoxGeometry(w - 1.4, .9, d - 1.2), x, .4, z, 0, 0, 0, 0x20242c);
      for (const lx of [-4.5, -1.5, 1.5, 4.5]) for (const q of [-1, 1]) B.add(M.metal, cyl(.13, 1.1), x + lx, .45, z + q * 2.3, 0, 0, 0, 0x59606d);
      for (const lx of [-3.6, -1.2, 1.2]) for (const q of [-1, 1]) window3(x + lx, 2.45, z + q * d / 2, 1.3, .85, 0);
      window3(x + w / 2, 2.4, z, 1.6, 1, Math.PI / 2);
      for (const q of [-1, 1]) lamp(x + 4.2, 2.9, z + q * (d / 2 + .2));
      B.add(M.metal, cyl(.04, 2.6), x - 4, 4.6, z, 0, 0, 0, 0x99a0ab);
      B.add(M.metal, cyl(.45, .5), x + 3, 3.9, z + 1, 0, 0, 0, 0x99a0ab);
    } else if (kind === 'hut') {
      B.add(M.panel, boxUV(rbox(w, h, d, .15)), x, y, z, 0, 0, 0, s.color); B.add(M.snow, rbox(w + .2, .35, d + .2, .16), x, y1, z); drift(x, z, w, d); icicles(x, z, w, d, y1 - .12);
      B.add(M.metal, rbox(1.5, 2.3, .12), x - 1.4, 1.15, z + d / 2, 0, 0, 0, 0x8d4630); window3(x + 1.4, 1.9, z + d / 2, 1.2, .7, 0); lamp(x - 1.4, 2.8, z + d / 2 + .2);
      for (let i = 0; i < 6; i++) B.add(M.metal, rbox(.1, .12, 2.6), x - w / 2 - .02, .9 + i * .25, z, 0, 0, 0, 0x272b33);
      for (const q of [-1, 1]) { B.add(M.metal, cyl(.16, 2), x + 1.8, 4.2, z + q * .8, 0, 0, 0, 0x4a4038); }
    } else if (kind === 'tank') {
      B.add(M.metal, new THREE.CapsuleGeometry(.95, w - 2, 6, 18), x, 1.3, z, 0, 0, Math.PI / 2, 0xc9ccd2);
      for (const q of [-1.4, 1.4]) { B.add(M.dark, new THREE.BoxGeometry(.3, .8, 1.7), x + q, .3, z, 0, 0, 0, 0x3a3f4a); B.add(M.metal, cyl(.97, .16, .97, 22), x + q, 1.3, z, 0, 0, Math.PI / 2, 0x8d4630); }
    } else if (kind === 'radar') {
      B.add(M.panel, boxUV(rbox(w, 1.6, d, .1)), x, .5, z, 0, 0, 0, 0x6d7684);
      for (const a of [-1, 1]) for (const b of [-1, 1]) B.add(M.metal, cyl(.09, 5.2), x + a * 1.2, 3.6, z + b * 1.2, 0, 0, 0, 0xb9bec8);
      for (let i = 0; i < 4; i++) for (const q of [-1, 1]) { B.add(M.metal, cyl(.045, 2.75), x, 2 + i * 1.15, z + q * 1.2, 0, 0, (i % 2 ? 1 : -1) * 1.1, 0x9299a5); B.add(M.metal, cyl(.045, 2.75), x + q * 1.2, 2 + i * 1.15, z, 0, (i % 2 ? 1 : -1) * 1.1, 0, 0x9299a5); }
      B.add(M.panel, rbox(3, .3, 3, .05), x, 6.2, z, 0, 0, 0, 0x6d7684);
      const dish = new THREE.Group();
      const prof = []; for (let i = 0; i <= 10; i++) prof.push(new THREE.Vector2(i * .3, (i * .3) ** 2 * .13));
      const dm = new THREE.Mesh(new THREE.LatheGeometry(prof, 36), new THREE.MeshStandardMaterial({ color: 0xe5e7ea, roughness: .4, metalness: .3, side: THREE.DoubleSide })); dm.rotation.x = -1.05; dm.castShadow = true;
      const horn = new THREE.Mesh(cyl(.05, 1.8), new THREE.MeshStandardMaterial({ color: 0x8d4630 })); horn.position.y = .9; dm.add(horn);
      dish.position.set(x, 7.3, z); dish.add(dm); scene.add(dish); W.dish = dish; lamp(x, 6.7, z + 1.6, 0xff3b30, 3);
    } else if (kind === 'snowcat') {
      B.add(M.panel, boxUV(rbox(2.3, 1.1, 5, .25)), x, 1.25, z, 0, 0, 0, 0x8d4630); B.add(M.panel, boxUV(rbox(2.2, 1.2, 2.4, .3)), x, 2.1, z + .8, 0, 0, 0, 0x8d4630);
      B.add(M.dark, rbox(2.26, .65, 1.9, .1), x, 2.25, z + .85, 0, 0, 0, 0x10141c); B.add(M.snow, rbox(2.1, .25, 2.2, .1), x, 2.72, z + .8);
      for (const q of [-1, 1]) { B.add(M.dark, rbox(.6, .95, 5.6, .42), x + q * 1.15, .5, z, 0, 0, 0, 0x191c22); for (let i = 0; i < 5; i++) B.add(M.metal, cyl(.33, .08), x + q * 1.47, .5, z - 2 + i, 0, 0, Math.PI / 2, 0x777e89); }
      B.add(M.snow, new THREE.SphereGeometry(1.6, 16, 10).scale(1.3, .5, 1), x, .1, z - 3);
    } else if (kind === 'pillar') B.add(M.ice, iceBlock(w, h, d), x, y, z, 0, 0, 0, 0x9fd6ee);
    else if (kind === 'desk') {
      B.add(M.panel, boxUV(rbox(w, .9, d, .05)), x, .45, z, 0, 0, 0, 0x59616e); B.add(M.metal, rbox(w + .1, .08, d + .1, .03), x, .95, z, 0, 0, 0, 0xb8bdc6);
      const face = x < 0 ? 1 : -1;
      for (let i = 0; i < d - 1; i += 1.4) { B.add(M.dark, rbox(.12, .75, 1.1, .04), x - face * .3, 1.5, z - d / 2 + 1 + i, 0, 0, 0, 0x14171d); B.add(M.lit, new THREE.BoxGeometry(.02, .58, .92), x - face * .23, 1.5, z - d / 2 + 1 + i, 0, 0, 0, [0x4fa8a0, 0x7a5a34, 0x3f7fa0][Math.round(i) % 3]); }
    } else if (kind === 'coreBase') { B.add(M.metal, cyl(1.25, .5, 1.45, 28), x, .25, z, 0, 0, 0, 0x6f7683); B.add(M.metal, cyl(.9, .3, 1.1, 28), x, 3.95, z, 0, 0, 0, 0x6f7683); for (let i = 0; i < 3; i++) B.add(M.metal, cyl(.07, 3.6), x + Math.cos(i * 2.094 + .5) * 1.05, 2.2, z + Math.sin(i * 2.094 + .5) * 1.05, 0, 0, 0, 0xb9bec8); }
  }

  // Laboratoriya: pol, deraza, belgi, eshik romi
  const lz = (LAB.z0 + LAB.z1) / 2;
  B.add(M.panel, boxUV(new THREE.BoxGeometry(16, .06, 14)), 0, .03, lz, 0, 0, 0, 0x767d89);
  for (const x of [-5, 5]) window3(x, 2.4, LAB.z1 + .22, 2.6, 1.2, 0);
  for (const z of [-32, -38]) for (const q of [-1, 1]) window3(q * 8.22, 2.4, z, 2.2, 1.1, Math.PI / 2);
  for (const q of [-1, 1]) { B.add(M.metal, rbox(.3, 3.6, .8), q * (LAB.door + .1), 1.7, LAB.z1, 0, 0, 0, 0x8d4630); lamp(q * 2.4, 3.6, LAB.z1 + .5); B.add(M.lit, rbox(.08, 2.6, .08, .02), q * (LAB.door + .1), 1.7, LAB.z1 + .42, 0, 0, 0, 0xffa050); }
  for (const x of [-4, 0, 4]) B.add(M.lit, new THREE.BoxGeometry(.25, .05, 10), x, LAB.h - .04, lz, 0, 0, 0, 0xdce9ff);
  const sign = label('OUTPOST 09', 0xffe2b8); sign.material.toneMapped = false; B.add(M.dark, rbox(5, 1, .1, .03), 0, 4.1, LAB.z1 + .24, 0, 0, 0, 0x20242e); sign.position.set(0, 4.1, LAB.z1 + .32); sign.scale.multiplyScalar(1.9); scene.add(sign);
  // Uchish maydonchasi
  B.add(M.dark, cyl(5.6, .1, 5.8, 40), 0, .0, 50.5, 0, 0, 0, 0x434a58);
  B.add(M.lit, new THREE.RingGeometry(4.5, 4.7, 48), 0, .07, 50.5, 0, -Math.PI / 2, 0, 0xb35a30);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, x = Math.cos(a) * 5.4, z = 50.5 + Math.sin(a) * 5.4; B.add(M.lit, cyl(.09, .16), x, .12, z, 0, 0, 0, 0xffa050); lamp(x, .25, z, 0xff8a40, 1.1); }
  // Yo'l chiroqlari
  for (const [x, z] of [[2.6, 34], [-2.8, 24], [2.6, 14], [-2.8, 1], [2.6, -8], [-12, 4], [13, 8.5], [18, 30], [-14, -8]]) {
    const h = height(x, z); B.add(M.metal, cyl(.05, 3), x, h + 1.5, z, 0, 0, 0, 0x49505c); B.add(M.metal, cyl(.2, .12, .26), x, h + 3.05, z, 0, 0, 0, 0x8d4630); B.add(M.lit, cyl(.15, .24), x, h + 2.87, z, 0, 0, 0, WARM); lamp(x, h + 2.87, z, 0xffa858, 3.4);
  }
  // Osilgan elektr simlari
  { const P = [[2.6, 34], [-2.8, 24], [2.6, 14], [-2.8, 1], [2.6, -8], [5.2, -27.6]], y = i => i === 5 ? 4.6 : height(...P[i]) + 3.2, v = [];
    const line = (a, ya, b, yb, sag) => { for (let k = 0; k < 14; k++) for (const t of [k / 14, (k + 1) / 14]) v.push(a[0] + (b[0] - a[0]) * t, ya + (yb - ya) * t - sag * 4 * t * (1 - t), a[1] + (b[1] - a[1]) * t); };
    for (let i = 0; i < 5; i++) line(P[i], y(i), P[i + 1], y(i + 1), .55); line(P[3], y(3), [-12, 4], height(-12, 4) + 3.2, .5); line([-12, 4], height(-12, 4) + 3.2, [-19.5, 3.4], 3.6, .4); line(P[2], y(2), [13, 8.5], height(13, 8.5) + 3.2, .6); line([13, 8.5], height(13, 8.5) + 3.2, [22, 5.8], 3.5, .5);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: 0x14161c }))); }
  // Muz arkasi
  for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI, r = rng(i + 3); B.add(M.ice, new THREE.DodecahedronGeometry(1.25 + r() * .5, 0), -43 + Math.cos(a) * 5.2, height(-43, 20) + Math.sin(a) * 5 - .3, 21 + r(), r() * 6, r() * 6, 0, 0x8fcbe8); }
  B.build(scene);

  // Rezonatorlar
  W.pylons = PYLONS.map(p => {
    const g = new THREE.Group(), color = new THREE.Color(p.color); g.position.set(p.x, 0, p.z); g.rotation.y = Math.atan2(-p.x, 14);
    const metal = new THREE.MeshStandardMaterial({ color: 0x59616f, roughness: .35, metalness: .8 });
    const lit = new THREE.MeshStandardMaterial({ color: 0x10131a, emissive: color, emissiveIntensity: .9, roughness: .4 });
    const add = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = true; g.add(o); return o; };
    add(cyl(.5, .3, .62, 8), metal, 0, .12, 0); add(cyl(.3, 1.5, .42, 8), metal, 0, .95, 0); add(cyl(.36, .12, .36, 24), lit, 0, 1.72, 0); add(cyl(.42, .16, .42, 8), metal, 0, 1.86, 0);
    add(shapeGeometry(p.shape, .3), lit, 0, 1.12, .37); const top = add(shapeGeometry(p.shape, .42), lit, 0, 2.6, 0);
    const halo = sprite(glow, color, 3.2, .35); halo.position.y = 2.6; g.add(halo); scene.add(g);
    return { lit, halo, top, pulse: 0, on: false };
  });

  // Estafeta ustuni va darvozalar
  { const g = new THREE.Group(); g.position.set(RELAY.x, height(RELAY.x, RELAY.z), RELAY.z);
    const m = new THREE.MeshStandardMaterial({ color: 0x8d4630, roughness: .5, metalness: .3 }), lit = new THREE.MeshBasicMaterial({ color: 0xffb066 });
    for (const [geo, mm, y, z, rx] of [[rbox(.8, 1.1, .6), m, .55, 0, 0], [rbox(.7, .08, .5), m, 1.25, 0, .5], [rbox(.55, .03, .36), lit, 1.3, .03, .5], [cyl(.03, 2.6), m, 1.8, -.2, 0]]) { const o = new THREE.Mesh(geo, mm); o.position.set(0, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); }
    const h = sprite(glow, 0xffa050, 2.4, .8); h.position.set(0, 3.1, -.2); g.add(h); scene.add(g); W.relayGlow = h; }
  const flagG = q => { const g = new THREE.PlaneGeometry(.95, .55, 8, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 6 + q) * .07 * (p.getX(i) + .5)); g.computeVertexNormals(); return g.translate(.5, 0, 0); };
  const poleG = mergeGeometries([-1, 1].flatMap(q => [cyl(.035, 3.2, .045, 8).translate(q * 2.3, 1.6, 0), flagG(q).translate(q * 2.3, 2.8, 0), cyl(.07, .12).translate(q * 2.3, 3.25, 0)]).map(g => g.index ? g.toNonIndexed() : g));
  W.gates = GATES.map((p, i) => {
    const prev = GATES[i - 1] || RELAY, m = new THREE.Mesh(poleG, new THREE.MeshStandardMaterial({ color: 0xa8492a, emissive: 0xff7a2c, emissiveIntensity: .1, roughness: .8, side: THREE.DoubleSide }));
    m.position.set(p.x, height(p.x, p.z), p.z); m.rotation.y = Math.atan2(p.x - prev.x, p.z - prev.z); m.castShadow = true; scene.add(m); return m;
  });

  // Eshik
  { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ map: tex.panel, normalMap: tex.panelN, color: 0x8b93a1, roughness: .4, metalness: .6 }), lit = new THREE.MeshBasicMaterial({ color: 0xff5540 });
    const half = q => { const o = new THREE.Mesh(boxUV(rbox(LAB.door, 3.3, .24, .05)), m); o.position.set(q * LAB.door / 2, 1.65, 0); o.castShadow = true; const l = new THREE.Mesh(rbox(.1, .9, .3, .03), lit); l.position.set(-q * .7, 0, 0); o.add(l); g.add(o); return o; };
    W.door = { l: half(-1), r: half(1), lit, k: 0 }; g.position.set(0, 0, LAB.z1); scene.add(g); }

  // Yadro
  { const m = new THREE.MeshStandardMaterial({ color: 0x1b2430, emissive: 0x5fffd0, emissiveIntensity: .15, roughness: .15, metalness: .4, flatShading: true });
    const o = new THREE.Mesh(new THREE.IcosahedronGeometry(.62, 0), m); o.position.set(CORE.x, 2, CORE.z); scene.add(o);
    const h = sprite(glow, 0x6fffd6, 6, 0); h.position.copy(o.position); scene.add(h);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(.7, .7, 160, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x7dffd8, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); beam.position.set(CORE.x, 82, CORE.z); beam.visible = false; scene.add(beam);
    W.core = { o, m, h, beam }; }

  // Sovuq chiroqlar o'rniga uchta iliq nuqta
  for (const [x, y, z, c, i, r] of [[0, 3.8, -35, 0xdfeaff, 26, 17], [0, 4, -24, 0xffa860, 30, 18], [-19.5, 3.2, 9, 0xffa860, 24, 16]]) { const l = new THREE.PointLight(c, i, r, 1.7); l.position.set(x, y, z); scene.add(l); }

  // Yorug'lik halolari — bitta Points
  { const g = new THREE.BufferGeometry(), c = new THREE.Color(), col = [], size = [];
    for (const q of glows) { c.set(q[3]); col.push(c.r, c.g, c.b); size.push(q[4]); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(glows.flatMap(q => q.slice(0, 3)), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('size', new THREE.Float32BufferAttribute(size, 1));
    W.glowMat = pointMat(glow, .75); const p = new THREE.Points(g, W.glowMat); p.frustumCulled = false; scene.add(p); }

  trees(scene, tex); rocks(scene, tex);

  // Qor
  { const n = 1500, r = rng(4), a = new Float32Array(n * 3).map(() => r() * 40), g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3));
    W.snowMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: wave.uTime, uCam: { value: new THREE.Vector3() }, uPx: { value: 1 } },
      vertexShader: `uniform float uTime,uPx;uniform vec3 uCam;varying float a;void main(){vec3 p=position;float k=fract(p.x*7.13);p+=vec3(uTime*(2.2+k),-uTime*(1.1+k*.8),uTime*.7+sin(uTime+k*30.)*.4);p=mod(p-uCam,40.)-20.;vec4 v=viewMatrix*vec4(p+uCam,1.);a=smoothstep(20.,12.,length(p))*smoothstep(.6,2.5,-v.z);gl_Position=projectionMatrix*v;gl_PointSize=uPx*(18.+14.*k)/max(.5,-v.z);}`,
      fragmentShader: 'varying float a;void main(){float d=length(gl_PointCoord-.5);gl_FragColor=vec4(.95,.93,1.,smoothstep(.5,.1,d)*a*.75);}' });
    const p = new THREE.Points(g, W.snowMat); p.frustumCulled = false; scene.add(p); W.snow = p; }

  W.ghosts = TRACES.map((t, i) => ghost(scene, t, i, glow));
  W.glow = glow;
  return W;
}

function iceBlock(w, h, d) {
  const g = new THREE.BoxGeometry(w, h, d, 4, 10, 4), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); if (y > h / 2 - .1) continue; const k = .35 * Math.sin(y * 1.7 + x * 2) * Math.cos(z * 2.3 + y) - .25; p.setX(i, x + Math.sign(x) * k); p.setZ(i, z + Math.sign(z) * k); }
  g.computeVertexNormals(); return g;
}

const pointMat = (map, opacity) => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: map }, o: { value: opacity }, uPx: { value: 1 } },
  vertexShader: 'attribute float size;attribute vec3 color;uniform float uPx;varying vec3 c;void main(){c=color;vec4 v=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*v;gl_PointSize=min(220.*uPx/500.,uPx*size/max(.5,-v.z));}',
  fragmentShader: 'uniform sampler2D map;uniform float o;varying vec3 c;void main(){gl_FragColor=vec4(c,texture2D(map,gl_PointCoord).a*o);\n#include <colorspace_fragment>\n}',
});

export function sprite(map, color, s, o = 1) { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false })); m.scale.setScalar(s); return m; }

export function label(text, color = 0xffffff) {
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 512; c.height = 96;
  g.font = '700 62px "Saira Semi Condensed",system-ui,sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.shadowColor = '#000a'; g.shadowBlur = 8; g.fillStyle = '#' + new THREE.Color(color).getHexString(); g.fillText(text, 256, 50, 500);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(new THREE.PlaneGeometry(3.2, .6), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
}

function trees(scene, tex) {
  const r = rng(8), pos = [], uv = [], nor = [], idx = [], v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  // Har shox — egilgan kartochka; normallar tojdan tashqariga qaraydi, yorug'lik yumshoq tushadi
  const card = (y, a, len, wid, pitch, roll) => { const b = pos.length / 3; for (let i = 0; i <= 3; i++) for (const s of [-.5, .5]) { const t = i / 3; v.set(s * wid, Math.abs(s) * -.12 * wid - t * t * len * .2, t * len); q.setFromEuler(e.set(0, 0, roll)); v.applyQuaternion(q); q.setFromEuler(e.set(pitch, a, 0, 'YXZ')); v.applyQuaternion(q); pos.push(v.x, v.y + y, v.z); uv.push(s + .5, t); const n = new THREE.Vector3(v.x, .75 * len + v.y, v.z).normalize(); nor.push(n.x, n.y, n.z); if (i < 3 && s < 0) { const k = b + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } } };
  for (let w = 0; w < 15; w++) { const t = w / 14, len = 2.25 * (1 - t) ** .85 + .28, n = w < 11 ? 8 : 6; for (let i = 0; i < n; i++) card(.75 + t * 5.1 + r() * .22, (i + r() * .6) / n * 6.283 + w * 1.3, len * (.8 + r() * .35), len * .62 + .16, .28 - t * .75 + r() * .2, (r() - .5) * 1.5); }
  for (let i = 0; i < 4; i++) card(5.35, i * 1.57, 1.1, .5, -1.35, 0);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  const map = branchTexture(), leaf = echoed(new THREE.MeshStandardMaterial({ map, alphaTest: .4, alphaToCoverage: true, side: THREE.DoubleSide, roughness: .95 }), false, true), bark = echoed(new THREE.MeshStandardMaterial({ color: 0x43362b, roughness: 1, normalMap: tex.rockN }));
  const A = new THREE.InstancedMesh(g, leaf, TREES.length), T = new THREE.InstancedMesh(new THREE.CylinderGeometry(.03, .19, 5.9, 8).translate(0, 2.7, 0), bark, TREES.length), o = new THREE.Object3D(), c = new THREE.Color();
  TREES.forEach((t, i) => { o.position.set(t.x, height(t.x, t.z) - .1, t.z); o.rotation.set(Math.sin(i * 3) * .03, t.a, Math.cos(i * 5) * .03); o.scale.set(t.s, t.s * (1 + (i % 5) * .07), t.s); o.updateMatrix(); A.setMatrixAt(i, o.matrix); T.setMatrixAt(i, o.matrix); A.setColorAt(i, c.setHSL(.3 + (i % 7) * .012, .06, .78 + (i % 4) * .06)); });
  for (const m of [A, T]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
}

// Qordagi oyoq izlari: oxirgi 160 ta qadam
export class Footprints {
  constructor(scene) { this.n = 0; const g = new THREE.PlaneGeometry(.17, .36).rotateX(-Math.PI / 2); this.m = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: footTexture(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 160); this.m.count = 0; this.m.frustumCulled = false; scene.add(this.m); this.o = new THREE.Object3D(); this.up = new THREE.Vector3(0, 1, 0); this.q = new THREE.Quaternion(); }
  add(x, y, z, yaw, side) {
    const h = height(x, z); if (Math.abs(y - h) > .12 || h < -.5 || (Math.abs(x) < 8 && z > LAB.z0 && z < LAB.z1) || Math.hypot(x, z - 50.5) < 5.8) return;
    const o = this.o, n = new THREE.Vector3(height(x - .3, z) - height(x + .3, z), .6, height(x, z - .3) - height(x, z + .3)).normalize(); o.position.set(x + Math.cos(yaw) * side * .1, 0, z - Math.sin(yaw) * side * .1); o.position.y = height(o.position.x, o.position.z) + .02;
    o.quaternion.setFromAxisAngle(this.up, yaw).premultiply(this.q.setFromUnitVectors(this.up, n)); o.updateMatrix(); this.m.setMatrixAt(this.n++ % 160, o.matrix); this.m.count = Math.min(160, this.n); this.m.instanceMatrix.needsUpdate = true;
  }
}

function rocks(scene, tex) {
  const raw = new THREE.IcosahedronGeometry(1, 4); raw.deleteAttribute('normal'); raw.deleteAttribute('uv'); const g = mergeVertices(raw, 1e-3), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const k = .82 + .2 * Math.sin(v.x * 3.1 + 1) * Math.cos(v.z * 2.7) + .12 * Math.sin(v.y * 6 + v.x * 4); p.setXYZ(i, v.x * k, v.y * k * .8, v.z * k); }
  g.computeVertexNormals(); g.setAttribute('uv', new THREE.Float32BufferAttribute(Array.from({ length: p.count }, (_, i) => [p.getX(i) + p.getY(i) * .4, p.getZ(i) + p.getY(i) * .6]).flat(), 2));
  const col = new Float32Array(p.count * 3), n = g.attributes.normal, a = new THREE.Color(0x565c6c), w = new THREE.Color(0xe9f0fa), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.copy(a).lerp(w, smooth(.45, .75, n.getY(i))); col.set([c.r, c.g, c.b], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const m = new THREE.InstancedMesh(g, echoed(new THREE.MeshStandardMaterial({ vertexColors: true, normalMap: tex.rockN, roughness: .9 })), ROCKS.length), o = new THREE.Object3D();
  ROCKS.forEach((t, i) => { o.position.set(t.x, height(t.x, t.z) + t.s * .1, t.z); o.rotation.y = t.a; o.scale.setScalar(t.s); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
  m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
}

// ECHO izi: o'tmishdagi odamning zarrachalardan iborat sharpasi
function ghost(scene, t, i, glow) {
  const pts = silhouette(2600, rng(i * 31 + 7), i % 2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: wave.uTime, k: { value: 0 }, uPx: { value: 1 }, c: { value: new THREE.Color(t.note ? 0x8dffdc : 0xffc890) } },
    vertexShader: `uniform float uTime,k,uPx;varying float a;${NOISE}void main(){vec3 p=position;float n=h2(p.xy*91.);p+=vec3(sin(uTime*2.+n*40.),cos(uTime*1.6+n*30.),sin(uTime*1.9+n*20.))*.018;float line=exp(-abs(fract(uTime*.45)*2.2-p.y)*9.);p.x+=step(.96,h2(vec2(floor(p.y*14.),floor(uTime*9.))))*.12;p+=(n-.5)*(1.-k)*1.6;a=k*(.42+line);vec4 v=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*v;gl_PointSize=uPx*(.03+.02*n)*1.5/max(.4,-v.z);}`,
    fragmentShader: 'uniform vec3 c;varying float a;void main(){gl_FragColor=vec4(c,a*smoothstep(.5,.15,length(gl_PointCoord-.5)));}' });
  const o = new THREE.Group(), p = new THREE.Points(g, m); p.frustumCulled = false; o.add(p);
  const h = sprite(glow, t.note ? 0x8dffdc : 0xffc890, 3.4, 0); h.position.y = 1.1; o.add(h);
  o.position.set(t.x, t.y ?? height(t.x, t.z), t.z); o.rotation.y = i * 1.7; o.visible = false; scene.add(o);
  return { o, m, h, k: 0 };
}

// Qadam ostidan ko'tarilgan qor changi
export class Dust {
  constructor(scene, map) { const n = this.n = 90; this.i = 0; this.p = new Float32Array(n * 3).fill(-99); this.v = new Float32Array(n * 3); this.life = new Float32Array(n); const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); this.m = new THREE.Points(g, new THREE.PointsMaterial({ map, size: .16, transparent: true, opacity: .5, depthWrite: false, color: 0xe6edf8 })); this.m.frustumCulled = false; scene.add(this.m); }
  puff(x, y, z, vx, vz, k) { for (let j = 0; j < k; j++) { const i = this.i++ % this.n, q = i * 3; this.p.set([x + (Math.random() - .5) * .2, y + .04, z + (Math.random() - .5) * .2], q); this.v.set([vx * .18 + (Math.random() - .5) * .9, .5 + Math.random() * .9, vz * .18 + (Math.random() - .5) * .9], q); this.life[i] = .55; } }
  update(dt) { for (let i = 0; i < this.n; i++) { if (this.life[i] <= 0) continue; this.life[i] -= dt; const q = i * 3; this.v[q + 1] -= 3.6 * dt; for (let a = 0; a < 3; a++) this.p[q + a] += this.v[q + a] * dt; if (this.life[i] <= 0) this.p[q + 1] = -99; } this.g.attributes.position.needsUpdate = true; }
}

export function updateWorld(W, dt, time, st, cam, focus) {
  wave.uTime.value = time;
  W.sky.position.copy(cam.position);
  W.sun.target.position.set(focus.x, focus.y, focus.z); W.sun.position.copy(W.sun.target.position).addScaledVector(SUN, 60);
  W.snowMat.uniforms.uCam.value.copy(cam.position);
  W.snow.visible = !(Math.abs(cam.position.x) < 8 && cam.position.z > LAB.z0 && cam.position.z < LAB.z1 && cam.position.y < LAB.h);
  if (W.dish) W.dish.rotation.y = time * .25;
  W.door.k += (Number(st.door) - W.door.k) * Math.min(1, dt * 2.5); W.door.l.position.x = -LAB.door / 2 - W.door.k * 1.62; W.door.r.position.x = LAB.door / 2 + W.door.k * 1.62; W.door.lit.color.set(st.door ? 0x6fffb0 : 0xff5540);
  W.pylons.forEach((p, i) => { p.pulse = Math.max(0, p.pulse - dt * 1.6); const on = st.door || st.progress.includes(i); p.lit.emissiveIntensity = (on ? 1.5 : .6) + p.pulse * 3; p.halo.material.opacity = (on ? .5 : .22) + p.pulse * .5; p.top.position.y = 2.6 + Math.sin(time * 1.4 + i) * .07; p.top.rotation.y = Math.sin(time * .5 + i) * .4; });
  W.relayGlow.material.opacity = .55 + .35 * Math.sin(time * 4);
  const c = W.core, e = st.done ? 3 : st.cell ? 1.2 : .15; c.m.emissiveIntensity += (e - c.m.emissiveIntensity) * Math.min(1, dt * 2); c.o.rotation.y += dt * (.2 + c.m.emissiveIntensity); c.o.position.y = 2 + Math.sin(time * 1.3) * .08; c.h.material.opacity = c.m.emissiveIntensity * .22;
  c.beam.material.opacity += ((st.done ? .5 : 0) - c.beam.material.opacity) * Math.min(1, dt); c.beam.visible = c.beam.material.opacity > .01;
  const u = W.sky.material.uniforms.uAurora; u.value += ((st.done ? 1.7 : .3 + .08 * st.traces.length) - u.value) * Math.min(1, dt * .8);
  for (const g of W.ghosts) { g.m.uniforms.k.value += (g.k - g.m.uniforms.k.value) * Math.min(1, dt * 3); const k = g.m.uniforms.k.value; g.o.visible = k > .01; g.h.material.opacity = k * .28; }
}
