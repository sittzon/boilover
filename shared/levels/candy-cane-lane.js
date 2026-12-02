// The sweet shop: through a garden of gumdrops on the move, round the turning lollipops, over the bridge under the
// swinging gumballs, along the candy belts and up to the line. Each difficulty lays it out its own way:
//   easy   three gumdrops drifting slowly, one big lollipop, a wide bridge with tall kerbs and two gumballs, every
//          belt carrying you on round two gumdrops
//   medium five gumdrops, three lollipops, a narrower bridge with three gumballs, four gumdrops on the belts
//   hard   seven gumdrops, four lollipops, a narrow bridge with four gumballs, the outer belts running back,
//          six gumdrops on the belts and a lollipop at the top
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { gumdrop, lollySpinner, gumballSwing } from './pieces.js';

export const info = {
  id: 'candy-cane-lane', kind: KIND.RACE, limit: 125, slot: 2, gentle: true,
  mood: 'dusk',
};

const SWEETS = [COL.red, COL.teal, COL.straw, COL.cobalt, COL.mint, COL.coral];

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7);
  const canes = (z0, z1, w, top = 0) => {
    for (let z = z0 - 4; z > z1; z -= 12) {
      for (const s of [-1, 1]) L.prop('candy_cane', s * (w / 2 + 1.6), top, z, { scale: 0.8, yaw: s < 0 ? Math.PI : 0 });
    }
  };

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 10);

  // the gumdrop garden: they drift across and bounce you about
  L.deck(-12, -46, 26, { col: COL.mint, col2: COL.porcelain });
  L.rails(-12, -46, 26, { h: rail });
  canes(-12, -46, 26);
  const drops = L.pick(3, 5, 7);
  for (let i = 0; i < drops; i++) {
    const z = -19 - (i * 22) / (drops - 1), side = (i % 2 ? 1 : -1) * dir;
    gumdrop(L, side * 8, 0, z, 1.15, SWEETS[i % SWEETS.length], 16);
  }
  L.node(-24, 0, 0, 9); L.node(-36, 0, 0, 9); L.node(-45, 0, 0, 9);

  // the lollipops: jump the stick or go round
  L.deck(-46, -86, 24, { col: COL.cream, col2: COL.coral });
  L.rails(-46, -86, 24, { h: rail });
  L.checkpoint(-46.5, -50);
  const lolly = (x, z, arm, double, speed, tint) => lollySpinner(L, x, 0, z, { arm, double, speed: L.vary(speed) * dir * Math.sign(x || 1), phase: L.rng() * 6, tint });
  if (L.difficulty === 0) {
    lolly(0, -66, 6, true, 1, COL.red);
    L.node(-58, 0, 0, 8); L.node(-66, 0, [-9, 9], 1.5); L.node(-78, 0, 0, 8);
  } else {
    lolly(-6.5, -58, 5.4, false, 1.4, COL.teal); lolly(6.5, -58, 5.4, false, -1.4, COL.cobalt);
    lolly(0, -72, 6.5, true, 1.1, COL.red);
    if (L.difficulty === 2) lolly(0, -81, 5, false, 1.7, COL.coral);
    L.node(-54, 0, 0, 3); L.node(-63, 0, 0, 5); L.node(-72, 0, [-9.2, 9.2], 1.2); L.node(-80, 0, 0, 7);
  }
  L.node(-85, 0, 0, 3);

  // the bridge, with tall kerbs when it is easy so a gumball cannot knock you off
  const bw = L.pick(9, 6.5, 5), balls = L.pick(2, 3, 4);
  L.deck(-86, -118, bw, { style: STYLE.WOOD, col: COL.straw, col2: COL.wood });
  L.rails(-86, -118, bw, { h: rail, style: STYLE.STRIPE, col: COL.red, col2: COL.porcelain });
  for (let i = 0; i < balls; i++) {
    gumballSwing(L, 0, 0, -92 - (i * 20) / (balls - 1), {
      amp: L.pick(0.75, 0.9, 0.95), period: 3.3 + i * 0.25, phase: L.rng(), tint: SWEETS[(i + 1) % SWEETS.length],
    });
  }
  L.node(-86, 0, 0, bw / 2 - 1); L.node(-102, 0, 0, bw / 2 - 1); L.node(-117, 0, 0, bw / 2 - 1);

  L.deck(-118, -126, 26, { col: COL.mint, col2: COL.porcelain });
  L.rails(-118, -126, 26, { h: rail });
  L.checkpoint(-118.5, -122);
  L.node(-125, 0, [-8, 0, 8], 2.5);

  // the candy belts carry you on; when it is hard the outer ones carry you back
  for (const [x, back] of [[-8, true], [0, false], [8, true]]) {
    L.deck(-126, -158, 7.7, { x, style: STYLE.BELT, belt: back && L.difficulty === 2 ? 2.4 : -2.6, col: COL.iron, col2: COL.red });
  }
  L.rails(-126, -158, 24, { h: rail });
  const onBelt = L.pick([[-8, -138], [8, -148]], [[-8, -134], [0, -141], [8, -146], [-8, -152]],
    [[-8, -133], [0, -138], [8, -141], [-8, -146], [0, -151], [8, -154]]);
  onBelt.forEach(([x, z], i) => gumdrop(L, x * dir + (i % 2 ? 1.6 : -1.6), 0, z, 1, SWEETS[i % SWEETS.length]));
  L.node(-140, 0, [-8, 0, 8], 2.5); L.node(-157, 0, [-8, 0, 8], 2.5);

  // up to the line
  L.hill(0, 22, -158, 0, -170, 3, { rail, style: STYLE.STRIPE, col: COL.porcelain, col2: COL.red });
  L.deck(-170, -198, 24, { top: 3, col: COL.straw, col2: COL.porcelain });
  L.rails(-170, -198, 24, { top: 3, h: rail });
  canes(-170, -198, 24, 3);
  if (L.difficulty === 2) lollySpinner(L, 0, 3, -177, { arm: 6, double: true, speed: L.vary(1) * dir, phase: L.rng() * 6, tint: COL.cobalt });
  L.finish(-186, 3, 20);
  for (const s of [-1, 1]) L.prop('lollipop', s * 13.5, 3, -190, { scale: 1, tint: s < 0 ? COL.teal : COL.coral });
  L.node(-164, 1.5, 0, 9);
  if (L.difficulty === 2) L.node(-177, 3, [-9, 9], 1.5); else L.node(-177, 3, 0, 8);
  L.node(-192, 3, 0, 7);
  return L.build();
}
