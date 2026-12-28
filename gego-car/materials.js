// Nomlangan materiallar: ham model quruvchi, ham sahifa shu ro'yxatdan foydalanadi.
import * as THREE from 'three';
import * as X from './textures.js';
export function materials() {
  const P = o => new THREE.MeshPhysicalMaterial(o), S = o => new THREE.MeshStandardMaterial(o), B = o => new THREE.MeshBasicMaterial(o), D = THREE.DoubleSide;
  const rep = (t, x, y = x) => { t.repeat.set(x, y); return t; }, n2 = (x) => new THREE.Vector2(x, x);
  const cf = rep(X.carbon(), 14), hc = rep(X.honey(), 26, 15), le = rep(X.leather(), 9), su = rep(X.suede(), 6), pf = rep(X.perf(), 90), pm = rep(X.perfMap(), 90);
  const M = {
    paint: P({ color: 0x1174a6, metalness: .78, roughness: .3, clearcoat: 1, clearcoatRoughness: .02 }),
    carbon: P({ map: cf, metalness: .3, roughness: .38, clearcoat: .9, clearcoatRoughness: .08 }),
    gloss: P({ color: 0x040506, roughness: .22, clearcoat: 1, clearcoatRoughness: .03 }),
    glass: P({ color: 0x0a1218, roughness: .02, transparent: true, opacity: .36, envMapIntensity: .2, side: D, depthWrite: false }),
    lens: P({ color: 0x9fc4d8, roughness: .02, transparent: true, opacity: .09, depthWrite: false }),
    honey: S({ map: hc, roughness: .5, metalness: .4 }), dark: S({ color: 0x050607, roughness: .85 }), trim: S({ color: 0x121417, roughness: .5, normalMap: le, normalScale: n2(.35) }),
    rubber: S({ color: 0x0e0f10, roughness: .78 }), side: S({ map: X.rubberSide(), roughness: .8 }), rim: P({ color: 0x0c0e10, metalness: .9, roughness: .24, clearcoat: .8, clearcoatRoughness: .08 }),
    steel: S({ color: 0xc3c9cf, metalness: 1, roughness: .2 }), disc: S({ color: 0x70777d, metalness: 1, roughness: .34 }), caliper: P({ color: 0x0a63c8, roughness: .3, clearcoat: 1 }),
    red: S({ color: 0x8f100d, roughness: .4, metalness: .4 }), gold: S({ color: 0xa87c26, metalness: 1, roughness: .32 }), mirror: S({ color: 0x39414a, metalness: 1, roughness: .06 }),
    suede: P({ color: 0x15171a, roughness: 1, normalMap: su, normalScale: n2(.8), sheen: 1, sheenRoughness: .45, sheenColor: new THREE.Color(0x59626c) }),
    leather: P({ color: 0x101214, roughness: .46, normalMap: le, normalScale: n2(.55), clearcoat: .12, clearcoatRoughness: .5 }),
    perf: P({ color: 0x131518, map: pm, roughness: .6, normalMap: pf, normalScale: n2(.8), sheen: .5, sheenColor: new THREE.Color(0x30363c) }),
    accent: P({ color: 0x0b78d0, roughness: .5, normalMap: le, normalScale: n2(.5) }), carpet: S({ map: rep(X.carpet(), 7), roughness: 1 }),
    grille: S({ color: 0x30363b, map: pm, normalMap: pf, metalness: .8, roughness: .4 }), rubberIn: S({ color: 0x0b0c0d, roughness: .6 }),
    stitch: S({ color: 0x2f9dff, map: X.stitch(), alphaTest: .5, roughness: .6 }), stars: B({ map: rep(X.stars(), 1.4), side: D }),
    screen: B({ map: X.screen() }), cluster: B({ map: X.cluster() }), btns: B({ map: X.wheelBtn() }),
    led: B({}), cabin: B({}), edge: B({}), tail: B({}), tailGlow: B({}),
  };
  const lens = P({ color: 0x260203, roughness: .08, clearcoat: 1 }); M.tailLens = lens;
  const dec = (map, o = {}) => B({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, ...o });
  Object.assign(M, { dWord: dec(X.wordTex('#fff')), dWide: dec(X.wordTex('#fff', .6)), dLogo: dec(X.shieldTex('#fff')), dCabWord: dec(X.wordTex('#fff')), dCabLogo: dec(X.shieldTex('#fff')), dPrint: dec(X.wordTex('#fff')) });
  for (const k of ['gloss', 'trim', 'carbon', 'dark', 'rubber', 'rim']) { M[k + '2'] = M[k].clone(); M[k + '2'].side = D; }
  for (const k in M) M[k].name = k;
  for (const k of ['stitch', 'screen', 'cluster', 'btns', 'side', 'dWord', 'dWide', 'dLogo', 'dCabWord', 'dCabLogo', 'dPrint']) M[k].userData.keepUV = true;
  return M;
}
// Oldindan hisoblangan soya (ao) va LED yog'dusi (glow) ni materialga ulaydi
export const light = { glow: { value: new THREE.Color() }, cabin: { value: 1 } };
// Faralar, orqa chiroqlar va povorot: bitta LED materiali ichida tomon va joyga qarab boshqariladi. uTurn: 1 yonib turgan, -1 miltillash oralig'i
export const lamp = { uTurn: { value: new THREE.Vector2() }, uBrk: { value: new THREE.Vector4(0, 0, 0, 0) }, uRev: { value: 0 } };
export function lampify(m, rear) {
  m.onBeforeCompile = s => { Object.assign(s.uniforms, lamp); s.vertexShader = 'varying vec3 vL;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=position;');
    s.fragmentShader = 'varying vec3 vL;uniform vec2 uTurn;uniform vec4 uBrk;uniform float uRev;\n' + s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      bool lf=vL.z<0.;float tn=lf?uTurn.x:uTurn.y,bk=${rear ? 'lf?uBrk.z:uBrk.w' : 'lf?uBrk.x:uBrk.y'};bool zn=${rear ? 'abs(vL.z)>.50' : 'vL.y<.42&&vL.x>1.'};
      if(zn&&tn>.5)diffuseColor.rgb=vec3(6.5,1.55,.02);else if(zn&&tn<-.5)diffuseColor.rgb*=.08;${rear ? 'if(abs(vL.z)<.05&&uRev>.5)diffuseColor.rgb=vec3(5.);' : ''}
      if(bk>.5)diffuseColor.rgb*=.015;`); };
  m.customProgramCacheKey = () => 'lamp' + rear;
}
export function baked(m) {
  if (m.isMeshBasicMaterial || m.transparent) return;
  m.onBeforeCompile = s => {
    s.uniforms.uGlow = light.glow; s.uniforms.uCab = light.cabin;
    s.vertexShader = 'attribute vec2 bake;varying vec2 vBake;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBake=bake;');
    s.fragmentShader = 'uniform vec3 uGlow;uniform float uCab;varying vec2 vBake;\n' + s.fragmentShader.replace('#include <aomap_fragment>', `
      vec2 bk=clamp(vBake,0.,1.); float ao=pow(bk.x,.62); reflectedLight.indirectDiffuse*=ao*mix(uCab,1.,smoothstep(.25,.8,bk.x)); float dl=smoothstep(.12,.75,bk.x); reflectedLight.directDiffuse*=dl; reflectedLight.directSpecular*=dl;
      float so=clamp(pow(clamp(dot(normal,normalize(vViewPosition)),0.,1.)+ao,2.)-1.+ao,0.,1.); reflectedLight.indirectSpecular*=so*mix(ao,1.,.3)*mix(dl,1.,.12);
      #ifdef USE_CLEARCOAT
        clearcoatSpecularIndirect*=mix(dl,1.,.16);
      #endif
      reflectedLight.indirectDiffuse+=uGlow*(bk.y/(1.+9.*bk.y))*(diffuseColor.rgb+.035);`).replace('#include <opaque_fragment>', 'if(!(dot(outgoingLight,vec3(1.))<200.))outgoingLight=vec3(0.);outgoingLight=clamp(outgoingLight,0.,40.);\n#include <opaque_fragment>'); // buzuq piksel butun ekranni qoraytirmasin
  };
}
