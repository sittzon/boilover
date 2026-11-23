// A player's movement state: everything step() reads and writes, and nothing else. home* is the last firm footing,
// where a show without falling puts you back. The snapshot carries it exactly
// (hence float32), so prediction restarts from precisely what the server had.
import { MODE, PHYS } from './config.js';

export const FLOATS = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'gx', 'gy', 'gz', 'slopeX', 'slopeZ', 'yaw', 'homeX', 'homeY', 'homeZ'];
export const BYTES = ['mode', 'timer', 'charge', 'coyote', 'buffer', 'safe', 'cp', 'held', 'grounded', 'slip', 'hopped'];

export function createBody() {
  const b = { support: -1 };   // the solid underfoot: derived by each step
  for (const k of FLOATS) b[k] = 0;
  for (const k of BYTES) b[k] = 0;
  b.mode = MODE.GONE;
  return b;
}

export function resetBody(b, x, y, z, yaw = 0, cp = 0) {
  for (const k of FLOATS) b[k] = 0;
  for (const k of BYTES) b[k] = 0;
  b.x = Math.fround(x); b.y = Math.fround(y); b.z = Math.fround(z); b.yaw = Math.fround(yaw);
  b.homeX = b.x; b.homeY = b.y; b.homeZ = b.z;
  b.mode = MODE.NORMAL; b.charge = PHYS.chargeTicks; b.cp = cp; b.support = -1;
  return b;
}

// spelled out: the bots' look-ahead copies bodies thousands of times a second
export function copyBody(to, f) {
  to.x = f.x; to.y = f.y; to.z = f.z; to.vx = f.vx; to.vy = f.vy; to.vz = f.vz;
  to.gx = f.gx; to.gy = f.gy; to.gz = f.gz; to.slopeX = f.slopeX; to.slopeZ = f.slopeZ; to.yaw = f.yaw;
  to.homeX = f.homeX; to.homeY = f.homeY; to.homeZ = f.homeZ;
  to.mode = f.mode; to.timer = f.timer; to.charge = f.charge; to.coyote = f.coyote; to.buffer = f.buffer;
  to.safe = f.safe; to.cp = f.cp; to.held = f.held; to.grounded = f.grounded; to.slip = f.slip; to.hopped = f.hopped;
  to.support = f.support;
  return to;
}

export function roundBody(b) {
  const f = Math.fround;
  b.x = f(b.x); b.y = f(b.y); b.z = f(b.z); b.vx = f(b.vx); b.vy = f(b.vy); b.vz = f(b.vz);
  b.gx = f(b.gx); b.gy = f(b.gy); b.gz = f(b.gz); b.slopeX = f(b.slopeX); b.slopeZ = f(b.slopeZ); b.yaw = f(b.yaw);
  b.homeX = f(b.homeX); b.homeY = f(b.homeY); b.homeZ = f(b.homeZ);
}

export function writeBody(w, b) {
  for (const k of FLOATS) w.f32(b[k]);
  for (const k of BYTES) w.u8(b[k]);
}

export function readBody(r, b) {
  for (const k of FLOATS) b[k] = r.f32();
  for (const k of BYTES) b[k] = r.u8();
  return b;
}
