// A long brunch: round the plates in the rack, across a turning saucer, up on the toast, over the plank bridge under
// the ladles and between the sugar cubes to the line.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { saucer, toaster } from './pieces.js';

export const info = {
  id: 'sunday-brunch', kind: KIND.RACE, limit: 115, slot: 1, gentle: true,
  mood: 'amber',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7), top = 2.5;

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 10);

  // the plate rack, from one side and then the other
  L.deck(-12, -48, 24, { col: COL.sky, col2: COL.porcelain });
  L.rails(-12, -48, 24, { h: rail });
  const reach = L.pick(6.5, 8, 9);
  [-20, -30, -40].forEach((z, i) => {
    const side = (i % 2 ? 1 : -1) * dir;
    L.box(side * (12 - reach / 2), 2.6, z, reach, 0.5, { h: 2.6, noStand: true, style: STYLE.STRIPE, col: COL.porcelain, col2: COL.coral });
    L.node(z + 2, 0, (-side * reach) / 2, (24 - reach) / 2 - 1.5);
  });
  L.node(-47, 0, 0, 8);

  // one turning saucer, with bridges onto it and off it
  L.deck(-48, -56, 26, { col: COL.mint, col2: COL.porcelain });
  L.rails(-48, -56, 26, { h: rail });
  L.checkpoint(-48.5, -51);
  L.deck(-56, -61.8, 9, { col: COL.cream, col2: COL.straw });
  saucer(L, 0, -70, 9.5, 0.33 * dir, L.pick(2, 3, 4), COL.teal);
  L.deck(-78.2, -88, 9, { col: COL.cream, col2: COL.straw });
  L.node(-55, 0, 0, 3); L.node(-61, 0, 0, 3); L.node(-70, 0, [-5.5, 5.5], 1.5); L.node(-80, 0, 0, 3);

  // up on the toast
  L.deck(-88, -96, 28, { col: COL.mint, col2: COL.porcelain });
  L.rails(-88, -96, 28, { h: rail });
  L.checkpoint(-88.5, -91);
  L.node(-95, 0, 0, 10);
  toaster(L, -96, 0, rail);
  L.deck(-104, -112, 28, { top, col: COL.cream, col2: COL.porcelain });
  L.rails(-104, -112, 28, { top, h: rail });
  L.checkpoint(-104.5, -107, { top });

  // the plank bridge, with tall kerbs when it is easy so a ladle cannot knock you off
  const bw = L.pick(9, 6.5, 5), ladles = L.pick(2, 3, 3);
  L.deck(-112, -142, bw, { top, style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
  L.rails(-112, -142, bw, { top, h: rail });
  for (let i = 0; i < ladles; i++) {
    L.pendulum(0, top, -119 - (i * 16) / (ladles - 1), { amp: L.pick(0.75, 0.9, 0.95), period: 3.4 + i * 0.3, phase: L.rng() });
  }
  L.node(-108, top, 0, 8); L.node(-111, top, 0, bw / 2 - 1); L.node(-127, top, 0, bw / 2 - 1); L.node(-141, top, 0, bw / 2 - 1);

  L.deck(-142, -150, 26, { top, col: COL.cream, col2: COL.porcelain });
  L.checkpoint(-142.5, -146, { top });
  L.node(-149, top, 0, 8);

  // sugar cubes to weave between; some slide when it is hard
  L.deck(-150, -180, 26, { top, col: COL.porcelain, col2: COL.sky });
  L.rails(-150, -180, 26, { top, h: rail });
  [[-156, [-8, 0, 8]], [-164, [-4, 4]], [-172, [-8, 0, 8]]].forEach(([z, xs], row) => {
    for (const x of xs) {
      const slides = L.difficulty === 2 && row % 2 === 1;
      L.box(x * dir, top + 2.4, z, 2.4, 2.4, {
        h: 2.4, noStand: slides, style: STYLE.TILE, col: COL.porcelain, col2: COL.cream,
        move: slides ? { slide: { by: [-x * dir * 0.5, 0, 0], period: L.vary(4), phase: L.rng(), dwell: 0.2 } } : null,
      });
    }
    L.node(z, top, (xs.length === 3 ? [-4, 4, -11, 11] : [0, -8, 8]).map((x) => x * dir), 1);
  });

  L.deck(-180, -206, 24, { top, col: COL.straw, col2: COL.porcelain });
  L.rails(-180, -206, 24, { top, h: rail });
  L.finish(-190, top, 20);
  L.node(-186, top, 0, 8); L.node(-199, top, 0, 7);
  return L.build();
}
