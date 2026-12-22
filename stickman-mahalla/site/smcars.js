/* Stickman Mahalla — protsedura mashinalar (SMC1 aktivlari: eshik/kapot/bagaj ochiladi, salon, g'ildirak aylanadi).
   Klassik skript: window.SMCARS.  Three.js sinflari app dan `T` obyekti orqali beriladi.
   Uzoq mashinalar — instanced LOD1/LOD2; yaqinlari (<~28 m) — alohida ob'ektlar (animatsiyali panellar bilan). */
(function () {
  'use strict';
  var SM = window.SMCARS = {};
  var T, C, U;
  // model to'plami: 'asl' (zipdagi asl mashinalar, eshik/kapot/bagaj bilan) yoki 'yangi' (protsedura)
  var VER = 'asl';
  try { if (localStorage.getItem('sm_carv') === 'yangi') VER = 'yangi'; } catch (e) { }
  SM.ver = VER;
  SM.setVer = function (v) { try { localStorage.setItem('sm_carv', v === 'yangi' ? 'yangi' : 'asl'); } catch (e) { } location.reload(); };
  var BASE = 'models/cars/' + (VER === 'asl' ? 'asl/' : '');
  var IDS = ['malibu', 'pone', 'gt3a', 'gt3b', 'rbr'];
  var NEAR_D = 30, LOD1_D = 95, MAXPOOL = 7;
  // grafika sifatiga qarab: [bir vaqtda to'liq detalli mashinalar soni, ularning masofasi]
  var QP = { past: [2, 16], orta: [4, 22], auto: [5, 26], yuqori: [6, 28], ultra: [7, 34] };
  function applyQ() {
    var v = QP[C.quality ? C.quality() : 'yuqori'] || QP.yuqori;
    MAXPOOL = v[0]; NEAR_D = v[1];
  }
  var SIDE = { doorFP: 1, doorRP: 1, doorFD: -1, doorRD: -1 };
  SM.DRIVER = 'doorFD';
  // build_cars.py chiqargan qiymatlar (sc: haydovchi shakli masshtabi, camY: kabina kamerasi balandligi)
  SM.KINDS = VER === 'asl' ? [
    { id: 'malibu', name: 'Malibu', sc: 0.533, by: 0.3, camY: 1.206, len: 2.3, pitch: 1 },
    { id: 'pone', name: 'Project One', sc: 0.446, by: 0.3, camY: 1.058, len: 2.3, pitch: 1.3 },
    { id: 'gt3a', name: 'AMG GT3', sc: 0.46, by: 0.3, camY: 1.082, len: 2.3, pitch: 1.12 },
    { id: 'gt3b', name: 'AMG GT3 II', sc: 0.46, by: 0.3, camY: 1.082, len: 2.3, pitch: 1.14 },
    { id: 'rbr', name: 'Red Bull AMG', sc: 0.464, by: 0.3, camY: 1.089, len: 2.3, pitch: 1.5 }
  ] : [
    { id: 'malibu', name: 'Malibu', sc: 0.53, by: 0.3, camY: 1.201, len: 2.3, pitch: 1 },
    { id: 'pone', name: 'Project One', sc: 0.441, by: 0.3, camY: 1.049, len: 2.3, pitch: 1.3 },
    { id: 'gt3a', name: 'AMG GT3', sc: 0.5, by: 0.3, camY: 1.15, len: 2.3, pitch: 1.12 },
    { id: 'gt3b', name: 'AMG GT3 II', sc: 0.5, by: 0.3, camY: 1.15, len: 2.3, pitch: 1.14 },
    { id: 'rbr', name: 'Red Bull AMG', sc: 0.459, by: 0.3, camY: 1.081, len: 2.3, pitch: 1.5 }
  ];

  // ------------------------------------------------------------------ materiallar
  var M = {};
  var SKY = [
    'vec3 smSky(vec3 r){',
    ' float h=r.y;',
    ' vec3 day=mix(vec3(.74,.84,.96),vec3(.30,.52,.92),smoothstep(0.,.75,h));',
    ' vec3 gd=mix(vec3(.42,.46,.42),vec3(.16,.18,.17),smoothstep(0.,-.6,h));',
    ' vec3 c=h>0.?day:gd;',
    ' c+=vec3(1.,.92,.75)*pow(max(dot(r,uSunD),0.),90.)*2.2;',
    ' c=mix(c*vec3(.55,.62,.9)*.18,c,uDay);',
    ' return c;}'
  ].join('\n');
  function envify(mat, K, emis) {
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uDay = U.uDay;
      sh.uniforms.uSunD = U.uSunD;
      sh.uniforms.uNight = U.uNight;
      sh.uniforms.uEnvK = { value: K };
      sh.fragmentShader = sh.fragmentShader
        .replace('void main() {', 'uniform float uDay;uniform vec3 uSunD;uniform float uNight;uniform float uEnvK;\n' + SKY + '\nvoid main() {')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n{vec3 vN=normalize(normal);vec3 vV=normalize(vViewPosition);' +
          'vec3 Rw=inverseTransformDirection(reflect(-vV,vN),viewMatrix);' +
          'float fr=pow(1.-clamp(dot(vN,vV),0.,1.),5.);' +
          'vec3 F=mix(material.specularColor,vec3(1.),fr);' +
          'reflectedLight.indirectSpecular+=smSky(Rw)*F*uEnvK*(1.-.6*material.roughness);}')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + (emis ? 'totalEmissiveRadiance+=vColor.rgb*uNight*' + emis.toFixed(2) + ';' : ''));
    };
    mat.customProgramCacheKey = function () { return 'smcar' + K + '_' + (emis || 0); };
    return mat;
  }
  function mkMats() {
    var S = T.MeshStandardMaterial;
    var A = VER === 'asl';
    var DS = A ? { side: T.DoubleSide } : {};   // asl setkalarda yuzlar yo'nalishi bir xil emas
    function mk(o, K, emis) { return envify(new S(Object.assign({ vertexColors: true, color: 0xffffff }, o, DS)), K, emis); }
    // asl: zipdagi o'yindagi material (metalness .2, roughness .5) ga yaqin, faqat tiniqroq aks bilan
    M.paint = A ? mk({ metalness: 0.2, roughness: 0.42 }, 0.7) : mk({ metalness: 0.32, roughness: 0.30 }, 1.35);
    M.trim = A ? mk({ metalness: 0.2, roughness: 0.5 }, 0.3) : mk({ metalness: 0.15, roughness: 0.62 }, 0.35);
    M.glass = A ? mk({ metalness: 0.3, roughness: 0.08, transparent: true, opacity: 0.38, depthWrite: false }, 1.4) : mk({ metalness: 0.0, roughness: 0.04, transparent: true, opacity: 0.42, depthWrite: false }, 1.6);
    M.lamp = mk({ metalness: 0.1, roughness: 0.12 }, 1.0, 1.7);
    M.tire = envify(new S({ vertexColors: true, color: 0xffffff, metalness: 0.0, roughness: 0.92 }), 0.12);
    M.rim = envify(new S({ vertexColors: true, color: 0xffffff, metalness: 0.88, roughness: 0.26 }), 1.1);
  }

  // ------------------------------------------------------------------ yuklash va dekod
  function parse(buf) {
    var dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x31434d53) throw new Error('SMC1 emas');   // 'SMC1'
    var jl = dv.getUint32(4, true);
    var meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
    var base = 8 + jl;
    meta.parts.forEach(function (p) {
      var q = new Uint16Array(buf, base + p.off.p, p.nv * 3);
      var P = new Float32Array(p.nv * 3);
      for (var i = 0; i < p.nv; i++) {
        P[i * 3] = p.min[0] + q[i * 3] / 65535 * p.ext[0];
        P[i * 3 + 1] = p.min[1] + q[i * 3 + 1] / 65535 * p.ext[1];
        P[i * 3 + 2] = p.min[2] + q[i * 3 + 2] / 65535 * p.ext[2];
      }
      p.P = P;
      p.Nn = new Int8Array(buf, base + p.off.n, p.nv * 3);
      p.Cc = new Uint8Array(buf, base + p.off.c, p.nv * 3);
      p.I = new Uint16Array(buf, base + p.off.i, p.ni);
    });
    return meta;
  }
  function geo(p, shift) {
    var g = new T.BufferGeometry();
    var P = p.P;
    if (shift) {
      P = new Float32Array(p.P.length);
      for (var i = 0; i < P.length; i += 3) { P[i] = p.P[i] - shift[0]; P[i + 1] = p.P[i + 1] - shift[1]; P[i + 2] = p.P[i + 2] - shift[2]; }
    }
    g.setAttribute('position', new T.BufferAttribute(P, 3));
    g.setAttribute('normal', new T.BufferAttribute(p.Nn, 3, true));
    g.setAttribute('color', new T.BufferAttribute(p.Cc, 3, true));
    g.setIndex(new T.BufferAttribute(p.I, 1));
    // chegara sferasi (instanced uchun ishlatilmaydi, lekin kerak bo'lishi mumkin)
    return g;
  }

  var K = [];   // kind ma'lumotlari
  function fetchBin(url) {
    return fetch(url).then(function (r) { if (!r.ok) throw new Error(r.status); return r.arrayBuffer(); }).then(parse);
  }
  function loadFar(k) {
    var d = K[k];
    if (d.farReq) return;
    d.farReq = 1;
    fetchBin(BASE + IDS[k] + '_far.bin?v=2').then(function (meta) {
      d.meta = d.meta || meta;
      d.far = { 1: {}, 2: {} };
      meta.parts.forEach(function (p) {
        var o = d.far[p.lod];
        if (p.group === 'wheel') { (o.wheel = o.wheel || {})[p.mat] = geo(p); } else { o[p.mat] = geo(p); }
      });
      SM.sets.forEach(function (s) { ensureInst(s, k); });
    }).catch(function () { d.farReq = 0; d.farRetry = performance.now() + 20000; });
  }
  function loadNear(k) {
    var d = K[k];
    if (d.nearReq) return;
    d.nearReq = 1;
    fetchBin(BASE + IDS[k] + '_near.bin?v=2').then(function (meta) {
      d.meta = meta;
      var n = { body: {}, wheel: {}, panels: {} };
      meta.parts.forEach(function (p) {
        if (p.group === 'body') { n.body[p.mat] = geo(p); }
        else if (p.group === 'wheel') { n.wheel[p.mat] = geo(p); }
        else {
          var pv = meta.panels[p.group];
          var o = n.panels[p.group] = n.panels[p.group] || { pivot: pv.pivot, axis: pv.axis, angle: pv.angle, g: {} };
          o.g[p.mat] = geo(p, pv.pivot);
        }
      });
      d.near = n;
    }).catch(function () { d.nearReq = 0; d.nearRetry = performance.now() + 20000; });
  }

  // ------------------------------------------------------------------ instanced to'plamlar
  SM.sets = [];
  SM.state = {};
  var CAMV, TM1, TM2, TM3, TMC, CLR;
  function ensureInst(set, k) {
    var d = K[k];
    if (!d.far || set.inst[k]) return;
    var inst = set.inst[k] = { 1: {}, 2: {}, n: { 1: 0, 2: 0 } };
    [1, 2].forEach(function (lod) {
      var f = d.far[lod];
      ['paint', 'trim', 'glass', 'lamp'].forEach(function (m) {
        if (!f[m]) return;
        var im = new T.InstancedMesh(f[m], M[m], set.cap);
        im.frustumCulled = false;
        im.count = 0;
        if (m === 'paint') { im.setColorAt(0, CLR.set(0xffffff)); }
        im.castShadow = (m === 'paint' || m === 'trim');
        if (m === 'glass') im.renderOrder = 3;
        C.scene.add(im);
        inst[lod][m] = im;
      });
      ['tire', 'rim'].forEach(function (m) {
        if (!f.wheel || !f.wheel[m]) return;
        var im = new T.InstancedMesh(f.wheel[m], M[m], set.cap * 4);
        im.frustumCulled = false;
        im.count = 0;
        im.castShadow = (m === 'tire' && lod === 1);
        C.scene.add(im);
        inst[lod][m] = im;
      });
    });
  }

  SM.makeSet = function (cap) {
    var s = { cap: cap, inst: [], pool: [], recs: [], nrec: 0, id: SM.sets.length };
    SM.sets.push(s);
    for (var k = 0; k < IDS.length; k++) ensureInst(s, k);
    return s;
  };
  SM.begin = function (set) { set.nrec = 0; };
  SM.add = function (set, idx, kind, x, z, h, color, dead) {
    var r = set.recs[set.nrec++];
    if (!r) r = set.recs[set.nrec - 1] = { idx: 0, k: 0, x: 0, z: 0, h: 0, c: 0, d2: 0, dead: 0 };
    r.idx = idx; r.k = kind | 0; r.x = x; r.z = z; r.h = h; r.c = color; r.d2 = 0; r.dead = dead ? 1 : 0;
  };

  // ------------------------------------------------------------------ mashina holati
  function stateOf(set, idx, x, z, h, create) {
    var key = set.id * 1000 + idx;
    var s = SM.state[key];
    if (!s && create) {
      s = SM.state[key] = { x: x, z: z, h: h, roll: 0, steer: 0, o: {}, t: {}, hold: 0 };
    }
    return s;
  }
  SM.stateOf = function (set, idx) { return SM.state[set.id * 1000 + idx]; };
  SM.setOpen = function (set, idx, part, v) {
    var s = SM.state[set.id * 1000 + idx];
    if (!s) s = SM.state[set.id * 1000 + idx] = { x: 0, z: 0, h: 0, roll: 0, steer: 0, o: {}, t: {}, hold: 0, fresh: 1 };
    s.t[part] = v ? 1 : 0;
  };
  SM.isOpen = function (set, idx, part) {
    var s = SM.state[set.id * 1000 + idx];
    return !!(s && s.t[part]);
  };
  SM.toggle = function (set, idx, part) {
    var v = !SM.isOpen(set, idx, part);
    SM.setOpen(set, idx, part, v);
    return v;
  };
  SM.partsOf = function (k) {
    var d = K[k], p = d && d.meta && d.meta.panels ? Object.keys(d.meta.panels) : ['doorFD', 'doorFP', 'hood', 'trunk'];
    var order = ['doorFD', 'doorFP', 'doorRD', 'doorRP', 'hood', 'trunk'];
    return order.filter(function (n) { return p.indexOf(n) >= 0; });
  };
  SM.closeAll = function (set, idx) {
    var s = SM.state[set.id * 1000 + idx];
    if (s) for (var k in s.t) s.t[k] = 0;
  };
  SM.anyOpen = function (set, idx) {
    var s = SM.state[set.id * 1000 + idx];
    if (!s) return false;
    for (var k in s.t) if (s.t[k] || s.o[k] > 0.02) return true;
    return false;
  };
  var DT = 0.016;
  SM.tick = function (dt) {
    DT = Math.min(0.1, dt);
    var cam = C.camera.position;
    U.uNight.value = C.night();
    U.uDay.value = 1 - 0.93 * U.uNight.value;
  };

  var WR = 0.325;

  // ------------------------------------------------------------------ pooled slot
  function buildSlot(slot, k) {
    var d = K[k], n = d.near;
    slot.k = k;
    while (slot.root.children.length) slot.root.remove(slot.root.children[0]);
    slot.panels = {};
    slot.paintMats = [];
    function mesh(g, mat, shadow) {
      var m = new T.Mesh(g, mat);
      m.castShadow = !!shadow;
      return m;
    }
    function paintMat() {
      var pm = M.paint.clone();
      envifyClone(pm);
      slot.paintMats.push(pm);
      return pm;
    }
    var key, g;
    for (key in n.body) { g = n.body[key]; var mt = key === 'paint' ? paintMat() : M[key]; var mm = mesh(g, mt, key === 'paint' || key === 'trim'); if (key === 'glass') mm.renderOrder = 3; slot.root.add(mm); }
    Object.keys(n.panels).forEach(function (nm) {
      var p = n.panels[nm];
      var gr = new T.Group();
      gr.position.set(p.pivot[0], p.pivot[1], p.pivot[2]);
      for (var m in p.g) {
        var mt2 = m === 'paint' ? paintMat() : M[m];
        var me = mesh(p.g[m], mt2, m === 'paint' || m === 'trim');
        if (m === 'glass') me.renderOrder = 3;
        gr.add(me);
      }
      slot.root.add(gr);
      slot.panels[nm] = { g: gr, axis: p.axis, angle: p.angle };
    });
    // g'ildiraklar
    var wm = d.meta.wheels;
    slot.wheels = [];
    var pos = [[1, wm.zf], [-1, wm.zf], [1, wm.zr], [-1, wm.zr]];
    for (var i = 0; i < 4; i++) {
      var side = pos[i][0];
      var wg = new T.Group();
      wg.position.set(side * (wm.x - wm.w / 2), wm.R, pos[i][1]);
      var spin = new T.Group();
      for (var m2 in n.wheel) { var wmesh = mesh(n.wheel[m2], M[m2], m2 === 'tire'); spin.add(wmesh); }
      wg.add(spin);
      slot.root.add(wg);
      slot.wheels.push({ g: wg, s: spin, side: side, front: i < 2 });
    }
  }
  function envifyClone(pm) {
    // paint klonida ham sky aks etishi bo'lsin
    var K0 = 1.35;
    envify(pm, K0);
  }

  function getSlot(set, key, k) {
    var i, s, free = null;
    for (i = 0; i < set.pool.length; i++) {
      s = set.pool[i];
      if (s.key === key && s.k === k) { return s; }
    }
    for (i = 0; i < set.pool.length; i++) {
      s = set.pool[i];
      if (!s.used && s.key !== key) { free = s; if (!s.live) break; }
    }
    if (!free && set.pool.length < MAXPOOL) {
      free = { root: new T.Group(), key: -1, k: -1, used: false, live: false, paintMats: [] };
      C.scene.add(free.root);
      set.pool.push(free);
    }
    if (free) { free.key = key; if (free.k !== k) buildSlot(free, k); }
    return free;
  }

  // ------------------------------------------------------------------ flush: har kadrda
  var tmpC = null;
  SM.flush = function (set) {
    applyQ();
    var cam = C.camera.position, cx = cam.x, cz = cam.z;
    var gy = C.groundY;
    var i, r, st, d2;
    var recs = set.recs, n = set.nrec;
    // masofalar va holat
    for (i = 0; i < n; i++) {
      r = recs[i];
      var dx = r.x - cx, dz = r.z - cz;
      r.d2 = dx * dx + dz * dz;
      var key = set.id * 1000 + r.idx;
      st = SM.state[key];
      if (!st) st = SM.state[key] = { x: r.x, z: r.z, h: r.h, roll: 0, steer: 0, o: {}, t: {}, hold: 0 };
      if (st.fresh) { st.x = r.x; st.z = r.z; st.h = r.h; st.fresh = 0; }
      // g'ildirak aylanishi va burilishi — pozitsiya o'zgarishidan
      var mx = r.x - st.x, mz = r.z - st.z;
      var ds = mx * Math.sin(r.h) + mz * Math.cos(r.h);
      if (Math.abs(ds) < 8) {
        st.roll += ds / WR;
        var dh = r.h - st.h; dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        var tg = Math.abs(ds) > 0.002 ? Math.max(-0.5, Math.min(0.5, Math.atan(2.7 * dh / ds))) : 0;
        st.steer += (tg - st.steer) * Math.min(1, DT * 8);
      } else { st.steer = 0; }
      st.x = r.x; st.z = r.z; st.h = r.h;
      // panellar animatsiyasi
      for (var pn in st.t) {
        var cur = st.o[pn] || 0, tgv = st.t[pn];
        if (cur !== tgv) {
          cur += (tgv - cur) * Math.min(1, DT * (tgv ? 5.5 : 7.5));
          if (Math.abs(cur - tgv) < 0.004) cur = tgv;
          st.o[pn] = cur;
        }
      }
    }
    // pooled tanlash: eng yaqinlar
    var order = set._ord || (set._ord = []);
    order.length = n;
    for (i = 0; i < n; i++) order[i] = i;
    order.sort(function (a, b) { return recs[a].d2 - recs[b].d2; });
    for (i = 0; i < set.pool.length; i++) set.pool[i].used = false;
    var inst, lod, counts = [0, 0, 0];
    for (var q = 0; q < IDS.length; q++) { var ii = set.inst[q]; if (ii) { ii.n[1] = 0; ii.n[2] = 0; } }
    var pooled = 0;
    for (var oi = 0; oi < n; oi++) {
      r = recs[order[oi]];
      d2 = r.d2;
      var kd = K[r.k] || K[0];
      var kk = K[r.k] ? r.k : 0;
      st = SM.state[set.id * 1000 + r.idx];
      var wantNear = d2 < NEAR_D * NEAR_D && pooled < MAXPOOL;
      if (d2 < (NEAR_D + 25) * (NEAR_D + 25)) { if (!kd.near && !kd.nearReq && (!kd.nearRetry || performance.now() > kd.nearRetry)) loadNear(kk); }
      if (wantNear && kd.near) {
        var slot = getSlot(set, set.id * 1000 + r.idx, kk);
        if (slot) { pooled++; poseSlot(slot, r, st, gy); continue; }
      }
      // instanced
      lod = d2 < LOD1_D * LOD1_D ? 1 : 2;
      inst = set.inst[kk];
      if (!inst) { if (!kd.far && !kd.farReq && (!kd.farRetry || performance.now() > kd.farRetry)) loadFar(kk); continue; }
      writeInst(set, inst, lod, r, st, gy);
    }
    // pooled ishlatilmaganlarni yashirish
    for (i = 0; i < set.pool.length; i++) { var sl = set.pool[i]; sl.root.visible = sl.used; sl.live = sl.used; if (!sl.used) sl.key = -1; }
    for (var k2 = 0; k2 < IDS.length; k2++) {
      var it = set.inst[k2];
      if (!it) continue;
      [1, 2].forEach(function (lo) {
        var cnt = it.n[lo], o = it[lo];
        for (var m in o) {
          var im = o[m];
          var c = (m === 'tire' || m === 'rim') ? cnt * 4 : cnt;
          im.count = c;
          im.visible = c > 0;
          im.instanceMatrix.needsUpdate = true;
          if (m === 'paint' && im.instanceColor) im.instanceColor.needsUpdate = true;
        }
      });
    }
  };

  function poseSlot(slot, r, st, gy) {
    slot.used = true;
    var root = slot.root;
    root.visible = true;
    root.position.set(r.x, gy, r.z);
    root.rotation.y = r.h;
    var col = r.dead ? 0x1c1c1f : r.c;
    for (var i = 0; i < slot.paintMats.length; i++) slot.paintMats[i].color.setHex(col);
    var wm = K[slot.k].meta.wheels;
    for (var p in slot.panels) {
      var pp = slot.panels[p], o = st.o[p] || 0;
      if (pp.axis[1]) pp.g.rotation.y = pp.angle * o; else pp.g.rotation.x = pp.angle * o;
    }
    for (var w = 0; w < 4; w++) {
      var W = slot.wheels[w];
      var steer = W.front ? st.steer : 0;
      if (W.side > 0) { W.g.rotation.y = steer; W.s.rotation.x = st.roll; }
      else { W.g.rotation.y = Math.PI + steer; W.s.rotation.x = -st.roll; }
    }
  }

  function writeInst(set, inst, lod, r, st, gy) {
    var i = inst.n[lod]++;
    var o = inst[lod];
    var c = Math.cos(r.h), s = Math.sin(r.h);
    var col = r.dead ? 0x1c1c1f : r.c;
    var a, m;
    for (m in o) {
      if (m === 'tire' || m === 'rim') continue;
      a = o[m].instanceMatrix.array;
      var b = i * 16;
      a[b] = c; a[b + 1] = 0; a[b + 2] = -s; a[b + 3] = 0;
      a[b + 4] = 0; a[b + 5] = 1; a[b + 6] = 0; a[b + 7] = 0;
      a[b + 8] = s; a[b + 9] = 0; a[b + 10] = c; a[b + 11] = 0;
      a[b + 12] = r.x; a[b + 13] = gy; a[b + 14] = r.z; a[b + 15] = 1;
    }
    if (o.paint) o.paint.setColorAt(i, CLR.setHex(col));
    // g'ildiraklar
    if (o.tire || o.rim) {
      var wm = K[r.k] && K[r.k].meta ? K[r.k].meta.wheels : { R: 0.325, zf: 1.38, zr: -1.28, x: 0.8, w: 0.215 };
      var cr = Math.cos(st.roll), sr = Math.sin(st.roll);
      var cs = Math.cos(st.steer), ss = Math.sin(st.steer);
      for (var w = 0; w < 4; w++) {
        var side = (w & 1) ? -1 : 1, zc = w < 2 ? wm.zf : wm.zr, front = w < 2;
        var px = side * (wm.x - wm.w / 2), py = wm.R, pz = zc;
        // yerel: Ry(steer [+PI]) * Rx(+-roll)
        var yaw = front ? st.steer : 0, ca = front ? cs : 1, sa = front ? ss : 0;
        var rl = side > 0 ? st.roll : -st.roll;
        var cx_ = Math.cos(rl), sx_ = Math.sin(rl);
        if (side < 0) { ca = -ca; sa = -sa; }   // +PI aylanish: cos(a+PI)=-cos, sin(a+PI)=-sin
        // Ry(yaw)*Rx(rl): ustunlar
        // Ry = [ca 0 sa; 0 1 0; -sa 0 ca];  Rx = [1 0 0; 0 cx -sx; 0 sx cx]
        var l00 = ca, l01 = sa * sx_, l02 = sa * cx_;
        var l10 = 0, l11 = cx_, l12 = -sx_;
        var l20 = -sa, l21 = ca * sx_, l22 = ca * cx_;
        // dunyo = Rcar * (local) + T
        var wx = c * px + s * pz + r.x, wz = -s * px + c * pz + r.z;
        var idx = (i * 4 + w) * 16;
        var cm00 = c * l00 + s * l20, cm01 = c * l01 + s * l21, cm02 = c * l02 + s * l22;
        var cm10 = l10, cm11 = l11, cm12 = l12;
        var cm20 = -s * l00 + c * l20, cm21 = -s * l01 + c * l21, cm22 = -s * l02 + c * l22;
        ['tire', 'rim'].forEach(function (mn) {
          var ar = o[mn];
          if (!ar) return;
          var a2 = ar.instanceMatrix.array;
          a2[idx] = cm00; a2[idx + 1] = cm10; a2[idx + 2] = cm20; a2[idx + 3] = 0;
          a2[idx + 4] = cm01; a2[idx + 5] = cm11; a2[idx + 6] = cm21; a2[idx + 7] = 0;
          a2[idx + 8] = cm02; a2[idx + 9] = cm12; a2[idx + 10] = cm22; a2[idx + 11] = 0;
          a2[idx + 12] = wx; a2[idx + 13] = gy + py; a2[idx + 14] = wz; a2[idx + 15] = 1;
        });
      }
    }
  }

  // ------------------------------------------------------------------ init
  SM.kinds = [];
  SM.init = function (ctx) {
    C = ctx; T = ctx.T;
    U = { uNight: { value: 0 }, uDay: { value: 1 }, uSunD: { value: new T.Vector3(0.45, 0.75, 0.3).normalize() } };
    CLR = new T.Color();
    mkMats();
    for (var k = 0; k < IDS.length; k++) K[k] = { meta: null, far: null, near: null };
    SM.K = K;
    for (var k2 = 0; k2 < IDS.length; k2++) loadFar(k2);
  };
  SM.preloadNear = function (k) { loadNear(k); };
})();
