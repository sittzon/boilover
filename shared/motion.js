// Where a solid is at a level tick. Motion is a pure function of the tick, so the server, the prediction, the
// replay and the renderer all agree without any of it being sent.
import { DT } from './config.js';
import { clamp, smoothstep, TAU } from '../engine/core/math.js';

export const DROP_WARN = 1.8;     // seconds a piece shakes before it falls
export const DROP_DEPTH = 60;     // and how far it falls before it stops counting

const fract = (v) => v - Math.floor(v);

// 0 -> 1 -> 0 over a period, resting `dwell` of it at each end
export function pingPong(u, dwell) {
  const move = 0.5 - dwell;
  if (u < dwell) return 0;
  if (u < 0.5) return smoothstep(0, 1, (u - dwell) / move);
  if (u < 0.5 + dwell) return 1;
  return 1 - smoothstep(0, 1, (u - 0.5 - dwell) / move);
}

// Writes the rotation (row major, 0..8) and the origin (9..11).
export function poseAt(s, tick, out) {
  let { x, y, z, yaw, pitch, roll } = s;
  const m = s.move;
  if (m) {
    const t = tick * DT;
    if (m.spin) {
      yaw += (m.spin.phase || 0) + m.spin.speed * t;
      if (m.spin.accel && t > 0) yaw += 0.5 * m.spin.accel * t * t;   // winds up as the round goes on
    }
    if (m.swing) roll += m.swing.amp * Math.sin((t / m.swing.period + (m.swing.phase || 0)) * TAU);
    if (m.slide) {
      const { by, period, phase = 0, dwell = 0.12 } = m.slide, k = pingPong(fract(t / period + phase), dwell);
      x += by[0] * k; y += by[1] * k; z += by[2] * k;
    }
    if (m.shot) {
      const { by, period, phase = 0, flight } = m.shot, age = fract(t / period + phase) * period;
      const k = clamp(age / flight, 0, 1);
      x += by[0] * k; y += by[1] * k; z += by[2] * k;
      if (age > flight || t < age) y -= 200;   // waiting in the barrel, as all are until the round is on
    }
    if (m.drop !== undefined && t > m.drop) {
      const fall = t - m.drop;
      y -= Math.min(DROP_DEPTH, 9 * fall * fall);
    }
  }
  const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  out[0] = cy * cr + sy * sp * sr; out[1] = -cy * sr + sy * sp * cr; out[2] = sy * cp;
  out[3] = cp * sr; out[4] = cp * cr; out[5] = -sp;
  out[6] = -sy * cr + cy * sp * sr; out[7] = sy * sr + cy * sp * cr; out[8] = cy * cp;
  const o = s.off;
  out[9] = x + out[0] * o[0] + out[1] * o[1] + out[2] * o[2];
  out[10] = y + out[3] * o[0] + out[4] * o[1] + out[5] * o[2];
  out[11] = z + out[6] * o[0] + out[7] * o[1] + out[8] * o[2];
  return out;
}

export function toLocal(p, x, y, z, out) {
  const dx = x - p[9], dy = y - p[10], dz = z - p[11];
  out[0] = p[0] * dx + p[3] * dy + p[6] * dz;
  out[1] = p[1] * dx + p[4] * dy + p[7] * dz;
  out[2] = p[2] * dx + p[5] * dy + p[8] * dz;
  return out;
}

export function toWorld(p, x, y, z, out) {
  out[0] = p[0] * x + p[1] * y + p[2] * z + p[9];
  out[1] = p[3] * x + p[4] * y + p[5] * z + p[10];
  out[2] = p[6] * x + p[7] * y + p[8] * z + p[11];
  return out;
}
