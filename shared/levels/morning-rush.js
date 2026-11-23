// A breakfast-service dash: whisks, plank bridges, order belts, steam vents, pistons, ladles.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';

export const info = {
  id: 'morning-rush', kind: KIND.RACE, limit: 120, slot: 0,
  mood: 'dawn',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules);

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30);
  L.startGrid();
  L.node(-11, 0, 0, 11);

  // whisks
  L.deck(-12, -62, 26, { col: COL.cream, col2: COL.straw });
  L.rails(-12, -62, 26);
  const dir = L.sign();
  for (const [x, z, speed, double] of [[-6.5, -22, 1.6], [6.5, -22, -1.6], [0, -35, 1.2, true], [-6.5, -49, -1.8], [6.5, -49, 1.8]]) {
    L.sweeper(x, 0, z, { arm: double ? 7 : 5.4, speed: L.vary(speed) * dir, phase: L.rng() * 6, double });
  }
  L.node(-28, 0, 0, 10); L.node(-42, 0, 0, 10); L.node(-61, 0, [-8, 0, 8], 1.5);

  // plank bridges
  for (const x of [-8, 0, 8]) L.deck(-62, -80, x ? 4.4 : 5, { x, style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
  L.bumper(1.4, 0, -67, 0.65); L.bumper(-1.4, 0, -73, 0.65); L.bumper(-8, 0, -71, 0.6);
  L.deck(-80, -90, 26, { col: COL.porcelain, col2: COL.mint });
  L.checkpoint(-80.5, -84);
  L.node(-79, 0, [-8, 0, 8], 1.2); L.node(-89, 0, [-8, 0, 8], 2.5);

  // order belts
  for (const [x, belt] of [[-8, 2.6], [0, -3.2], [8, 2.6]]) {
    L.deck(-90, -128, 7.7, { x, style: STYLE.BELT, belt, col: COL.iron, col2: COL.brass });
  }
  L.rails(-90, -128, 24);
  for (const [x, z] of [[-9, -100], [-6.4, -114], [1.3, -96], [-1.6, -106], [1.5, -118], [9.3, -104], [6.6, -120]]) {
    const crate = L.box(x, 1.5, z, 1.7, 1.7, { h: 1.5, hidden: true });
    L.prop('crate', 0, 0, 0, { follow: crate.i, scale: 1.75, stretchY: 1.5 / 1.75 });
  }
  L.node(-110, 0, [-8, 0, 8], 2.3); L.node(-127, 0, [-8, 0, 8], 2);

  // steam vents up to the upper deck
  L.deck(-128, -136.5, 26, { col: COL.mint, col2: COL.porcelain });
  for (const x of [-7, -2.4, 2.4, 7]) {
    L.disc(x, 0.16, -133, 1.6, { h: 0.5, launch: [0, 14.2, -17], style: STYLE.HOB, col: COL.iron, col2: COL.hot });
    L.prop('vent', x, 0.12, -133, { scale: 1.6, steam: 1 });
  }
  for (const x of [-11.3, 11.3]) L.ramp(x, 3.4, -133.5, 0, -143, 3, { style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
  L.deck(-141, -160, 26, { top: 3, col: COL.porcelain, col2: COL.sky });
  L.checkpoint(-141.5, -155, { top: 3 });
  L.node(-133, 0, [-7, -2.4, 2.4, 7, -11.3, 11.3], 0.2);
  L.node(-146, 3, 0, 11); L.node(-159, 3, 0, 5);

  // pistons
  L.deck(-160, -204, 15, { top: 3, col: COL.cream, col2: COL.coral });
  L.rails(-160, -204, 15, { top: 3 });
  for (let i = 0; i < 7; i++) {
    const side = (i % 2 ? 1 : -1) * dir, z = -165 - i * 5.6;
    L.box(side * 11.2, 5.2, z, 8, 2, {
      h: 2.1, hit: 9, noStand: true, style: STYLE.STRIPE, col: i % 2 ? COL.teal : COL.red,
      move: { slide: { by: [-side * 7.4, 0, 0], period: L.vary(3.3, 0.1), phase: L.rng(), dwell: 0.14 } },
    });
  }
  L.checkpoint(-196, -202, { top: 3, w: 10 });
  L.node(-182, 3, 0, 4); L.node(-203, 3, 0, 1.5);

  // ladle bridge
  L.deck(-204, -236, 6.4, { top: 3, style: STYLE.WOOD, col: COL.wood, col2: COL.dark });
  for (let i = 0; i < 3; i++) L.pendulum(0, 3, -211 - i * 9.5, { period: 3.1 + i * 0.25, phase: L.rng() });
  L.node(-220, 3, 0, 2); L.node(-237, 3, 0, 2);

  L.deck(-236, -262, 24, { top: 3, col: COL.straw, col2: COL.porcelain });
  L.rails(-240, -262, 24, { top: 3 });
  L.finish(-243, 3, 20);
  L.node(-246, 3, 0, 7); L.node(-256, 3, 0, 7);
  return L.build();
}
