// GEGO modellari (mashina, vertolyot, samolyot): mdl/*.json ichida siqilgan GLB
Object.assign(L10N, { vcar: ["GEGO Super Car", "GEGO Super Car", "GEGO Super Car"], vgheli: ["GEGO VH-5 vertolyoti", "Вертолёт GEGO VH-5", "GEGO VH-5 helicopter"], vplane: ["GEGO B-5 samolyoti", "Самолёт GEGO B-5", "GEGO B-5 plane"] });
const GEGO = {};
RIDES.gheli = { c: 120000, at: 'road', len: 12, r: 2, cam: [16, 2.6], top: 66, fly: 1, snd: ['heli', .9, 1.2], h: 'hheli' };
Object.assign(RIDES.car, { c: 45000, len: 4.75, r: 1.25, top: 62, acc: 13, snd: ['gego', .6, 2] });
Object.assign(RIDES.plane, { c: 190000, len: 10, r: 2.4, cam: [17, 3] });
async function loadGego() {
  if (!window.GLTFLoader || !window.DecompressionStream) return;
  await Promise.all(['car', 'heli', 'plane'].map(async k => {
    try {
      const { z } = await (await fetch('mdl/' + k + '.json')).json(), bin = Uint8Array.from(atob(z), c => c.charCodeAt(0));
      const buf = await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const g = await new Promise((ok, no) => new GLTFLoader().parse(buf, '', ok, no));
      g.scene.traverse(o => { if (!o.isMesh) return; const m = o.material; o.castShadow = !m.transparent; o.receiveShadow = true; o.geometry.userData.shared = true; });
      GEGO[k === 'heli' ? 'gheli' : k] = g.scene;
    } catch (e) { console.warn('gego', k, e.message || e); }
  }));
}
const baseModel = rideModel;
rideModel = function (k, col) {
  const src = GEGO[k]; if (!src) return baseModel(k === 'gheli' ? 'heli' : k, col);
  const G = new THREE.Group(), m = src.clone(true); G.add(m); G.gego = k;
  const find = n => m.getObjectByName(n);
  if (k === 'car') G.wheels = ['front_left', 'front_right', 'rear_left', 'rear_right'].map(n => find('wheel_' + n)).filter(Boolean);
  if (k === 'gheli') G.rotors = [find('rotor_lower'), find('rotor_upper'), find('tail_fan')];
  if (k === 'plane') G.legs = ['front', 'left', 'right'].map(n => find('gear_leg_' + n)).filter(Boolean).map(o => [o, o.rotation.z]);
  return G;
};
function spinGego(g, spd, rot, up, dt) {
  if (g.wheels) for (const w of g.wheels) w.rotation.z -= spd * dt / .36;
  if (g.rotors) { const [a, b, c] = g.rotors; if (a) a.rotation.y += dt * 30 * rot; if (b) b.rotation.y -= dt * 30 * rot; if (c) c.rotation.z += dt * 55 * rot; }
  if (g.legs) { g.fold = lerp(g.fold || 0, up ? 1 : 0, clamp(dt * 1.4)); g.legs.forEach(([o, z0]) => { o.rotation.z = z0 + g.fold * 1.55; o.visible = g.fold < .93; }); }
}
function updateGego(dt) {
  for (const v of rides) if (v.g.gego) spinGego(v.g, v.spd, v.ro || 0, !v.ground && v.y - groundAt(v.x, v.z, v.y) > 6, dt);
}
