// Across slowly turning saucers, round the cups riding on them, to the line.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { SHAPE } from '../shapes.js';
import { TAU } from '../../engine/core/math.js';

export const info = {
  id: 'teacup-twirl', kind: KIND.RACE, limit: 90, slot: 1, gentle: true,
  mood: 'amber',
};

const RISE = 0.04;   // a saucer sits a little proud of the bridges that reach over its rim

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = { h: L.pick(1.3, 0.9, 0.7) };

  // cups ride the saucer round; none in the middle, where the sugar bowl stands still
  const saucer = (x, z, r, speed, cups, col) => {
    const spin = { speed: L.vary(speed), phase: L.rng() * 6 };
    L.disc(x, RISE, z, r, { h: 0.9, col: COL.porcelain, col2: col, move: { spin } });
    for (let i = 0; i < cups; i++) {
      const cup = L.solid(SHAPE.CYL, {
        x, y: RISE + 1.1, z, sx: 1.3, sy: 1.1, yaw: (i / cups) * TAU, off: [r * 0.58, 0, 0],
        noStand: true, hidden: true, move: { spin },
      });
      L.prop('mug', 0, -1.1, 0, { follow: cup.i, scale: 0.42, tint: i % 2 ? COL.coral : COL.teal, tint2: COL.porcelain });
    }
    const bowl = L.solid(SHAPE.CYL, { x, y: RISE + 0.9, z, sx: 1.5, sy: 0.9, noStand: true, style: STYLE.STRIPE, col: COL.porcelain, col2: col });
    L.prop('sugar', 0, 0.9, 0, { follow: bowl.i, scale: 0.6 });
  };
  const cups = L.pick(2, 3, 4);

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, rail);
  L.startGrid();
  L.node(-11, 0, 0, 4);

  // one big saucer
  L.deck(-12, -21.8, 9, { col: COL.cream, col2: COL.straw });
  saucer(0, -30, 9.5, 0.35 * dir, cups, COL.cobalt);
  L.deck(-38.2, -48, 9, { col: COL.cream, col2: COL.straw });
  L.node(-20, 0, 0, 3); L.node(-30, 0, [-5.5, 5.5], 1.5); L.node(-40, 0, 0, 3);

  // two, turning against each other
  L.deck(-48, -54, 28, { col: COL.mint, col2: COL.porcelain });
  L.rails(-48, -54, 28, rail);
  L.checkpoint(-48.5, -51);
  for (const x of [-7.5, 7.5]) {
    L.deck(-54, -60, 6, { x, col: COL.cream, col2: COL.straw });
    saucer(x, -66, 7, 0.4 * Math.sign(x) * dir, Math.max(1, cups - 1), x < 0 ? COL.coral : COL.teal);
    L.deck(-72, -78, 6, { x, col: COL.cream, col2: COL.straw });
  }
  L.node(-53, 0, [-7.5, 7.5], 2); L.node(-59, 0, [-7.5, 7.5], 1.5); L.node(-66, 0, [-10.5, -4.5, 4.5, 10.5], 0.8);
  L.node(-73, 0, [-7.5, 7.5], 1.5);

  L.deck(-78, -85, 26, { col: COL.mint, col2: COL.porcelain });
  L.rails(-78, -85, 26, rail);
  L.checkpoint(-78.5, -81);
  L.node(-79, 0, [-7.5, 7.5], 2); L.node(-84, 0, 0, 3);

  // the great saucer
  L.deck(-85, -88.2, 8, { col: COL.cream, col2: COL.straw });
  saucer(0, -98, 11, 0.3 * dir, cups + 1, COL.red);
  L.deck(-107.8, -112, 8, { col: COL.cream, col2: COL.straw });
  L.node(-88, 0, 0, 2.5); L.node(-98, 0, [-6.5, 6.5], 2); L.node(-108, 0, 0, 2.5);

  L.deck(-112, -136, 24, { col: COL.straw, col2: COL.porcelain });
  L.rails(-114, -136, 24, rail);
  L.finish(-121, 0, 20);
  L.node(-117, 0, 0, 7); L.node(-130, 0, 0, 7);
  return L.build();
}
