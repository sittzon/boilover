// The character controller. One step = one player, one tick, one input; the same on server and client.
import { PHYS as P, MODE, BTN, DT } from './config.js';
import { roundBody, resetBody } from './body.js';
import { surface } from './shapes.js';
import { toLocal, toWorld } from './motion.js';
import { clamp, wrapAngle } from '../engine/core/math.js';

export const IDLE = Object.freeze({ mx: 0, mz: 0, buttons: 0 });

const A = [0, 0, 0], HIT = [0, 0, 0, 0, 0, 0], NOW = [0, 0, 0], NEXT = [0, 0, 0];
// with falling off turned off: this far below your last firm footing, you are put back on it
export const NO_FALL = { drop: 3, ticks: 28 };
const SEG0 = P.radius, SEG1 = P.height - P.radius;   // the capsule's inner segment, above the feet
// contact results, reused
const ground = { solid: null, ny: 0, top: 0, nx: 0, nz: 0, vx: 0, vy: 0, vz: 0, px: 0, py: 0, pz: 0 };

export function quantizeInput(mx, mz, buttons) {
  const l = Math.sqrt(mx * mx + mz * mz), k = l > 1 ? 1 / l : 1;
  return { mx: Math.round(mx * k * 127) / 127, mz: Math.round(mz * k * 127) / 127, buttons: buttons & 3 };
}

// others: [x, y, z, ...] of nearby players (soft separation); id picks the respawn spot
export function step(b, input, tick, field, id = 0, others = null) {
  if (b.mode === MODE.GONE) return;
  if (b.mode === MODE.RESPAWN) return waitToRespawn(b, field.level, id);

  const live = tick >= 0, mx = live ? input.mx : 0, mz = live ? input.mz : 0, buttons = live ? input.buttons : 0;
  const pressed = buttons & ~b.held, wasGrounded = b.grounded;
  b.held = buttons;
  tickTimers(b, pressed, wasGrounded);

  const steerable = b.mode === MODE.NORMAL;
  if (wasGrounded) groundMove(b, steerable, mx, mz);
  else airMove(b, steerable ? 1 : b.mode === MODE.LAUNCH ? 0.25 : 0, mx, mz);
  if (b.mode !== MODE.STUN) {
    if (b.buffer && (b.grounded || b.coyote) && (b.mode === MODE.NORMAL || b.mode === MODE.BLAST)) jump(b);
    if ((pressed & BTN.BLAST) && b.charge >= P.chargeTicks) blast(b, mx, mz);
    else if (b.hopped && !(buttons & BTN.JUMP) && b.vy > 2) { b.vy *= P.jumpCut; b.hopped = 0; }
    if ((mx || mz) && (steerable || b.mode === MODE.LAUNCH)) {
      b.yaw += wrapAngle(Math.atan2(-mx, -mz) - b.yaw) * 0.25;
      b.yaw = wrapAngle(b.yaw);
    }
  }
  if (b.grounded) b.vy = 0;
  else b.vy = Math.max(-P.maxFall, b.vy - P.gravity * (b.mode === MODE.BLAST ? P.blastGravity : 1) * DT);

  if (others) separate(b, others);
  integrate(b, tick, field, !!b.grounded);
  advanceCheckpoint(b, field.level);
  const { level } = field;
  if (b.y < level.killY(b.z) || (level.noFall && b.mode !== MODE.LAUNCH && b.y < b.homeY - NO_FALL.drop)) fall(b, level);
  roundBody(b);
}

function tickTimers(b, pressed, grounded) {
  if (pressed & BTN.JUMP) b.buffer = P.bufferTicks;
  else if (b.buffer) b.buffer--;
  if (b.charge < P.chargeTicks) b.charge++;
  if (b.safe) b.safe--;
  if (grounded) b.coyote = P.coyoteTicks;
  else if (b.coyote) b.coyote--;
  if (!b.timer) return;
  if (--b.timer === 0 && (b.mode === MODE.BLAST || b.mode === MODE.STUN)) {
    if (b.mode === MODE.STUN) b.safe = P.safeTicks;
    b.mode = MODE.NORMAL;
  }
}

function approach(b, tx, tz, amount) {
  const dx = tx - b.vx, dz = tz - b.vz, d = Math.sqrt(dx * dx + dz * dz);
  if (d <= amount) { b.vx = tx; b.vz = tz; } else { b.vx += (dx / d) * amount; b.vz += (dz / d) * amount; }
}

function groundMove(b, steerable, mx, mz) {
  if (b.slip) {
    b.vx += b.slopeX * DT; b.vz += b.slopeZ * DT;
    if (steerable) { b.vx += mx * P.slipAccel * DT; b.vz += mz * P.slipAccel * DT; }
    const drag = 1 - P.slipDrag * DT;
    b.vx *= drag; b.vz *= drag;
    const v = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
    if (v > P.slipMax) { b.vx *= P.slipMax / v; b.vz *= P.slipMax / v; }
  } else if (steerable) {
    approach(b, mx * P.run, mz * P.run, (mx || mz ? P.accel : P.brake) * DT);
  } else {
    approach(b, 0, 0, (b.mode === MODE.BLAST ? 14 : 22) * DT);
  }
}

function airMove(b, control, mx, mz) {
  if (!control) return;
  const speed = Math.sqrt(b.vx * b.vx + b.vz * b.vz);
  if (!mx && !mz) { approach(b, 0, 0, P.airDrag * control * DT); return; }
  // above running speed (thrown, launched, off a slide) air control steers but does not brake
  const keep = speed > P.run && b.vx * mx + b.vz * mz > 0 ? speed : P.run;
  approach(b, mx * keep, mz * keep, P.airAccel * control * DT);
}

function leaveGround(b) {
  if (!b.grounded) return;
  b.vx += b.gx; b.vz += b.gz; b.vy += b.gy > 0 ? b.gy : 0;
  b.gx = b.gy = b.gz = 0;
  b.grounded = 0; b.slip = 0; b.support = -1;
}

function jump(b) {
  leaveGround(b);
  if (b.vy < 0) b.vy = 0;
  b.vy += P.jump;
  b.buffer = 0; b.coyote = 0; b.hopped = 1; b.mode = MODE.NORMAL; b.timer = 0;
}

function blast(b, mx, mz) {
  const l = Math.sqrt(mx * mx + mz * mz);
  const dx = l > 0.1 ? mx / l : -Math.sin(b.yaw), dz = l > 0.1 ? mz / l : -Math.cos(b.yaw);
  leaveGround(b);
  const along = Math.max(P.blastSpeed, b.vx * dx + b.vz * dz);
  b.vx = dx * along; b.vz = dz * along; b.vy = Math.max(b.vy, P.blastUp);
  b.yaw = Math.atan2(-dx, -dz);
  b.mode = MODE.BLAST; b.timer = P.blastTicks; b.charge = 0; b.hopped = 0; b.coyote = 0;
}

function separate(b, others) {
  let px = 0, pz = 0;
  const min = P.radius * 2;
  for (let i = 0; i < others.length; i += 3) {
    const dx = b.x - others[i], dy = b.y - others[i + 1], dz = b.z - others[i + 2], d2 = dx * dx + dz * dz;
    if (d2 >= min * min || d2 < 1e-6 || dy > P.height || dy < -P.height) continue;
    const d = Math.sqrt(d2), k = ((min - d) * P.push) / d;
    px += dx * k; pz += dz * k;
  }
  const l = Math.sqrt(px * px + pz * pz), k = l > P.pushMax ? P.pushMax / l : 1;
  b.x += px * k; b.z += pz * k;
}

function integrate(b, tick, field, wasGrounded) {
  const mx = (b.vx + b.gx) * DT, my = (b.vy + b.gy) * DT, mz = (b.vz + b.gz) * DT;
  const n = Math.max(1, Math.min(5, Math.ceil(Math.sqrt(mx * mx + my * my + mz * mz) / P.substep)));
  ground.solid = null; ground.ny = 0;
  for (let i = 0; i < n; i++) {
    b.x += mx / n; b.y += my / n; b.z += mz / n;
    collide(b, tick, field);
  }
  if (!ground.solid && wasGrounded && b.vy <= 0) {
    // still grounded over a crest or down a slope: reach for the floor, and go back if there is none
    const { x, y, z } = b;
    b.y -= P.snap;
    collide(b, tick, field);
    if (!ground.solid) { b.x = x; b.y = y; b.z = z; }
  }
  land(b, tick, field);
}

function collide(b, tick, field) {
  const list = field.around(b.x, b.z);
  for (let i = 0; i < list.length; i++) {
    const s = list[i], p = field.pose(s, tick);
    toLocal(p, b.x, b.y, b.z, A);
    const ux = p[3], uy = p[4], uz = p[5];   // world up in the solid's frame
    const [ax, ay, az] = A;
    let t = SEG0, d = 0;
    // closest point of the capsule's segment, by alternating projection
    for (let k = 0; k < 3; k++) {
      const qx = ax + ux * t, qy = ay + uy * t, qz = az + uz * t;
      d = surface(s, qx, qy, qz, HIT);
      if (d < 0 || k === 2 || d > P.height) break;
      const next = clamp((HIT[0] - ax) * ux + (HIT[1] - ay) * uy + (HIT[2] - az) * uz, SEG0, SEG1);
      if (Math.abs(next - t) < 1e-3) break;
      t = next;
    }
    if (d < P.radius) contact(b, s, p, d, tick, field);
  }
}

function contact(b, s, p, d, tick, field) {
  const lnx = HIT[3], lny = HIT[4], lnz = HIT[5];
  const nx = p[0] * lnx + p[1] * lny + p[2] * lnz;
  const ny = p[3] * lnx + p[4] * lny + p[5] * lnz;
  const nz = p[6] * lnx + p[7] * lny + p[8] * lnz;
  toWorld(p, HIT[0], HIT[1], HIT[2], NOW);

  let svx = 0, svy = 0, svz = 0;
  if (s.move) {
    toWorld(field.pose(s, tick + 1), HIT[0], HIT[1], HIT[2], NEXT);
    svx = (NEXT[0] - NOW[0]) / DT; svy = (NEXT[1] - NOW[1]) / DT; svz = (NEXT[2] - NOW[2]) / DT;
    if (svx * svx + svy * svy + svz * svz > 2500) svx = svy = svz = 0;   // a shot going back to its barrel
  }
  const depth = P.radius - d, standable = ny > P.groundNormal && !s.noStand;
  if (standable) {
    b.y += depth / ny;   // straight up, so standing on a slope does not creep down it
    if (b.vy > svy + 1.5 && !b.grounded) return;   // on the way up past an edge
    if (ny >= ground.ny) {
      Object.assign(ground, { solid: s, top: lny, nx, ny, nz, vx: svx, vy: svy, vz: svz, px: p[2], py: p[5], pz: p[8] });
    }
    return;
  }
  b.x += nx * depth; b.y += ny * depth; b.z += nz * depth;

  const closing = svx * nx + svy * ny + svz * nz;
  if (s.hit && tick >= 0 && (s.bumper || closing > 1.2)) { knock(b, s, nx, nz, svx, svz); return; }
  // take the velocity going into the surface out, against the surface's own
  const rel = (b.vx + b.gx - svx) * nx + (b.vy + b.gy - svy) * ny + (b.vz + b.gz - svz) * nz;
  if (rel < 0) {
    b.vx -= rel * nx; b.vz -= rel * nz;
    if (!b.grounded) b.vy -= rel * ny;
  }
}

function knock(b, s, nx, nz, svx, svz) {
  const l = Math.sqrt(nx * nx + nz * nz) || 1;
  leaveGround(b);
  b.vx = (nx / l) * s.hit + svx * 0.45;
  b.vz = (nz / l) * s.hit + svz * 0.45;
  b.vy = s.up;
  b.hopped = 0; b.coyote = 0;
  ground.solid = null; ground.ny = 0;
  if (!s.bumper && !b.safe) { b.mode = MODE.STUN; b.timer = P.stunTicks; }
}

function land(b, tick, field) {
  const s = ground.solid;
  if (!s) { leaveGround(b); return; }
  if (s.launch && tick >= 0) {
    b.grounded = 0; b.gx = b.gy = b.gz = 0; b.slip = 0; b.support = -1;
    [b.vx, b.vy, b.vz] = s.launch;
    b.mode = MODE.LAUNCH; b.timer = 0; b.hopped = 0; b.coyote = 0;
    b.yaw = Math.atan2(-b.vx, -b.vz);
    return;
  }
  let gx = ground.vx, gy = ground.vy, gz = ground.vz;
  if (s.belt) { gx += ground.px * s.belt; gy += ground.py * s.belt; gz += ground.pz * s.belt; }
  if (!b.grounded) {
    b.vx -= gx; b.vz -= gz;   // velocity is relative to the ground while on it
    if (b.mode === MODE.LAUNCH) b.mode = MODE.NORMAL;
    b.hopped = 0;
  }
  b.grounded = 1; b.vy = 0;
  b.gx = gx; b.gy = gy; b.gz = gz;
  b.slip = s.slip ? 1 : 0;
  b.slopeX = P.gravity * ground.ny * ground.nx;
  b.slopeZ = P.gravity * ground.ny * ground.nz;
  b.support = s.i;
  // firm footing: still, flat on its top face, and not too steep to stand on again
  if (!s.move && !s.launch && ground.top > 0.995 && ground.ny > 0.85) { b.homeX = b.x; b.homeY = b.y; b.homeZ = b.z; }
}

function advanceCheckpoint(b, level) {
  const next = level.checkpoints[b.cp + 1];
  if (next && b.grounded && b.z <= next.z) b.cp++;
}

function fall(b, level) {
  b.vx = b.vy = b.vz = b.gx = b.gy = b.gz = 0;
  b.grounded = 0; b.support = -1;
  b.mode = MODE.RESPAWN; b.timer = level.noFall ? NO_FALL.ticks : P.respawnTicks;
}

function waitToRespawn(b, level, id) {
  if (!level.respawns) return;   // in a survival round a fall is final (the server takes the player out)
  if (b.timer > 1) { b.timer--; return; }
  const { charge } = b;
  if (level.noFall) resetBody(b, b.homeX, b.homeY + 0.05, b.homeZ, b.yaw, b.cp);
  else {
    const cp = level.checkpoints[b.cp], [x, y, z] = cp.spots[id % cp.spots.length];
    resetBody(b, x, y, z, cp.yaw, b.cp);
  }
  b.charge = charge; b.safe = P.safeTicks;
  roundBody(b);
}
