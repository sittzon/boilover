// The juice bar: round the turning citrus slices, across the juice on lemon rafts, up the strawberry lifts, over the
// great orange, and up the fountain to the line. Each difficulty lays it out its own way:
//   easy   three slices that only turn, three slow rafts and a wide plank between them, slow lifts, the orange with one
//          bar and wide walkways round it, two juice bubbles
//   medium four slices with a stirring bar each, a narrow plank under a ladle, the orange with two bars
//   hard   five slices, no plank (three rafts to ride), quick lifts, the orange turning fast, four bubbles
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { dressedDisc, bubble, FRUIT } from './pieces.js';

export const info = {
  id: 'fruit-ferry', kind: KIND.RACE, limit: 125, slot: 1, gentle: true,
  mood: 'noon',
};

const FRUITS = [FRUIT.LEMON, FRUIT.ORANGE, FRUIT.LIME];

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7);
  const slice = (x, top, z, r, move, fruit = FRUITS[Math.floor(L.rng() * 3)], h = 0.9) =>
    dressedDisc(L, 'citrus', x, top, z, r, { h, move, tint: fruit[0], tint2: fruit[1] });

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 10);

  // citrus slices turning in the counter; a stirrer on each when it is not easy
  L.deck(-12, -46, 26, { col: COL.sky, col2: COL.porcelain });
  L.rails(-12, -46, 26, { h: rail });
  const spots = L.pick([[-6, -21], [6, -30], [-4, -39]], [[-6.5, -20], [6.5, -26], [-5, -33], [5.5, -40]],
    [[-7, -19], [5, -24], [-3, -30], [7, -35], [-6, -41]]);
  for (const [x, z] of spots) {
    const spin = { speed: L.vary(0.7) * L.sign(), phase: L.rng() * 6 };
    slice(x * dir, 0.04, z, 4.3, { spin });
    if (L.difficulty > 0) {
      L.solid(0, { x: x * dir, y: 0.34, z, sx: 3.6, sy: 0.3, sz: 0.3, style: STYLE.BRASS, col: COL.brass, move: { spin } });
    }
  }
  L.checkpoint(-30, -44, { w: 16 });
  L.node(-25, 0, 0, 10); L.node(-45, 0, L.difficulty === 0 ? [0] : [-8, 0, 8], 1.5);

  // the juice: rafts ferry you over, with a plank between them when it is not hard
  const z0 = -46, z1 = -62, rafts = L.difficulty === 2 ? [-8, 0, 8] : [-8, 8], rr = L.pick(3.6, 3.3, 3);
  rafts.forEach((x, i) => {
    slice(x, 0, z0 - rr, rr, { slide: { by: [0, 0, z1 - z0 + rr * 2], period: L.vary(5.4, 0.08), phase: i / rafts.length, dwell: L.pick(0.24, 0.2, 0.16) } },
      FRUIT.LEMON, 0.7);
  });
  if (L.difficulty < 2) {
    L.deck(z0, z1, L.pick(4.4, 2.1), { h: 0.7, style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
    if (L.difficulty === 0) L.rails(z0, z1, 4.4, { h: rail });
    if (L.difficulty === 1) L.pendulum(0, 0, (z0 + z1) / 2, { amp: 0.8, period: 3.2, phase: L.rng() });
  }
  // easy bots take the plank, and show the way
  const ways = L.difficulty === 0 ? [0] : [-8, 0, 8];
  L.node(-47, 0, ways, L.pick(1.2, 0.4, 0.4)); L.node(-61, 0, ways, L.pick(1.2, 0.4, 0.4));

  L.deck(-62, -72, 28, { col: COL.mint, col2: COL.porcelain });
  L.rails(-62, -72, 28, { h: rail });
  L.checkpoint(-62.5, -66);
  L.node(-71, 0, [-10.5, -4, 4, 10.5], 0.6);

  // two storeys of strawberry lifts, stairs at the edges for the patient
  // a floor under each storey, and the deck after it built down to that floor, so there is nowhere to fall
  const storey = (zA, zB, base) => {
    L.deck(zA, zB, 28, { top: base, h: base + 1.4, col: COL.cream, col2: COL.coral });
    for (const x of [-4, 4]) {
      L.box(x, base, (zA + zB) / 2, 5.6, zA - zB - 0.2, {
        h: 0.8, style: STYLE.STRIPE, col: COL.red, col2: COL.porcelain,
        move: { slide: { by: [0, 3, 0], period: L.vary(L.pick(5.2, 4.8, 4.2), 0.08), phase: L.rng(), dwell: L.pick(0.26, 0.22, 0.18) } },
      });
    }
    const d = (zA - zB) / 3;
    for (const x of [-10.5, 10.5]) {
      for (let i = 0; i < 3; i++) L.box(x, base + i + 0.9, zA - d * (i + 0.5), 4.4, d, { h: i + 1.5, style: STYLE.TILE, col: COL.coral, col2: COL.cream });
    }
  };
  storey(-72, -78, 0);
  L.deck(-78, -90, 28, { top: 3, h: 4.4, col: COL.porcelain, col2: COL.sky });
  L.rails(-78, -90, 28, { top: 3, h: rail });
  L.node(-79, 3, [-10.5, -4, 4, 10.5], 0.5); L.node(-89, 3, [-10.5, -4, 4, 10.5], 0.6);
  storey(-90, -96, 3);
  L.deck(-96, -104, 28, { top: 6, h: 4.4, col: COL.straw, col2: COL.porcelain });
  L.rails(-96, -104, 28, { top: 6, h: rail });
  L.checkpoint(-96.5, -100, { top: 6 });
  L.node(-97, 6, [-10.5, -4, 4, 10.5], 0.5); L.node(-103, 6, [-12.8, 0, 12.8], 1);

  // the great orange, its stirrers to jump, walkways round it
  const spin = { speed: L.vary(L.pick(0.45, 0.55, 0.68)) * L.sign() };
  slice(0, 6, -115, 10.6, { spin }, FRUIT.ORANGE, 1);
  for (let b = 0; b < L.pick(1, 2, 2); b++) {
    L.solid(0, {
      x: 0, y: 6.36, z: -115, yaw: b * Math.PI / 2, sx: 8.5, sy: 0.36, sz: 0.3,
      style: STYLE.STRIPE, col: COL.porcelain, col2: COL.coral, move: { spin },
    });
  }
  const walk = L.pick(3.6, 2.6, 2.2), wx = 11.4 + walk / 2;
  for (const x of [-wx, wx]) L.deck(-104, -127, walk, { x, top: 6, h: 0.7, style: STYLE.BRASS, col: COL.brass });
  L.node(-115, 6, [-wx, 0, wx], 0.4);

  L.deck(-126, -136, 28, { top: 6, col: COL.mint, col2: COL.porcelain });
  L.rails(-126, -133, 28, { top: 6, h: rail });
  L.checkpoint(-126.5, -130, { top: 6 });
  L.node(-127, 6, [-wx, 0, wx], 1); L.node(-133, 6, [-7, -2.4, 2.4, 7, -11.3, 11.3], 0.2);

  // the fountain: vents throw you up, ramps at the sides for the patient
  for (const x of [-7, -2.4, 2.4, 7]) {
    L.disc(x, 6.16, -133, 1.6, { h: 0.5, launch: [0, 14.2, -17], style: STYLE.HOB, col: COL.iron, col2: COL.hot });
    L.prop('vent', x, 6.12, -133, { scale: 1.6, steam: 1 });
  }
  for (const x of [-11.3, 11.3]) L.ramp(x, 3.4, -133.5, 6, -143, 9, { style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
  L.deck(-141, -176, 26, { top: 9, col: COL.porcelain, col2: COL.sky });
  L.rails(-143, -176, 26, { top: 9, h: rail });
  L.checkpoint(-141.5, -147, { top: 9 });
  const n = L.pick(2, 3, 4);
  for (let i = 0; i < n; i++) bubble(L, 9, -152 - (i * 9) / Math.max(1, n - 1), 18, { col: FRUITS[i % 3][0], col2: COL.porcelain });
  L.finish(-166, 9, 20);
  L.node(-147, 9, 0, 10); L.node(-158, 9, 0, 9); L.node(-170, 9, 0, 7);
  return L.build();
}
