// The gentle courses' building blocks, shared so a new course can reuse a piece the bots and the children already
// manage. Each takes the course's LevelBuilder first and draws from its rng in a fixed order.
import { STYLE, COL } from './builder.js';
import { SHAPE } from '../shapes.js';
import { TAU } from '../../engine/core/math.js';

// Jelly throws: far enough to land even pushing only half forward, which is how a thumb on a phone often pushes.
// OVER clears a 3 m gap to a deck at the same height; UP lands on one 3 m higher.
export const THROW = { OVER: [0, 12.5, -12], UP: [0, 15.5, -11] };

// a strip of jelly from z0 to z1 that throws you on; w wide, with nothing either side
export function jelly(L, z0, z1, top, w, launch) {
  L.deck(z0, z1, w, { top, h: 0.9, launch, style: STYLE.RUBBER, col: COL.coral, col2: COL.straw });
  for (const s of [-1, 1]) L.prop('pennant', s * (w / 2 + 0.6), top, (z0 + z1) / 2, { scale: 0.9, tint: COL.coral });
}

// a slowly turning saucer with cups riding round it; none in the middle, where the sugar bowl stands still
export const SAUCER_RISE = 0.04;   // a saucer sits a little proud of the bridges that reach over its rim
export function saucer(L, x, z, r, speed, cups, col, top = 0) {
  const spin = { speed: L.vary(speed), phase: L.rng() * 6 }, y = top + SAUCER_RISE;
  L.disc(x, y, z, r, { h: 0.9, col: COL.porcelain, col2: col, move: { spin } });
  for (let i = 0; i < cups; i++) {
    const cup = L.solid(SHAPE.CYL, {
      x, y: y + 1.1, z, sx: 1.3, sy: 1.1, yaw: (i / cups) * TAU, off: [r * 0.58, 0, 0],
      noStand: true, hidden: true, move: { spin },
    });
    L.prop('mug', 0, -1.1, 0, { follow: cup.i, scale: 0.42, tint: i % 2 ? COL.coral : COL.teal, tint2: COL.porcelain });
  }
  const bowl = L.solid(SHAPE.CYL, { x, y: y + 0.9, z, sx: 1.5, sy: 0.9, noStand: true, style: STYLE.STRIPE, col: COL.porcelain, col2: col });
  L.prop('sugar', 0, 0.9, 0, { follow: bowl.i, scale: 0.6 });
}

// A toaster's worth of lifts from base up 2.5 over 8 m from z0, and a slope either side for the patient.
// The deck after it starts at z0 - 8, base + 2.5 high.
export const TOAST_SLICES = [-7.5, -2.5, 2.5, 7.5];
export function toaster(L, z0, base, rail) {
  const z1 = z0 - 8, rise = 2.5;
  TOAST_SLICES.forEach((x) => {
    L.box(x, base, (z0 + z1) / 2, 4.9, 8, {
      h: rise + 0.9, style: STYLE.TILE, col: COL.straw, col2: COL.wood,
      move: { slide: { by: [0, rise, 0], period: L.vary(L.pick(5, 4.5, 4), 0.1), phase: L.rng(), dwell: L.pick(0.3, 0.25, 0.18) } },
    });
  });
  for (const s of [-1, 1]) L.hill(s * 11.8, 2.6, z0, base, z1, base + rise, { rail, col: COL.copper, col2: COL.brass, style: STYLE.COPPER });
  L.node(z0 - 0.5, base, [...TOAST_SLICES, -11.8, 11.8], 0.5);
  L.node(z1 + 0.5, base + rise, [...TOAST_SLICES, -11.8, 11.8], 0.5);
}

// n blocks popping out of the floor between z0 and z1: stand on one and it lifts you
export function pops(L, z0, z1, top, n, dir, o = {}) {
  const { col = COL.straw, col2 = COL.wood } = o;
  for (let i = 0; i < n; i++) {
    const x = ((i % 3) - 1) * 7 * dir + (L.rng() - 0.5) * 2, z = z0 - ((i + 0.5) / n) * (z0 - z1);
    L.box(x, top - 0.1, z, 3, 2, {
      h: 2, style: STYLE.TILE, col, col2,
      move: { slide: { by: [0, 1.7, 0], period: L.vary(4.5), phase: L.rng(), dwell: 0.25 } },
    });
  }
}

// a soap bubble drifting across span metres: it bounces you, never knocks you down
export function bubble(L, top, z, span, o = {}) {
  const { col = COL.sky, col2 = COL.porcelain } = o, side = L.sign();
  L.ball(side * span / 2, top + 1.5, z, 1.5, {
    bumper: true, hit: 7, up: 3.5, style: STYLE.GLAZE, col, col2,
    move: { slide: { by: [-side * span, 0, 0], period: L.vary(6, 0.15), phase: L.rng(), dwell: 0.1 } },
  });
}

// a wobbly block of jelly going side to side across the deck, from side * 6 to the other side
export function wobbler(L, side, top, z, col) {
  L.box(side * 6, top + 1.7, z, 3, 2, {
    h: 1.7, hit: 6, up: 3, noStand: true, style: STYLE.RUBBER, col,
    move: { slide: { by: [-side * 12, 0, 0], period: L.vary(4.4, 0.1), phase: L.rng(), dwell: 0.22 } },
  });
}
