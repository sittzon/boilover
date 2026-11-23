// Over the biscuit hills, along a plank bridge under slow ladles, and between sugar cubes to the line.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';

export const info = {
  id: 'biscuit-bridges', kind: KIND.RACE, limit: 90, slot: 0, gentle: true,
  mood: 'dawn',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.4, 1, 0.7), biscuit = { style: STYLE.TILE, col: COL.straw, col2: COL.wood };

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 10);

  // the first biscuit: up, across, down
  L.hill(0, 22, -12, 0, -24, 2.4, { rail, ...biscuit });
  L.deck(-24, -32, 22, { top: 2.4, ...biscuit });
  L.rails(-24, -32, 22, { top: 2.4, h: rail });
  L.hill(0, 22, -32, 2.4, -44, 0, { rail, ...biscuit });
  L.deck(-44, -50, 26, { col: COL.cream, col2: COL.porcelain });
  L.node(-18, 1.2, 0, 8); L.node(-28, 2.4, 0, 8); L.node(-38, 1.2, 0, 8);

  // the plank bridge, with tall kerbs when it is easy so a ladle cannot knock you off
  const bw = L.pick(9, 6.5, 5), ladles = L.pick(2, 3, 3);
  L.deck(-50, -82, bw, { style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
  L.rails(-50, -82, bw, { h: rail });
  for (let i = 0; i < ladles; i++) {
    L.pendulum(0, 0, -57 - (i * 18) / (ladles - 1), { amp: L.pick(0.75, 0.9, 0.95), period: 3.4 + i * 0.3, phase: L.rng() });
  }
  L.node(-49, 0, 0, bw / 2 - 1); L.node(-66, 0, 0, bw / 2 - 1); L.node(-81, 0, 0, bw / 2 - 1);

  L.deck(-82, -92, 26, { col: COL.cream, col2: COL.porcelain });
  L.checkpoint(-82.5, -86);
  L.node(-90, 0, 0, 8);

  // sugar cubes to weave between; some slide when it is hard
  L.deck(-92, -128, 26, { col: COL.porcelain, col2: COL.sky });
  L.rails(-92, -128, 26, { h: rail });
  const rows = [[-98, [-8, 0, 8]], [-106, [-4, 4]], [-114, [-8, 0, 8]], [-122, [-4, 4]]];
  rows.forEach(([z, xs], row) => {
    for (const x of xs) {
      const slides = L.difficulty === 2 && row % 2 === 1;
      L.box(x * dir, 2.4, z, 2.4, 2.4, {
        h: 2.4, noStand: slides, style: STYLE.TILE, col: COL.porcelain, col2: COL.cream,
        move: slides ? { slide: { by: [-x * dir * 0.5, 0, 0], period: L.vary(4), phase: L.rng(), dwell: 0.2 } } : null,
      });
    }
    const gaps = xs.length === 3 ? [-4, 4, -11, 11] : [0, -8, 8];
    L.node(z, 0, gaps.map((x) => x * dir), 1);
  });

  // up the last biscuit to the line
  L.hill(0, 22, -128, 0, -140, 2.4, { rail, ...biscuit });
  L.deck(-140, -165, 24, { top: 2.4, col: COL.straw, col2: COL.porcelain });
  L.rails(-140, -165, 24, { top: 2.4, h: rail });
  L.finish(-150, 2.4, 20);
  L.node(-134, 1.2, 0, 8); L.node(-146, 2.4, 0, 8); L.node(-158, 2.4, 0, 7);
  return L.build();
}
