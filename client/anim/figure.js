// Turns where a kettle is and how it moves into the numbers the kettle shader poses it with.
import { MODE, PHYS } from '../../shared/config.js';
import { clamp, wrapAngle } from '../../engine/core/math.js';

const STRIDE = 2.1;   // radians of gait per metre
const GIGGLE_EVERY = 6.5;   // seconds, give or take, between giggles while standing about
const GIGGLE_SECONDS = 1.3;
const EMOTE_SECONDS = [1.1, 1.0, 1.0, 1.4];
export const EMOTE = { WHISTLE: 0, HOP: 1, TWIRL: 2, WAVE: 3 };

export function createFigure(id, look) {
  return {
    id, look, shown: false, x: 0, y: 0, z: 0, yaw: 0, scale: 1,
    phase: id * 1.7, run: 0, air: 0, squash: 1, squashV: 0, pitch: 0, roll: 0, blink: 0, flail: 0,
    pressure: 1, rattle: 0, wave: 0, fade: 0, joy: 0,
    lastMode: MODE.NORMAL, lastGrounded: true, lastYaw: 0, blinkIn: 1 + ((id * 0.73) % 3), giggle: (id * 2.39) % GIGGLE_EVERY, emote: -1, emoteT: 0, fallV: 0,
  };
}

export function startEmote(f, n) {
  f.emote = n;
  f.emoteT = 0;
}

// src: x y z vx vy vz yaw mode grounded [slip charge cheer]. Returns what just happened, or ''.
export function animate(f, src, dt) {
  const { mode, grounded } = src;
  let event = '';
  if (mode !== f.lastMode) {
    if (mode === MODE.BLAST) event = 'blast';
    else if (mode === MODE.STUN) event = 'stun';
    else if (mode === MODE.LAUNCH) event = 'launch';
  }
  if (!event && grounded !== f.lastGrounded) {
    if (!grounded && src.vy > 3 && mode === MODE.NORMAL) event = 'jump';
    else if (grounded && f.fallV < -3.5) event = 'land';
  }
  if (event === 'jump' || event === 'launch') f.squashV = 3.2;
  else if (event === 'land') f.squashV = Math.max(-4.5, f.fallV * 0.28);
  else if (event === 'blast') f.squashV = 2;
  else if (event === 'stun') f.squashV = -3.5;
  f.fallV = grounded ? 0 : src.vy;
  f.lastMode = mode;
  f.lastGrounded = grounded;

  f.x = src.x; f.y = src.y; f.z = src.z;
  const speed = Math.sqrt(src.vx * src.vx + src.vz * src.vz), ease = 1 - Math.exp(-dt * 14);
  const gaitSpeed = src.slip ? 0 : speed;
  const run = grounded && mode === MODE.NORMAL ? clamp(gaitSpeed / PHYS.run, 0, 1) : 0;
  f.phase = (f.phase + dt * Math.min(gaitSpeed, 11) * STRIDE) % (Math.PI * 2 * 1000);
  f.run += (run - f.run) * ease;
  f.air += ((grounded ? 0 : 1) - f.air) * ease;

  f.squashV += ((1 - f.squash) * 170 - f.squashV * 15) * Math.min(dt, 1 / 30);
  f.squash = clamp(f.squash + f.squashV * Math.min(dt, 1 / 30), 0.62, 1.35);

  const turn = wrapAngle(src.yaw - f.lastYaw) / Math.max(dt, 1 / 240);
  f.lastYaw = src.yaw;
  f.yaw = src.yaw;
  let pitch = -0.13 * f.run, roll = clamp(turn * 0.035, -0.3, 0.3) * f.run;
  if (mode === MODE.BLAST) pitch = grounded ? -0.75 : -0.55;       // diving in, face still showing
  else if (mode === MODE.STUN) { pitch = 0.75; roll = Math.sin(f.phase + src.y * 2) * 0.6; }
  else if (src.slip && grounded) { pitch = 0.32; roll = clamp(turn * 0.05, -0.35, 0.35); }   // sliding on its back foot
  else if (!grounded) pitch = clamp(-src.vy * 0.018, -0.2, 0.3);
  f.pitch += (pitch - f.pitch) * ease;
  f.roll += (roll - f.roll) * ease;
  f.flail += ((mode === MODE.STUN || (!grounded && src.vy < -14) ? 1 : 0) - f.flail) * ease;

  f.blinkIn -= dt;
  if (f.blinkIn < 0) f.blinkIn = 1.6 + ((f.phase * 7.3) % 2.4);
  f.blink = mode !== MODE.STUN && f.blinkIn < 0.12 ? 1 : 0;   // knocked over is wide-eyed, never squinting
  // each their own: some giggle often, and every fourth laughs all the way down the course
  const every = GIGGLE_EVERY * (0.55 + (f.id % 5) * 0.14);
  f.giggle = (f.giggle + dt) % every;
  const giggling = grounded && ((f.run < 0.3 && f.giggle < GIGGLE_SECONDS) || (f.id % 4 === 0 && f.run > 0.6));
  const delighted = mode !== MODE.STUN
    && (giggling || src.cheer || f.emote >= 0 || mode === MODE.BLAST || mode === MODE.LAUNCH || (!grounded && src.vy > 2) || (src.slip && grounded));
  f.joy += ((delighted ? 1 : 0) - f.joy) * Math.min(1, dt * 11);
  f.pressure = src.charge === undefined ? (mode === MODE.BLAST ? 0 : 1) : src.charge / PHYS.chargeTicks;
  f.rattle += ((mode === MODE.BLAST ? 1 : f.pressure >= 1 ? 0.04 : 0) - f.rattle) * ease;
  applyEmote(f, dt);
  return event;
}

function applyEmote(f, dt) {
  f.wave = 0;
  if (f.emote < 0) return;
  f.emoteT += dt;
  const u = f.emoteT / EMOTE_SECONDS[f.emote];
  if (u >= 1) { f.emote = -1; return; }
  const arc = Math.sin(u * Math.PI);
  if (f.emote === EMOTE.WHISTLE) f.rattle = 1;
  else if (f.emote === EMOTE.HOP) { f.y += arc * 0.75; f.air = Math.max(f.air, arc); }
  else if (f.emote === EMOTE.TWIRL) f.yaw += u * u * (3 - 2 * u) * Math.PI * 4;
  else f.wave = Math.min(1, arc * 3);
}
