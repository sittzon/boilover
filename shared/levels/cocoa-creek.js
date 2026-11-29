// Down a creek of hot cocoa: a slippery slide, marshmallows that lift you, jelly up to the high bank, bubbles, two
// turning saucers, and a long last slide to the line.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { lerp } from '../../engine/core/math.js';
import { jelly, pops, bubble, saucer, THROW } from './pieces.js';

export const info = {
  id: 'cocoa-creek', kind: KIND.RACE, limit: 115, slot: 2, gentle: true,
  mood: 'dusk',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7), strip = L.pick(24, 14, 8);
  const cocoa = { rail: L.pick(1.8, 1.4, 1.1), slip: true, style: STYLE.GLAZE, col: COL.wood, col2: COL.dark };
  // a slide walled in, with marshmallows to steer round when it is not easy
  const slide = (z0, y0, z1, y1, mallows) => {
    L.hill(0, 18, z0, y0, z1, y1, cocoa);
    for (const [x, z] of mallows) L.bumper(x * dir, lerp(y0, y1, (z0 - z) / (z0 - z1)) - 0.2, z, 0.85, COL.porcelain);
  };

  L.deck(15, -12, 30, { top: 6, col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { top: 6, h: rail });
  L.startGrid(12, 6);
  L.node(-11, 6, 0, 7);

  // the first slide
  slide(-12, 6, -44, 3, L.pick([], [[-4, -28]], [[-4, -24], [4, -34]]));
  L.node(-28, 4.5, 0, 5); L.node(-43, 3, 0, 5);

  // marshmallows popping up: stand on one and it lifts you
  L.deck(-44, -70, 24, { top: 3, col: COL.cream, col2: COL.porcelain });
  L.rails(-44, -70, 24, { top: 3, h: rail });
  L.checkpoint(-44.5, -48, { top: 3 });
  pops(L, -51, -67, 3, L.pick(3, 5, 6), dir, { col: COL.porcelain, col2: COL.cream });
  L.node(-52, 3, 0, 9); L.node(-66, 3, 0, 9); L.node(-69, 3, 0, strip / 2 - 1.2);

  // jelly up onto the high bank, where a spoon stirs
  jelly(L, -70, -74, 3, strip, THROW.UP);
  L.deck(-77, -100, 24, { top: 6, col: COL.porcelain, col2: COL.sky });
  L.rails(-77, -100, 24, { top: 6, h: rail });
  L.checkpoint(-80.5, -85, { top: 6 });
  L.sweeper(0, 6, -92, { arm: L.pick(6, 7, 7), double: true, speed: L.vary(1.1) * dir, phase: L.rng() * 6, col: COL.copper });
  L.node(-84, 6, 0, 9); L.node(-92, 6, [-9.5, 9.5], 1.5); L.node(-99, 6, 0, 8);

  // cocoa bubbles
  L.deck(-100, -130, 22, { top: 6, col: COL.cream, col2: COL.straw });
  L.rails(-100, -130, 22, { top: 6, h: rail });
  L.checkpoint(-100.5, -103, { top: 6 });
  const n = L.pick(3, 4, 5);
  for (let i = 0; i < n; i++) bubble(L, 6, -108 - (i * 16) / (n - 1), 16, { col: COL.wood, col2: COL.cream });
  L.node(-106, 6, 0, 8); L.node(-118, 6, 0, 8); L.node(-129, 6, 0, 5);

  // two saucers turning against each other on the high bank
  L.deck(-130, -136, 28, { top: 6, col: COL.mint, col2: COL.porcelain });
  L.rails(-130, -136, 28, { top: 6, h: rail });
  L.checkpoint(-130.5, -133, { top: 6 });
  for (const x of [-7.5, 7.5]) {
    L.deck(-136, -142, 6, { x, top: 6, col: COL.cream, col2: COL.straw });
    saucer(L, x, -148, 7, 0.4 * Math.sign(x) * dir, L.pick(1, 2, 3), x < 0 ? COL.coral : COL.teal, 6);
    L.deck(-154, -160, 6, { x, top: 6, col: COL.cream, col2: COL.straw });
  }
  L.deck(-160, -167, 26, { top: 6, col: COL.mint, col2: COL.porcelain });
  L.rails(-160, -167, 26, { top: 6, h: rail });
  L.checkpoint(-160.5, -163, { top: 6 });
  L.node(-135, 6, [-7.5, 7.5], 2); L.node(-141, 6, [-7.5, 7.5], 1.5); L.node(-148, 6, [-10.5, -4.5, 4.5, 10.5], 0.8);
  L.node(-155, 6, [-7.5, 7.5], 1.5); L.node(-161, 6, [-7.5, 7.5], 2); L.node(-166, 6, 0, 5);

  // the long last slide
  slide(-167, 6, -212, 0, L.pick([], [[-4, -182], [4, -197]], [[-4, -179], [4, -189], [-3, -199], [5, -207]]));
  L.node(-182, 4, 0, 5); L.node(-197, 2, 0, 5); L.node(-211, 0, 0, 5);

  L.deck(-212, -237, 24, { col: COL.straw, col2: COL.porcelain });
  L.rails(-212, -237, 24, { h: rail });
  L.finish(-222, 0, 20);
  L.node(-220, 0, 0, 8); L.node(-232, 0, 0, 7);
  return L.build();
}
