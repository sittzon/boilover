// The four collision shapes, in their own local frame. A solid is a convex-enough piece (ring sectors are narrow)
// with half extents: box sx sy sz; cylinder radius sx, half height sy (axis y); ball radius sx; ring sector r0..r1,
// angles a0..a1 (a = atan2(z, x)), half height sy.
import { clamp, wrapAngle } from '../engine/core/math.js';

export const SHAPE = { BOX: 0, CYL: 1, BALL: 2, RING: 3 };

// Distance between a point and the solid (negative inside), with the nearest surface point and the outward normal
// written into out: [px, py, pz, nx, ny, nz].
export function surface(s, x, y, z, out) {
  switch (s.shape) {
    case SHAPE.BOX: return box(s.sx, s.sy, s.sz, x, y, z, out);
    case SHAPE.CYL: return cylinder(s.sx, s.sy, x, y, z, out);
    case SHAPE.BALL: return ball(s.sx, x, y, z, out);
    default: return ring(s, x, y, z, out);
  }
}

function outside(x, y, z, px, py, pz, out) {
  const dx = x - px, dy = y - py, dz = z - pz, d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-9;
  out[0] = px; out[1] = py; out[2] = pz; out[3] = dx / d; out[4] = dy / d; out[5] = dz / d;
  return d;
}

function inside(x, y, z, depth, nx, ny, nz, out) {
  out[0] = x + nx * depth; out[1] = y + ny * depth; out[2] = z + nz * depth; out[3] = nx; out[4] = ny; out[5] = nz;
  return -depth;
}

function box(hx, hy, hz, x, y, z, out) {
  const ax = hx - Math.abs(x), ay = hy - Math.abs(y), az = hz - Math.abs(z);
  if (ax < 0 || ay < 0 || az < 0) return outside(x, y, z, clamp(x, -hx, hx), clamp(y, -hy, hy), clamp(z, -hz, hz), out);
  if (ay <= ax && ay <= az) return inside(x, y, z, ay, 0, y < 0 ? -1 : 1, 0, out);
  if (ax <= az) return inside(x, y, z, ax, x < 0 ? -1 : 1, 0, 0, out);
  return inside(x, y, z, az, 0, 0, z < 0 ? -1 : 1, out);
}

function cylinder(r, hy, x, y, z, out) {
  const d = Math.sqrt(x * x + z * z), ar = r - d, ay = hy - Math.abs(y);
  if (ar < 0 || ay < 0) {
    const k = d > r ? r / d : 1;
    return outside(x, y, z, x * k, clamp(y, -hy, hy), z * k, out);
  }
  if (ay <= ar) return inside(x, y, z, ay, 0, y < 0 ? -1 : 1, 0, out);
  return inside(x, y, z, ar, d ? x / d : 1, 0, d ? z / d : 0, out);
}

function ball(r, x, y, z, out) {
  const d = Math.sqrt(x * x + y * y + z * z) || 1e-9;
  out[3] = x / d; out[4] = y / d; out[5] = z / d;
  out[0] = out[3] * r; out[1] = out[4] * r; out[2] = out[5] * r;
  return d - r;
}

function ring(s, x, y, z, out) {
  const { r0, r1, a0, a1, sy } = s, d = Math.sqrt(x * x + z * z) || 1e-9;
  const mid = (a0 + a1) / 2, half = (a1 - a0) / 2, off = wrapAngle(Math.atan2(z, x) - mid);
  const py = clamp(y, -sy, sy);
  if (Math.abs(off) > half) {
    const a = off < 0 ? a0 : a1, c = Math.cos(a), n = Math.sin(a), along = clamp(x * c + z * n, r0, r1);
    return outside(x, y, z, c * along, py, n * along, out);
  }
  const ay = sy - Math.abs(y), lo = d - r0, hi = r1 - d;
  if (ay < 0 || lo < 0 || hi < 0) {
    const k = clamp(d, r0, r1) / d;
    return outside(x, y, z, x * k, py, z * k, out);
  }
  const edge = (half - Math.abs(off)) * d;
  if (ay <= lo && ay <= hi && ay <= edge) return inside(x, y, z, ay, 0, y < 0 ? -1 : 1, 0, out);
  if (edge <= lo && edge <= hi) {
    const a = off < 0 ? a0 : a1, sign = off < 0 ? -1 : 1;
    return inside(x, y, z, edge, -Math.sin(a) * sign, 0, Math.cos(a) * sign, out);
  }
  const sign = lo < hi ? -1 : 1;
  return inside(x, y, z, Math.min(lo, hi), (x / d) * sign, 0, (z / d) * sign, out);
}

// Is (x, z) over the solid's footprint, and at what local height is its top there? NaN when it is not.
export function topAt(s, x, z) {
  switch (s.shape) {
    case SHAPE.BOX: return Math.abs(x) <= s.sx && Math.abs(z) <= s.sz ? s.sy : NaN;
    case SHAPE.CYL: return x * x + z * z <= s.sx * s.sx ? s.sy : NaN;
    case SHAPE.BALL: { const h = s.sx * s.sx - x * x - z * z; return h >= 0 ? Math.sqrt(h) : NaN; }
    default: {
      const d = Math.sqrt(x * x + z * z);
      if (d < s.r0 || d > s.r1) return NaN;
      const half = (s.a1 - s.a0) / 2;
      return Math.abs(wrapAngle(Math.atan2(z, x) - s.a0 - half)) <= half ? s.sy : NaN;
    }
  }
}

// radius of the solid round its origin in x/z, whatever its rotation
export function reach(s) {
  switch (s.shape) {
    case SHAPE.BOX: return Math.sqrt(s.sx * s.sx + s.sy * s.sy + s.sz * s.sz);
    case SHAPE.CYL: return Math.sqrt(s.sx * s.sx + s.sy * s.sy);
    case SHAPE.BALL: return s.sx;
    default: return Math.sqrt(s.r1 * s.r1 + s.sy * s.sy);
  }
}
