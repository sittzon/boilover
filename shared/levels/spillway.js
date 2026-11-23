// Somebody spilled the tea: four glazed chutes, downhill all the way.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { lerp } from '../../engine/core/math.js';

export const info = {
  id: 'spillway', kind: KIND.RACE, limit: 100, slot: 2,
  mood: 'amber',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules);
  const glaze = { slip: true, style: STYLE.GLAZE };

  L.deck(15, -12, 30, { top: 40, col: COL.cream, col2: COL.straw });
  L.rails(15, -12, 30, { top: 40 });
  L.startGrid(12, 40);
  L.node(-11, 40, 0, 8);

  const chute = (x, w, z0, y0, z1, y1, col, col2) => {
    L.ramp(x, w, z0, y0, z1, y1, { ...glaze, col, col2 });
    for (const s of [-1, 1]) {
      L.ramp(x + s * (w / 2 + 0.2), 0.6, z0, y0 + 1.1, z1, y1 + 1.1, { h: 1.8, style: STYLE.BRASS, col: COL.brass });
    }
    return (z) => lerp(y0, y1, (z0 - z) / (z0 - z1));
  };
  const dir = L.sign();

  // one: a pachinko of posts
  let y = chute(0, 24, -12, 40, -64, 26, COL.sky, COL.porcelain);
  for (const [x, z] of [[-6, -26], [3, -30], [8, -38], [-2, -41], [-9, -45], [5, -50], [-4, -55], [10, -58]]) {
    L.bumper(x * dir, y(z) - 0.2, z, 0.9);
  }
  L.node(-30, y(-30), 0, 9); L.node(-50, y(-50), 0, 9); L.node(-63, y(-63), 0, 9);
  L.deck(-64, -72, 24, { top: 26, col: COL.porcelain, col2: COL.mint });
  L.checkpoint(-64.5, -68, { top: 26 });
  L.node(-71, 26, 0, 9);

  // two: sliding gates
  y = chute(0, 24, -75, 24.5, -127, 10.5, COL.mint, COL.teal);
  for (let i = 0; i < 4; i++) {
    const z = -87 - i * 11, side = (i % 2 ? 1 : -1) * dir;
    L.box(side * 7.5, y(z) + 1.5, z, 9, 0.9, {
      h: 2.4, hit: 7, up: 4, noStand: true, style: STYLE.STRIPE, col: COL.red,
      move: { slide: { by: [-side * 15, 0, 0], period: L.vary(4.8), phase: L.rng(), dwell: 0.05 } },
    });
  }
  L.node(-92, y(-92), 0, 8); L.node(-110, y(-110), 0, 8); L.node(-126, y(-126), 0, 8);
  L.deck(-127, -135, 24, { top: 10.5, col: COL.porcelain, col2: COL.sky });
  L.checkpoint(-127.5, -131, { top: 10.5 });
  L.node(-134, 10.5, [-7, 7], 2);

  // three: split chutes, kickers in each
  for (const x of [-7, 7]) {
    y = chute(x, 10.5, -138, 9, -194, -6.5, x < 0 ? COL.coral : COL.straw, COL.porcelain);
    for (let i = 0; i < 4; i++) {
      const z = -149 - i * 12;
      L.bumper(x + (i % 2 ? 2.4 : -2.4) * dir, y(z) - 0.2, z, 0.85, COL.teal);
    }
  }
  L.node(-160, y(-160), [-7, 7], 3); L.node(-180, y(-180), [-7, 7], 3); L.node(-193, y(-193), [-7, 7], 2.5);
  L.deck(-194, -203, 25, { top: -6.5, col: COL.cream, col2: COL.coral });
  L.checkpoint(-194.5, -198, { top: -6.5 });
  L.node(-202, -6.5, 0, 8);

  // four: paddles
  y = chute(0, 24, -206, -8, -254, -20, COL.cobalt, COL.sky);
  for (const [x, z] of [[-6, -216], [6, -222], [0, -232], [-7, -243], [7, -245]]) {
    L.solid(0, {
      x: x * dir, y: y(z) + 0.5, z, sx: 2.6, sy: 0.55, sz: 0.3, hit: 8, up: 3.5, noStand: true,
      style: STYLE.STRIPE, col: COL.brass, col2: COL.iron,
      move: { spin: { speed: L.vary(2.1) * L.sign(), phase: L.rng() * 6 } },
    });
  }
  L.node(-226, y(-226), 0, 9); L.node(-253, y(-253), 0, 9);

  L.deck(-254, -285, 26, { top: -20, col: COL.straw, col2: COL.porcelain });
  L.rails(-256, -285, 26, { top: -20 });
  L.finish(-264, -20, 22);
  L.node(-268, -20, 0, 8); L.node(-280, -20, 0, 8);
  return L.build();
}
