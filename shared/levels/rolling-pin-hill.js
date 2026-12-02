// Baking day: up the flour hill while rolling pins roll down it, over the turning cookies, past the butter pats
// and down the dough slide between gumdrops. Each difficulty lays it out its own way:
//   easy   two lanes of short pins with a clear middle, cookies set into a baking tray (nowhere to fall), three slow
//          butter pats that only bounce you, a slide with two gumdrops
//   medium three lanes of pins, cookies over the gap, five pats, three gumdrops
//   hard   four lanes of long pins, smaller cookies further apart, seven pats that knock you down, four gumdrops
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { dressedDisc, gumdrop } from './pieces.js';

export const info = {
  id: 'rolling-pin-hill', kind: KIND.RACE, limit: 125, slot: 0, gentle: true,
  mood: 'dawn',
};

const HIGH = 6;

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign(), hard = L.difficulty === 2;
  const rail = L.pick(1.3, 0.9, 0.7);

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 10);

  // the flour hill, and the rolling pins coming down it
  L.hill(0, 24, -12, 0, -52, HIGH, { rail, col: COL.cream, col2: COL.porcelain });
  const k = L.pick(0.85, 0.95, 1.1), r = 0.9 * k, run = 36, flight = 3.6;
  const lanes = L.pick([-6.5, 6.5], [-8, 0, 8], [-8.6, -2.9, 2.9, 8.6]);
  lanes.forEach((x, i) => {
    const pin = L.box(x * dir, HIGH + r * 2 - 0.25, -50, 6 * k, r * 2, {
      h: r * 2, hidden: true, bumper: true, hit: 8, up: 3, noStand: true,
      move: { shot: { by: [0, -HIGH, run], period: L.vary(6.2, 0.1), phase: i / lanes.length + L.rng() * 0.1, flight } },
    });
    L.prop('rolling_pin', 0, 0, 0, { follow: pin.i, yaw: Math.PI / 2, scale: k, roll: -(run / flight) / r / 2 });
  });
  const gaps = L.pick([0], [-4, 4], [-5.8, 0, 5.8]);
  L.node(-24, 1.8, gaps, L.pick(3, 1, 0.6)); L.node(-38, 3.9, gaps, L.pick(3, 1, 0.6)); L.node(-51, HIGH, 0, 9);

  L.deck(-52, -60, 26, { top: HIGH, col: COL.mint, col2: COL.porcelain });
  L.rails(-52, -60, 26, { top: HIGH, h: rail });
  L.checkpoint(-52.5, -56, { top: HIGH });

  // the cookies: set into a baking tray when it is easy, over the gap when it is not
  const cookie = (x, z, rad, speed) => dressedDisc(L, 'cookie', x, HIGH + (L.difficulty ? 0 : 0.04), z, rad, {
    move: { spin: { speed, phase: L.rng() * 6 } },
  });
  if (L.difficulty === 0) {
    L.deck(-60, -107.5, 30, { top: HIGH, style: STYLE.ENAMEL, col: COL.iron, col2: COL.copper });
    L.rails(-60, -107.5, 30, { top: HIGH, h: rail });
    for (const [x, z, rad] of [[-7.5, -69, 6], [7.5, -76, 6], [-6, -91, 6.5], [7, -99, 5.5]]) cookie(x * dir, z, rad, L.vary(0.5) * L.sign());
    L.node(-70, HIGH, 0, 11); L.node(-85, HIGH, 0, 11); L.node(-100, HIGH, 0, 11);
  } else {
    const rad = L.pick(7.6, 7.4, 6.9);
    for (const x of [-8, 8]) cookie(x, -68.5, rad, Math.sign(x) * L.vary(0.62) * dir);
    for (const x of [-15.5, 0, 15.5]) cookie(x, -84, rad, L.vary(0.7) * L.sign());
    for (const x of [-8, 8]) cookie(x, -99.5, rad, -Math.sign(x) * L.vary(0.62) * dir);
    L.node(-60, HIGH, [-8, 8], 3); L.node(-68.5, HIGH, [-8, 8], 4); L.node(-84, HIGH, [-15.5, 0, 15.5], 3.5);
    L.node(-99.5, HIGH, [-8, 8], 4);
  }
  L.deck(-107.5, -114, 28, { top: HIGH, col: COL.cream, col2: COL.straw });
  L.checkpoint(-108, -111, { top: HIGH });
  L.node(-109, HIGH, [-8, 8], 3); L.node(-113, HIGH, 0, 6);

  // butter pats sliding in from the sides
  L.deck(-114, -150, 16, { top: HIGH, col: COL.porcelain, col2: COL.sky });
  L.rails(-114, -150, 16, { top: HIGH, h: rail });
  const pats = L.pick(3, 5, 7), reach = L.pick(4.6, 6.2, 7.4);
  for (let i = 0; i < pats; i++) {
    const side = (i % 2 ? 1 : -1) * dir, z = -120 - (i * 24) / (pats - 1);
    L.box(side * 11.2, HIGH + 2.1, z, 8, 2, {
      h: 2.1, hit: 9, noStand: true, bumper: !hard, style: STYLE.STRIPE, col: COL.straw, col2: COL.cream,
      move: { slide: { by: [-side * reach, 0, 0], period: L.vary(3.6, 0.1), phase: L.rng(), dwell: 0.16 } },
    });
  }
  L.node(-122, HIGH, 0, L.pick(2.5, 1.5, 1)); L.node(-136, HIGH, 0, L.pick(2.5, 1.5, 1)); L.node(-149, HIGH, 0, 4);

  L.deck(-150, -156, 24, { top: HIGH, col: COL.mint, col2: COL.porcelain });
  L.rails(-150, -156, 24, { top: HIGH, h: rail });
  L.checkpoint(-150.5, -153, { top: HIGH });
  L.node(-155, HIGH, 0, 6);

  // down the dough slide, gumdrops sliding across it
  L.hill(0, 18, -156, HIGH, -196, 0, { rail: L.pick(1.8, 1.4, 1.1), slip: true, style: STYLE.GLAZE, col: COL.cream, col2: COL.straw });
  const drops = L.pick(2, 3, 4), sweet = [COL.red, COL.teal, COL.cobalt, COL.coral];
  for (let i = 0; i < drops; i++) {
    const z = -164 - (i * 24) / Math.max(1, drops - 1), side = (i % 2 ? 1 : -1) * dir;
    gumdrop(L, side * 6, HIGH * (1 - (-156 - z) / 40) - 0.2, z, 1, sweet[i], 12);
  }
  L.node(-170, 4, 0, 5); L.node(-184, 1.8, 0, 5); L.node(-195, 0, 0, 5);

  L.deck(-196, -222, 26, { col: COL.straw, col2: COL.porcelain });
  L.rails(-196, -222, 26, { h: rail });
  L.finish(-205, 0, 20);
  for (const s of [-1, 1]) L.prop('lollipop', s * 14.5, 0, -214, { scale: 0.9, tint: s < 0 ? COL.coral : COL.teal, tint2: COL.porcelain });
  L.node(-203, 0, 0, 8); L.node(-216, 0, 0, 7);
  return L.build();
}
