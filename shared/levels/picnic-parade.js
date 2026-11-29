// A long picnic: through the sprinkles, up the hamper, over the jelly, past the wobbly jellies and the bubbles,
// down again and on the belts to the line.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { jelly, wobbler, bubble, THROW } from './pieces.js';

export const info = {
  id: 'picnic-parade', kind: KIND.RACE, limit: 110, slot: 0, gentle: true,
  mood: 'noon',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7), strip = L.pick(24, 14, 8), top = 2.5;
  const hamper = { rail, style: STYLE.WOOD, col: COL.wood, col2: COL.dark };

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 11);

  // the sprinkle meadow: soft bumpers to walk round
  L.deck(-12, -40, 26, { col: COL.mint, col2: COL.porcelain });
  L.rails(-12, -40, 26, { h: rail });
  const sprinkles = L.pick([[-6, -21], [6, -27], [0, -33]], [[-6, -20], [6, -24], [0, -28], [-7, -33], [7, -35]],
    [[-6, -19], [6, -22], [0, -25], [-8, -28], [8, -30], [-3, -33], [3, -36]]);
  sprinkles.forEach(([x, z], i) => L.bumper(x * dir, 0, z, 0.85, [COL.coral, COL.cobalt, COL.straw][i % 3]));
  L.node(-24, 0, 0, 9); L.node(-39, 0, 0, 8);

  // up onto the hamper lid, where a spoon turns slowly
  L.hill(0, 22, -40, 0, -52, top, hamper);
  L.deck(-52, -82, 24, { top, col: COL.cream, col2: COL.red });
  L.rails(-52, -82, 24, { top, h: rail });
  L.checkpoint(-52.5, -56, { top });
  L.sweeper(0, top, -68, { arm: L.pick(6, 7, 7), double: true, speed: L.vary(1.1) * dir, phase: L.rng() * 6, col: COL.teal });
  L.node(-46, top / 2, 0, 8); L.node(-59, top, 0, 9); L.node(-68, top, [-9.5, 9.5], 1.5); L.node(-81, top, 0, strip / 2 - 1.2);

  // over the gap on the jelly, and between the wobbly jellies
  jelly(L, -82, -86, top, strip, THROW.OVER);
  L.deck(-89, -114, 22, { top, col: COL.sky, col2: COL.porcelain });
  L.rails(-92, -114, 22, { top, h: rail });
  L.checkpoint(-89.5, -95, { top });
  const blocks = L.pick(2, 3, 4);
  for (let i = 0; i < blocks; i++) {
    wobbler(L, (i % 2 ? 1 : -1) * dir, top, -100 - (i * 10) / Math.max(1, blocks - 1), i % 2 ? COL.mint : COL.coral);
  }
  L.node(-95, top, 0, 8); L.node(-105, top, 0, 8); L.node(-113, top, 0, 8);

  // the lemonade bubbles
  L.deck(-114, -150, 22, { top, col: COL.straw, col2: COL.porcelain });
  L.rails(-114, -150, 22, { top, h: rail });
  L.checkpoint(-114.5, -118, { top });
  const n = L.pick(3, 5, 6);
  for (let i = 0; i < n; i++) bubble(L, top, -123 - (i * 22) / (n - 1), 18, { col: COL.straw });
  L.node(-120, top, 0, 8); L.node(-135, top, 0, 8); L.node(-149, top, 0, 8);

  // down off the hamper and onto the belts, which carry you on
  L.hill(0, 22, -150, top, -162, 0, hamper);
  L.deck(-162, -168, 26, { col: COL.mint, col2: COL.porcelain });
  L.checkpoint(-162.5, -165);
  for (const x of [-8, 0, 8]) L.deck(-168, -194, 7.7, { x, style: STYLE.BELT, belt: -2.6, col: COL.iron, col2: COL.brass });
  L.rails(-168, -194, 24, { h: rail });
  if (L.difficulty > 0) L.sweeper(0, 0, -181, { arm: 7, double: true, speed: L.vary(1.2) * dir, phase: L.rng() * 6 });
  L.node(-156, top / 2, 0, 8); L.node(-167, 0, [-8, 0, 8], 2.5); L.node(-181, 0, [-8, 0, 8], 2.5); L.node(-193, 0, [-8, 0, 8], 2.5);

  L.deck(-194, -222, 26, { col: COL.straw, col2: COL.porcelain });
  L.rails(-194, -222, 26, { h: rail });
  L.finish(-202, 0, 20);
  L.node(-200, 0, 0, 8); L.node(-214, 0, 0, 7);
  return L.build();
}
