// Soak up heat on whichever hobs are lit; get there first, hold them with your blast.
import { LevelBuilder, STYLE, COL, KIND, around, facing } from './builder.js';
import { mulberry32, TAU } from '../../engine/core/math.js';
import { seconds } from '../config.js';

export const info = {
  id: 'hot-plates', kind: KIND.SCORE, limit: 100, slot: 5,
  fillSpawns: true,
  mood: 'noon',
};

// target: in points of `every` ticks of heat; points travel as a byte, so at most 255
export const HOB = { lit: 4, period: seconds(7), warn: seconds(1.5), every: 10, target: 240 };

// the hobs lit during a spell: a different four each time, the same on every machine
export function litHobs(level, spell) {
  const n = level.burners.length, rng = mulberry32((level.seed + Math.imul(Math.max(0, spell) + 1, 2654435761)) >>> 0);
  const order = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order.slice(0, HOB.lit);
}
export const spellAt = (tick) => Math.max(0, Math.floor(tick / HOB.period));

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules);

  for (let i = 0; i < 8; i++) {
    L.ring(0, 0, 0, 10, 27, (i / 8) * TAU, ((i + 1) / 8) * TAU, {
      h: 1.6, col: i % 2 ? COL.porcelain : COL.cream, col2: i % 2 ? COL.mint : COL.straw,
    });
  }
  L.disc(0, 0, 0, 5.6, { h: 1.6, col: COL.teal, col2: COL.brass });
  for (const [x, z, a] of around(4, 7.8)) {
    L.box(x, 0, z, 5, 3.6, { yaw: -a, h: 0.8, style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
  }

  const hob = (x, top, z, r) => {
    L.disc(x, top, z, r, { h: top + 0.6, style: STYLE.HOB, col: COL.iron, col2: COL.hot, burner: L.burners.length });
    L.prop('burner', x, top, z, { scale: r });
    L.burners.push({ x, y: top, z, r });
  };
  hob(0, 0.35, 0, 3.4);
  for (const [x, z] of around(4, 18.5, TAU / 8)) hob(x, 1.0, z, 3.6);
  for (const [x, z] of around(4, 29.5)) {
    L.disc(x, 0, z, 5.2, { h: 1.4, col: COL.sky, col2: COL.porcelain });
    hob(x, 0.35, z, 3.2);
  }
  for (const [x, z] of around(4, 18.5)) {
    L.sweeper(x, 0, z, { arm: 3.2, double: true, speed: L.vary(1.5) * L.sign(), phase: L.rng() * 6, col: COL.teal });
  }
  for (const [x, z] of around(8, 12.5, TAU / 16)) L.bumper(x, 0, z, 0.6);

  // the first eight, for a final, stand alike to both rings of hobs
  for (const [n, r, turn] of [[8, 25.2, TAU / 16], [28, 22.6, TAU / 56], [28, 25.2, TAU / 56]]) {
    for (const [x, z] of around(n, r, turn)) L.spawns.push([x, 1.2, z, facing(x, z)]);
  }
  return L.build();
}
