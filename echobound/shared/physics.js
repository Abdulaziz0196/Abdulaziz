import { SOLIDS, WORLD_R, height } from './world.js';

export const RADIUS = 0.38, BODY = 1.75, STEP = 0.45, WALK = 4.4, SPRINT = 7.6, JUMP = 6.6, GRAVITY = 17;

export const isSolid = (s, doorOpen) => !(doorOpen && s.kind === 'door');

export function groundAt(x, y, z, doorOpen) {
  let g = height(x, z);
  for (const s of SOLIDS) {
    if (s.y1 > g && s.y1 <= y + STEP && Math.abs(x - s.x) < s.w / 2 + 0.22 && Math.abs(z - s.z) < s.d / 2 + 0.22 && isSolid(s, doorOpen)) g = s.y1;
  }
  return g;
}

// p: {x,y,z,vx,vy,vz,ground}; input: {x,z,sprint,jump} — dunyo koordinatasidagi yo'nalish
export function step(p, input, dt, doorOpen) {
  const speed = input.sprint ? SPRINT : WALK, k = 1 - Math.exp(-(p.ground ? 12 : 3.5) * dt);
  p.vx += (input.x * speed - p.vx) * k;
  p.vz += (input.z * speed - p.vz) * k;
  if (input.jump && p.ground) { p.vy = JUMP; p.ground = false; p.jumped = true; }
  p.vy -= GRAVITY * dt;
  p.x += p.vx * dt; p.z += p.vz * dt;

  for (const s of SOLIDS) {
    if (s.y1 <= p.y + STEP || s.y0 >= p.y + BODY || !isSolid(s, doorOpen)) continue;
    const hx = s.w / 2, hz = s.d / 2, dx = p.x - s.x, dz = p.z - s.z;
    if (Math.abs(dx) >= hx + RADIUS || Math.abs(dz) >= hz + RADIUS) continue;
    const cx = Math.max(-hx, Math.min(hx, dx)), cz = Math.max(-hz, Math.min(hz, dz));
    let nx = dx - cx, nz = dz - cz; const d = Math.hypot(nx, nz);
    if (d >= RADIUS) continue;
    if (d > 1e-5) { nx /= d; nz /= d; p.x = s.x + cx + nx * RADIUS; p.z = s.z + cz + nz * RADIUS; }
    else if (hx - Math.abs(dx) < hz - Math.abs(dz)) { nx = Math.sign(dx) || 1; nz = 0; p.x = s.x + nx * (hx + RADIUS); }
    else { nx = 0; nz = Math.sign(dz) || 1; p.z = s.z + nz * (hz + RADIUS); }
    const vn = p.vx * nx + p.vz * nz;
    if (vn < 0) { p.vx -= vn * nx; p.vz -= vn * nz; }
  }
  const r = Math.hypot(p.x, p.z);
  if (r > WORLD_R) { p.x *= WORLD_R / r; p.z *= WORLD_R / r; }

  const wasGround = p.ground, g = groundAt(p.x, p.y, p.z, doorOpen);
  p.y += p.vy * dt;
  if (p.vy > 0) {
    for (const s of SOLIDS) if (s.y0 > 0.5 && p.y + BODY > s.y0 && p.y < s.y0 && Math.abs(p.x - s.x) < s.w / 2 && Math.abs(p.z - s.z) < s.d / 2) { p.y = s.y0 - BODY; p.vy = 0; }
  }
  p.landed = false;
  if (p.y <= g || (wasGround && p.vy <= 0 && p.y - g < 0.35)) {
    if (!wasGround) p.landed = -p.vy;
    p.y = g; p.vy = 0; p.ground = true;
  } else p.ground = false;
}
