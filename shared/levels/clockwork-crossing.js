// Over the works: turning cogs, rafts, lifts and one great wheel.
import { LevelBuilder, STYLE, COL, KIND } from './builder.js';

export const info = {
  id: 'clockwork-crossing', kind: KIND.RACE, limit: 140, slot: 1,
  mood: 'dusk',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules);

  L.deck(15, -12, 30, { col: COL.sky, col2: COL.porcelain });
  L.rails(15, -11, 30);
  L.startGrid();
  L.node(-11, 0, [-8, 8], 3);

  // cogs
  const cog = (x, z, speed, col) => {
    const phase = L.rng() * 6, deck = L.disc(x, 0, z, 7.2, { h: 0.9, col, col2: COL.brass, move: { spin: { speed, phase } } });
    L.prop('gear', 0, -0.4, 0, { follow: deck.i, scale: 8.2 });
    L.solid(0, {
      x, y: 0.3, z, sx: 3.4, sy: 0.3, sz: 0.35, style: STYLE.BRASS, col: COL.brass, move: { spin: { speed, phase } },
    });
  };
  const dir = L.sign();
  for (const x of [-8, 8]) cog(x, -21, Math.sign(x) * L.vary(0.62) * dir, COL.teal);
  for (const x of [-15.5, 0, 15.5]) cog(x, -36, L.vary(0.7) * L.sign(), COL.copper);
  for (const x of [-8, 8]) cog(x, -51, -Math.sign(x) * L.vary(0.62) * dir, COL.cobalt);
  L.node(-21, 0, [-8, 8], 4); L.node(-36, 0, [-15.5, 0, 15.5], 3.5); L.node(-51, 0, [-8, 8], 4);

  L.deck(-59.5, -70, 28, { col: COL.cream, col2: COL.straw });
  L.checkpoint(-60, -65);
  L.node(-61, 0, [-8, 8], 3); L.node(-69, 0, [-8, 0, 8], 1.8);

  // rafts and the beam between them
  const crossing = (z0, z1, flip) => {
    for (const x of [-8, 8]) {
      const raft = L.box(x, 0, z0 - 3.2, 6, 6, {
        h: 0.7, style: STYLE.WOOD, col: COL.straw, col2: COL.dark,
        move: { slide: { by: [0, 0, z1 - z0 + 6.4], period: L.vary(5, 0.08), phase: (x > 0) === flip ? 0 : 0.5, dwell: 0.16 } },
      });
      L.prop('gear', 0, -0.3, 0, { follow: raft.i, scale: 2.4 });
    }
    L.deck(z0, z1, 2.1, { h: 0.7, style: STYLE.BRASS, col: COL.brass, col2: COL.copper });
    L.pendulum(0, 0, (z0 + z1) / 2, { amp: 0.8, period: 3.2, phase: L.rng() });
  };
  crossing(-70, -84, false);
  L.deck(-84, -91, 28, { col: COL.mint, col2: COL.porcelain });
  L.checkpoint(-84.5, -87);
  L.node(-85, 0, [-8, 0, 8], 0.4); L.node(-90, 0, [-8, 0, 8], 0.4);
  crossing(-91, -105, true);
  L.deck(-105, -119, 28, { col: COL.cream, col2: COL.coral });
  L.checkpoint(-105.5, -110);
  L.node(-106, 0, [-8, 0, 8], 0.4); L.node(-118, 0, [-10.5, -4, 4, 10.5], 0.6);

  // two storeys of lifts, stairs at the edges for the patient
  const storey = (z0, z1, base) => {
    for (const x of [-4, 4]) {
      L.box(x, base, (z0 + z1) / 2, 5.6, z0 - z1 - 0.2, {
        h: 0.8, style: STYLE.STRIPE, col: COL.brass, col2: COL.iron,
        move: { slide: { by: [0, 3, 0], period: L.vary(4.4, 0.08), phase: L.rng(), dwell: 0.2 } },
      });
    }
    const d = (z0 - z1) / 3;
    for (const x of [-10.5, 10.5]) {
      for (let i = 0; i < 3; i++) {
        L.box(x, base + i + 0.9, z0 - d * (i + 0.5), 4.4, d, { h: i + 1.5, style: STYLE.COPPER, col: COL.copper });
      }
    }
  };
  storey(-119, -125, 0);
  L.deck(-125, -138, 28, { top: 3, col: COL.porcelain, col2: COL.sky });
  L.node(-126, 3, [-10.5, -4, 4, 10.5], 0.5); L.node(-137, 3, [-10.5, -4, 4, 10.5], 0.6);
  storey(-138, -144, 3);
  L.deck(-144, -157, 28, { top: 6, col: COL.straw, col2: COL.porcelain });
  L.checkpoint(-144.5, -150, { top: 6 });
  L.node(-145, 6, [-10.5, -4, 4, 10.5], 0.5); L.node(-156, 6, [-12, 0, 12], 1);

  // the great wheel
  const spin = { speed: L.vary(0.55) * L.sign() };
  const wheel = L.disc(0, 6, -168.5, 10.6, { h: 1, col: COL.red, col2: COL.straw, move: { spin } });
  L.prop('gear', 0, -0.5, 0, { follow: wheel.i, scale: 11.8 });
  for (const turn of [0, Math.PI / 2]) {
    L.solid(0, {
      x: 0, y: 6.36, z: -168.5, yaw: turn, sx: 8.5, sy: 0.36, sz: 0.3,
      style: STYLE.STRIPE, col: COL.porcelain, col2: COL.red, move: { spin },
    });
  }
  for (const x of [-12.8, 12.8]) L.deck(-157, -181, 2.2, { x, top: 6, h: 0.7, style: STYLE.BRASS, col: COL.brass });
  L.bumper(-12.2, 6, -169, 0.5); L.bumper(13.4, 6, -169, 0.5);
  L.node(-168.5, 6, [-12.8, 0, 12.8], 0.4);

  L.deck(-180, -205, 28, { top: 6, col: COL.porcelain, col2: COL.mint });
  L.rails(-184, -205, 28, { top: 6 });
  L.finish(-188, 6, 22);
  L.node(-181, 6, [-12.8, 0, 12.8], 1); L.node(-191, 6, 0, 8); L.node(-200, 6, 0, 8);
  return L.build();
}
