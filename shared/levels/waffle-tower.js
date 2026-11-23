// Up a stack of waffles by gentle ramps, round the spatulas, then down the syrup slide to the line.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';

export const info = {
  id: 'waffle-tower', kind: KIND.RACE, limit: 90, slot: 1, gentle: true,
  mood: 'dusk',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7), waffle = { style: STYLE.TILE, col: COL.straw, col2: COL.wood };
  const ramp = { rail, style: STYLE.WOOD, col: COL.wood, col2: COL.dark };

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 6);

  // the first waffle, and blueberries rolling nowhere
  L.hill(0, 16, -12, 0, -26, 2.5, ramp);
  L.deck(-26, -44, 24, { top: 2.5, ...waffle });
  L.rails(-26, -44, 24, { top: 2.5, h: rail });
  for (const [x, z] of L.pick([[-5, -34], [5, -37]], [[-6, -32], [5, -35], [-2, -39]], [[-7, -31], [6, -33], [-3, -37], [3, -41]])) {
    L.bumper(x * dir, 2.5, z, 0.85, COL.cobalt);
  }
  if (L.difficulty === 2) L.sweeper(0, 2.5, -35, { arm: 6, double: true, speed: L.vary(1.4) * dir, phase: L.rng() * 6 });
  L.node(-19, 1.25, 0, 5); L.node(-28, 2.5, 0, 6); L.node(-36, 2.5, 0, 9); L.node(-43, 2.5, 0, 5);

  // the second, with a spatula turning on it
  L.hill(0, 14, -44, 2.5, -58, 5, ramp);
  L.deck(-58, -76, 24, { top: 5, ...waffle, col: COL.cream });
  L.rails(-58, -76, 24, { top: 5, h: rail });
  L.checkpoint(-58.5, -62, { top: 5 });
  L.sweeper(0, 5, -68, { arm: L.pick(6, 7, 7), double: true, speed: L.vary(1.2) * dir, phase: L.rng() * 6, col: COL.teal });
  L.node(-51, 3.75, 0, 5); L.node(-61, 5, 0, 8); L.node(-68, 5, [-9.5, 9.5], 1.5); L.node(-75, 5, 0, 5);

  // the top one
  L.hill(0, 14, -76, 5, -90, 7.5, ramp);
  L.deck(-90, -100, 24, { top: 7.5, ...waffle });
  L.rails(-90, -100, 24, { top: 7.5, h: rail });
  L.checkpoint(-90.5, -94, { top: 7.5 });
  L.prop('pennant', -10, 7.5, -97, { scale: 1.2, tint: COL.red });
  L.prop('pennant', 10, 7.5, -97, { scale: 1.2, tint: COL.red });
  L.node(-83, 6.25, 0, 5); L.node(-93, 7.5, 0, 7); L.node(-99, 7.5, 0, 6);

  // down the syrup: slippery, walled in, and blueberries to steer round when it is not easy
  L.hill(0, 16, -100, 7.5, -150, 0, { rail: L.pick(1.8, 1.4, 1.1), slip: true, style: STYLE.GLAZE, col: COL.brass, col2: COL.copper });
  const berries = L.pick([], [[-4, -115], [4, -130]], [[-4, -112], [4, -122], [-3, -134], [5, -142]]);
  for (const [x, z] of berries) L.bumper(x * dir, 7.5 - ((-100 - z) / 50) * 7.5 - 0.2, z, 0.85, COL.cobalt);
  L.node(-115, 5.25, 0, 5); L.node(-135, 2.25, 0, 5); L.node(-149, 0, 0, 5);

  L.deck(-150, -175, 24, { col: COL.straw, col2: COL.porcelain });
  L.rails(-150, -175, 24, { h: rail });
  L.finish(-160, 0, 20);
  L.node(-158, 0, 0, 8); L.node(-170, 0, 0, 7);
  return L.build();
}
