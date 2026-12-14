/* Stickman Mahalla — landmarklar (Burj Khalifa, Nest One).
 * Modellar: models/<nom>_<lod>.bin (SMB1, tools/build_landmarks.py yaratadi).
 * Bu fayl o'yin skriptidan OLDIN yuklanadi; o'yin SM3D.init({...}) ni chaqiradi.
 * Mualliflik (CC BY 4.0): Burj Khalifa — SDC PERFORMANCE; Nest One — qudratovalisher83 (Sketchfab). */
(function () {
  'use strict';
  var SM3D = window.SM3D = window.SM3D || {};
  var T = null, C = null;

  /* ---------------------------------------------------------------- landmarklar ro'yxati */
  // x,z — dunyo koordinatasi (shahar sharqidagi bo'sh tekislik); height — dunyodagi balandlik (metr)
  var LANDMARKS = [
    { id: 'burj', name: 'Burj Khalifa', emoji: '🏙️', x: 960, z: 0, rot: 0, height: 480,
      stand: [880, 62],             // o'yinchi 'borish' bosganda turadigan joy (plaza)
      glow: { row: 0.62, col: 5.5, tint: [1.0, 0.78, 0.44], amt: 0.62 },
      mats: [{ color: [0.20, 0.30, 0.36], metal: 0.55, rough: 0.07, env: 1.5 }, { color: [0.72, 0.72, 0.74], metal: 0.9, rough: 0.12, env: 1.2 }] },
    { id: 'nest', name: 'Nest One', emoji: '🏢', x: 770, z: 70, rot: Math.PI, height: 210,
      stand: [722, 4],
      glow: { row: 0.19, col: 9.0, tint: [1.0, 0.82, 0.5], amt: 0.55 },
      // GLB dagi asl materiallar: oq bino (Cube_2__0) va sabzi rangli detallar (sabizi_rang) — hech qanday qayta bo'yash yo'q
      mats: [{ color: [1.0, 1.0, 1.0], metal: 0.0, rough: 0.6, env: 0.8 }, { color: [0.8157, 0.5608, 0.2941], metal: 0.0, rough: 0.6, env: 0.8 }] }
  ];
  SM3D.landmarks = LANDMARKS;

  /* ---------------------------------------------------------------- SMB1 */
  function parseSMB(buf) {
    var dv = new DataView(buf);
    if (dv.getUint32(0, true) !== 0x31424d53) throw new Error('SMB1 emas');
    var jl = dv.getUint32(4, true);
    var meta = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 8, jl)));
    var base = 8 + jl, parts = [];
    for (var k = 0; k < meta.parts.length; k++) {
      var p = meta.parts[k], nv = p.nv, q = new Uint16Array(buf, base + p.off.p, nv * 3), pos = new Float32Array(nv * 3);
      var mx = p.min[0], my = p.min[1], mz = p.min[2], ex = p.ext[0] / 65535, ey = p.ext[1] / 65535, ez = p.ext[2] / 65535;
      for (var i = 0; i < nv; i++) { pos[i * 3] = mx + q[i * 3] * ex; pos[i * 3 + 1] = my + q[i * 3 + 1] * ey; pos[i * 3 + 2] = mz + q[i * 3 + 2] * ez; }
      var g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('normal', new T.BufferAttribute(new Int8Array(buf, base + p.off.n, nv * 3), 3, true));
      g.setIndex(new T.BufferAttribute(new Uint16Array(buf, base + p.off.i, p.ni), 1));
      g.computeBoundingSphere();
      parts.push({ geo: g, mat: p.mat });
    }
    return { meta: meta, parts: parts };
  }

  /* ---------------------------------------------------------------- kechki oynalar (yonadigan) */
  function glowify(mat, glow, uNight) {
    mat.onBeforeCompile = function (sh) {
      sh.uniforms.uNight = uNight;
      sh.uniforms.uGlow = { value: new Float32Array([glow.row, glow.col, glow.tint[0], glow.tint[1], glow.tint[2], glow.amt]) };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOP = position; vON = normal;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vOP; varying vec3 vON; uniform float uNight; uniform float uGlow[6];\n' +
          'float smHash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' +
          'if (uNight > 0.02) {\n' +
          '  float vert = 1.0 - smoothstep(0.25, 0.6, abs(vON.y));\n' +
          '  float row = floor(vOP.y / uGlow[0]);\n' +
          '  float u = (vOP.x + vOP.z) * uGlow[1];\n' +
          '  float col = floor(u);\n' +
          '  float fx = fract(u), fy = fract(vOP.y / uGlow[0]);\n' +
          '  float cell = step(0.12, fx) * step(fx, 0.88) * step(0.18, fy) * step(fy, 0.82);\n' +
          '  float lit = step(0.46, smHash(vec2(col, row)));\n' +
          '  float flick = 0.75 + 0.25 * smHash(vec2(row, col + 7.0));\n' +
          '  totalEmissiveRadiance += vec3(uGlow[2], uGlow[3], uGlow[4]) * (vert * cell * lit * flick * uGlow[5] * uNight * 1.6);\n' +
          '}');
    };
    mat.customProgramCacheKey = function () { return 'smglow' + glow.row + '_' + glow.col; };
  }

  /* ---------------------------------------------------------------- bitta landmark */
  function Landmark(cfg) {
    this.cfg = cfg;
    this.root = new T.Group();
    this.root.position.set(cfg.x, C.groundY, cfg.z);
    this.root.rotation.y = cfg.rot || 0;
    this.lods = [null, null, null];
    this.req = [0, 0, 0];
    this.cur = -1;
    this.mats = null;
    this.scale = 1;
    this.retry = 0;
    this.uNight = { value: 0 };
    C.scene.add(this.root);
  }
  Landmark.prototype.material = function (idx, m) {
    if (!this.mats) this.mats = {};
    if (this.mats[idx]) return this.mats[idx];
    var o = this.cfg.mats[idx] || { color: m.color, metal: m.metal, rough: m.rough, env: 1 };
    var mat = new T.MeshStandardMaterial({ roughness: o.rough, metalness: o.metal, envMapIntensity: o.env || 1 });
    mat.color.setRGB(o.color[0], o.color[1], o.color[2]);
    if (this.cfg.glow && idx === 0) glowify(mat, this.cfg.glow, this.uNight);
    return (this.mats[idx] = mat);
  };
  Landmark.prototype.load = function (i) {
    var self = this, now = performance.now();
    if (this.lods[i] || this.req[i] || now < this.retry) return;
    this.req[i] = 1;
    fetch('models/' + this.cfg.id + '_' + i + '.bin').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.arrayBuffer();
    }).then(function (buf) {
      var d = parseSMB(buf), g = new T.Group();
      self.scale = self.cfg.height / d.meta.height;
      g.scale.setScalar(self.scale);
      d.parts.forEach(function (p) {
        var m = new T.Mesh(p.geo, self.material(p.mat, d.meta.mats[p.mat] || d.meta.mats[0]));
        g.add(m);
      });
      g.visible = false;
      g.updateMatrixWorld(true);
      g.traverse(function (o) { o.matrixAutoUpdate = false; });
      self.root.add(g);
      self.lods[i] = g;
      self.req[i] = 0;
      self.size = d.meta.size; self.foot = d.meta.foot;
      if (!self.rect) { self.rect = self.makeRect(); if (C.addObstacle) C.addObstacle(self.rect); }
    }).catch(function (e) {
      self.req[i] = 0; self.retry = performance.now() + 20000;
      if (window.console) console.warn('Landmark yuklanmadi', self.cfg.id, i, e && e.message);
    });
  };
  Landmark.prototype.makeRect = function () {
    var c = this.cfg, k = this.scale * 0.9, f = this.foot || [-1, 1, -1, 1];
    // modelning bazasi izi, aylanish (0 yoki PI) hisobga olingan
    var a = f[0] * k, b = f[1] * k, d = f[2] * k, e = f[3] * k;
    if (Math.abs(Math.cos(c.rot || 0) - 1) > 0.5) { var t = a; a = -b; b = -t; t = d; d = -e; e = -t; }
    return { x0: c.x + a, x1: c.x + b, z0: c.z + d, z1: c.z + e };
  };
  Landmark.prototype.update = function (cam, q) {
    var c = this.cfg, H = c.height, dx = cam.x - c.x, dy = cam.y - (C.groundY + H * 0.4), dz = cam.z - c.z;
    var dist = Math.sqrt(dx * dx + dy * dy + dz * dz), r = dist / H;
    var want = r < 1.35 ? 0 : r < 3.6 ? 1 : 2;
    if (q === 'past' && want === 0) want = 1;
    // gisterezis: joriy daraja chegarasidan 8% ichida qolsa o'zgartirmaymiz
    if (this.cur >= 0 && this.cur !== want) {
      var edge = this.cur < want ? (this.cur === 0 ? 1.35 : 3.6) : (want === 0 ? 1.35 : 3.6);
      if (Math.abs(r - edge) < edge * 0.08) want = this.cur;
    }
    this.load(2);
    if (this.lods[2] || r < 8) { if (want <= 1 && this.lods[2]) this.load(1); if (want === 0 && (this.lods[1] || this.lods[2])) this.load(0); }
    var use = -1;
    for (var k = want; k <= 2 && use < 0; k++) if (this.lods[k]) use = k;
    if (use < 0) for (k = want - 1; k >= 0 && use < 0; k--) if (this.lods[k]) use = k;
    if (use !== this.cur) {
      for (k = 0; k < 3; k++) if (this.lods[k]) this.lods[k].visible = k === use;
      this.cur = use;
    }
    this.uNight.value = C.night ? C.night() : 0;
  };

  /* ---------------------------------------------------------------- hudud: plaza va yo'l */
  function buildDistrict() {
    var boxes = []; // [cx, cy, cz, sx, sy, sz, r, g, b]
    function hex(h) { return [((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255].map(function (v) { return Math.pow(v, 2.2); }); }
    function box(cx, cy, cz, sx, sy, sz, h) { var c = hex(h); boxes.push([cx, cy, cz, sx, sy, sz, c[0], c[1], c[2]]); }
    var g = C.groundY;
    // asosiy plaza (granit) + chetki
    box(850, g + 0.06, 30, 430, 0.12, 260, 0xb7b3a8);
    box(850, g + 0.12, 30, 414, 0.06, 244, 0xcfcbc0);
    // shahardan keladigan bulvar (shahar chegarasi ~x=585): asfalt + ikkita chiziq + yo'l chetlari
    box(655, g + 0.05, 24, 140, 0.1, 15, 0x3b3d46);
    for (var x = 592; x < 722; x += 12) box(x, g + 0.11, 24, 5, 0.02, 0.4, 0xefe9d0);
    box(655, g + 0.08, 31.8, 140, 0.18, 0.5, 0xd9d6cd); box(655, g + 0.08, 16.2, 140, 0.18, 0.5, 0xd9d6cd);
    // landmarklar poydevori (yengil ko'tarilgan podium)
    box(960, g + 0.18, 0, 150, 0.36, 130, 0xa9a59a); box(960, g + 0.32, 0, 140, 0.1, 120, 0xe0dccf);
    box(770, g + 0.18, 70, 210, 0.36, 130, 0xa9a59a); box(770, g + 0.32, 70, 200, 0.1, 120, 0xe0dccf);
    var n = boxes.length, pos = new Float32Array(n * 24 * 3), nor = new Float32Array(n * 24 * 3), col = new Float32Array(n * 24 * 3), idx = new Uint16Array(n * 36);
    var F = [ // yoqlar: normal, 4 ta burchak
      [[1, 0, 0], [[1, -1, -1], [1, 1, -1], [1, 1, 1], [1, -1, 1]]], [[-1, 0, 0], [[-1, -1, 1], [-1, 1, 1], [-1, 1, -1], [-1, -1, -1]]],
      [[0, 1, 0], [[-1, 1, -1], [-1, 1, 1], [1, 1, 1], [1, 1, -1]]], [[0, -1, 0], [[-1, -1, 1], [-1, -1, -1], [1, -1, -1], [1, -1, 1]]],
      [[0, 0, 1], [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]]], [[0, 0, -1], [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]]]];
    var vi = 0, ii = 0;
    boxes.forEach(function (b) {
      F.forEach(function (f) {
        var base = vi;
        f[1].forEach(function (c) {
          pos[vi * 3] = b[0] + c[0] * b[3] / 2; pos[vi * 3 + 1] = b[1] + c[1] * b[4] / 2; pos[vi * 3 + 2] = b[2] + c[2] * b[5] / 2;
          nor[vi * 3] = f[0][0]; nor[vi * 3 + 1] = f[0][1]; nor[vi * 3 + 2] = f[0][2];
          col[vi * 3] = b[6]; col[vi * 3 + 1] = b[7]; col[vi * 3 + 2] = b[8];
          vi++;
        });
        idx[ii++] = base; idx[ii++] = base + 1; idx[ii++] = base + 2; idx[ii++] = base; idx[ii++] = base + 2; idx[ii++] = base + 3;
      });
    });
    var geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3)); geo.setAttribute('normal', new T.BufferAttribute(nor, 3));
    geo.setAttribute('color', new T.BufferAttribute(col, 3)); geo.setIndex(new T.BufferAttribute(idx, 1));
    var m = new T.Mesh(geo, new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }));
    m.receiveShadow = true; m.matrixAutoUpdate = false; m.updateMatrix();
    C.scene.add(m);
  }

  /* ---------------------------------------------------------------- umumiy interfeys */
  function initUI() {
    var btn = document.getElementById('bLm'), box = document.getElementById('lmBox');
    if (!btn || !box) return;
    box.innerHTML = LANDMARKS.map(function (l) {
      return '<button data-id="' + l.id + '"><i>' + l.emoji + '</i><span><b>' + l.name + '</b><small>' + l.hm + ' m \u00B7 ' + l.city + '</small></span><em>' + (C.inGame && C.inGame() ? '\uD83D\uDCCD' : '\uD83D\uDC41') + '</em></button>';
    }).join('');
    btn.onclick = function () { box.classList.toggle('show'); };
    box.onclick = function (ev) {
      var b = ev.target.closest('button'); if (!b) return;
      SM3D.go(b.dataset.id); box.classList.remove('show');
    };
  }
  SM3D.go = function (id) {
    var sp = SM3D.spot(id), l = LANDMARKS.filter(function (q) { return q.id === id; })[0];
    if (!sp || !C) return;
    if (C.inGame && C.inGame() && C.teleport) C.teleport(l.stand[0], l.stand[1], l.x, l.z);
    else if (C.fly) C.fly(sp.cam, sp.target);
  };
  SM3D.init = function (ctx) {
    C = ctx; T = ctx.T;
    LANDMARKS[0].hm = 828; LANDMARKS[0].city = 'Dubay'; LANDMARKS[1].hm = 301; LANDMARKS[1].city = 'Toshkent';
    SM3D.items = LANDMARKS.map(function (c) { return new Landmark(c); });
    buildDistrict();
    initUI();
    // to'qnashuv to'rtburchaklari modellar yuklangach yaratiladi (o'lcham ma'lum bo'lgach)
  };
  SM3D.update = function (dt) {
    if (!C) return;
    var cam = C.camera.position, q = C.quality ? C.quality() : 'auto';
    for (var i = 0; i < SM3D.items.length; i++) SM3D.items[i].update(cam, q);
  };
  // joyga borish uchun nuqtalar: [kamera], [nishon], [odam turadigan joy]
  SM3D.spot = function (id) {
    var c = LANDMARKS.filter(function (l) { return l.id === id; })[0];
    if (!c) return null;
    var H = c.height;
    return { cam: [c.x - H * 0.62, H * 0.28, c.z + H * 1.05], target: [c.x, H * 0.34, c.z] };
  };
})();
