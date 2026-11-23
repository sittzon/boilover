// Island to island on strips of jelly: step on and it throws you across. Wobbly jelly blocks and a slow spoon between.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';

export const info = {
  id: 'jelly-jump', kind: KIND.RACE, limit: 80, slot: 0, gentle: true,
  mood: 'noon',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = { h: L.pick(1.3, 0.9, 0.7) }, strip = L.pick(24, 14, 8);

  // jelly the width of the deck when easy; narrower, with nothing either side, when not
  const jelly = (z0, z1, top, launch) => {
    L.deck(z0, z1, strip, { top, h: 0.9, launch, style: STYLE.RUBBER, col: COL.coral, col2: COL.straw });
    for (const s of [-1, 1]) L.prop('pennant', s * (strip / 2 + 0.6), top, (z0 + z1) / 2, { scale: 0.9, tint: COL.coral });
  };
  // thrown far enough to land even pushing only half forward, which is how a thumb on a phone often pushes
  const over = [0, 12.5, -12], up = [0, 15.5, -11];

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, rail);
  L.startGrid();
  L.node(-11, 0, 0, 11);

  // a warm-up round soft jelly bumpers
  L.deck(-12, -34, 24, { col: COL.cream, col2: COL.straw });
  L.rails(-12, -34, 24, rail);
  const bumps = L.pick([[-6, -20], [6, -24], [0, -29]], [[-6, -19], [6, -22], [0, -26], [-7, -30], [7, -31]],
    [[-6, -18], [6, -20], [0, -23], [-8, -26], [8, -27], [-3, -30], [3, -31]]);
  for (const [x, z] of bumps) L.bumper(x * dir, 0, z, 0.9, COL.mint);
  L.node(-22, 0, 0, 9); L.node(-33, 0, 0, strip / 2 - 1.2);

  // over the first gap
  jelly(-34, -38, 0, over);
  L.deck(-41, -64, 22, { col: COL.sky, col2: COL.porcelain });
  L.rails(-44, -64, 22, rail);
  L.checkpoint(-41.5, -47);
  // wobbly blocks of jelly going side to side
  const blocks = L.pick(2, 3, 4);
  for (let i = 0; i < blocks; i++) {
    const z = -51 - (i * 10) / Math.max(1, blocks - 1), side = (i % 2 ? 1 : -1) * dir;
    L.box(side * 6, 1.7, z, 3, 2, {
      h: 1.7, hit: 6, up: 3, noStand: true, style: STYLE.RUBBER, col: i % 2 ? COL.mint : COL.coral,
      move: { slide: { by: [-side * 12, 0, 0], period: L.vary(4.4, 0.1), phase: L.rng(), dwell: 0.22 } },
    });
  }
  L.node(-47, 0, 0, 8); L.node(-57, 0, 0, 8); L.node(-63, 0, 0, strip / 2 - 1.2);

  // up onto the high deck
  jelly(-64, -68, 0, up);
  L.deck(-71, -102, 24, { top: 3, col: COL.porcelain, col2: COL.sky });
  L.rails(-71, -102, 24, { top: 3, ...rail });
  L.checkpoint(-74.5, -79, { top: 3 });
  L.sweeper(0, 3, -89, { arm: 7, double: true, speed: L.vary(1.1) * dir, phase: L.rng() * 6, col: COL.teal });
  if (L.difficulty > 0) {
    for (const x of [-7, 7]) L.sweeper(x, 3, -97, { arm: 4.6, speed: L.vary(1.6) * Math.sign(x) * dir, phase: L.rng() * 6 });
  }
  L.node(-78, 3, 0, 9); L.node(-89, 3, [-10, 10], 1.2); L.node(-101, 3, 0, strip / 2 - 1.2);

  // the last jelly, to the line
  jelly(-102, -106, 3, over);
  L.deck(-109, -140, 24, { top: 3, col: COL.straw, col2: COL.porcelain });
  L.rails(-112, -140, 24, { top: 3, ...rail });
  for (const [x, z] of L.pick([[-5, -120]], [[-5, -119], [5, -121]], [[-6, -118], [6, -120], [0, -122]])) L.bumper(x * dir, 3, z, 0.8);
  L.finish(-127, 3, 20);
  L.node(-115, 3, 0, 8); L.node(-124, 3, 0, 8); L.node(-134, 3, 0, 7);
  return L.build();
}
