// Washing-up day: round the plates in the rack, through soap bubbles that bounce you about, up the draining board.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';

export const info = {
  id: 'bubble-wash', kind: KIND.RACE, limit: 90, slot: 2, gentle: true,
  mood: 'noon',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7);

  // a soap bubble drifting across: it bounces you, never knocks you down
  const bubble = (top, z, span) => {
    const side = L.sign();
    L.ball(side * span / 2, top + 1.5, z, 1.5, {
      bumper: true, hit: 7, up: 3.5, style: STYLE.GLAZE, col: COL.sky, col2: COL.porcelain,
      move: { slide: { by: [-side * span, 0, 0], period: L.vary(6, 0.15), phase: L.rng(), dwell: 0.1 } },
    });
  };

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 10);

  // the plate rack: plates on edge, from one side and then the other
  L.deck(-12, -56, 24, { col: COL.sky, col2: COL.porcelain });
  L.rails(-12, -56, 24, { h: rail });
  const reach = L.pick(6.5, 8, 9);
  [-20, -30, -40, -50].forEach((z, i) => {
    const side = (i % 2 ? 1 : -1) * dir;
    L.box(side * (12 - reach / 2), 2.6, z, reach, 0.5, { h: 2.6, noStand: true, style: STYLE.STRIPE, col: COL.porcelain, col2: COL.cobalt });
    L.node(z + 2, 0, (-side * reach) / 2, (24 - reach) / 2 - 1.5);
  });

  // the bubbles
  L.deck(-56, -96, 22, { col: COL.mint, col2: COL.porcelain });
  L.rails(-56, -96, 22, { h: rail });
  L.checkpoint(-56.5, -60);
  const n = L.pick(3, 5, 6);
  for (let i = 0; i < n; i++) bubble(0, -65 - (i * 26) / (n - 1), 18);
  L.node(-60, 0, 0, 8); L.node(-78, 0, 0, 8); L.node(-95, 0, 0, 8);

  // up the draining board
  L.hill(0, 20, -96, 0, -108, 3, { rail, style: STYLE.BRASS, col: COL.porcelain, col2: COL.sky });
  L.deck(-108, -140, 24, { top: 3, col: COL.porcelain, col2: COL.sky });
  L.rails(-108, -140, 24, { top: 3, h: rail });
  L.checkpoint(-108.5, -112, { top: 3 });
  L.sweeper(0, 3, -118, { arm: 6.5, double: true, speed: L.vary(1) * dir, phase: L.rng() * 6, col: COL.cobalt });
  for (let i = 0; i < L.pick(1, 2, 3); i++) bubble(3, -125 - i * 4, 16);
  L.finish(-131, 3, 20);
  L.node(-102, 1.5, 0, 8); L.node(-112, 3, 0, 8); L.node(-118, 3, [-9.5, 9.5], 1.5); L.node(-126, 3, 0, 8);
  L.node(-136, 3, 0, 7);
  return L.build();
}
