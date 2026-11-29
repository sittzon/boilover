// Ride the toast up: slices rise and sink in their slots, slopes at the sides for the patient, crumb belts to the line.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';
import { toaster as placeToaster, pops as placePops } from './pieces.js';

export const info = {
  id: 'toaster-hop', kind: KIND.RACE, limit: 80, slot: 2, gentle: true,
  mood: 'dawn',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign();
  const rail = L.pick(1.3, 0.9, 0.7);
  const toaster = (z0, base) => placeToaster(L, z0, base, rail);
  const pops = (z0, z1, top, n) => placePops(L, z0, z1, top, n, dir);

  L.deck(15, -12, 30, { col: COL.porcelain, col2: COL.mint });
  L.rails(15, -12, 30, { h: rail });
  L.startGrid();
  L.node(-11, 0, 0, 11);

  L.deck(-12, -16, 28, { col: COL.cream, col2: COL.porcelain });
  toaster(-16, 0);
  L.deck(-24, -46, 28, { top: 2.5, col: COL.porcelain, col2: COL.sky });
  L.rails(-24, -46, 28, { top: 2.5, h: rail });
  L.checkpoint(-24.5, -28, { top: 2.5 });
  pops(-30, -44, 2.5, L.pick(3, 5, 6));
  L.node(-30, 2.5, 0, 10); L.node(-44, 2.5, 0, 10);

  toaster(-46, 2.5);
  L.deck(-54, -60, 28, { top: 5, col: COL.cream, col2: COL.porcelain });
  L.rails(-54, -60, 28, { top: 5, h: rail });
  L.checkpoint(-54.5, -57, { top: 5 });
  L.node(-59, 5, [-8, 0, 8], 2.5);

  // crumb belts carry you on; when it is hard the outer ones carry you back
  for (const [x, back] of [[-8, true], [0, false], [8, true]]) {
    L.deck(-60, -90, 7.7, { x, top: 5, style: STYLE.BELT, belt: back && L.difficulty === 2 ? 2.4 : -2.6, col: COL.iron, col2: COL.brass });
  }
  L.rails(-60, -90, 24, { top: 5, h: rail });
  if (L.difficulty > 0) L.sweeper(0, 5, -75, { arm: 7, double: true, speed: L.vary(1.3) * dir, phase: L.rng() * 6 });
  L.node(-70, 5, [-8, 0, 8], 2.5); L.node(-89, 5, [-8, 0, 8], 2.5);

  L.deck(-90, -112, 26, { top: 5, col: COL.straw, col2: COL.porcelain });
  L.rails(-90, -112, 26, { top: 5, h: rail });
  L.finish(-98, 5, 20);
  L.node(-96, 5, 0, 8); L.node(-106, 5, 0, 7);
  return L.build();
}
