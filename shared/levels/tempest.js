// A storm over the last islands: lightning takes them one at a time, from the edge inwards.
import { LevelBuilder, STYLE, COL, KIND, around, facing } from './builder.js';
import { TAU } from '../../engine/core/math.js';

export const info = {
  id: 'tempest', kind: KIND.SURVIVAL, limit: 110, slot: 4,
  fillSpawns: true,
  mood: 'storm',
};

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules);
  const pylons = [], spans = [], isles = [];

  around(8, 16.2, TAU / 16).forEach(([x, z], i) => {
    const isle = L.disc(x, 0, z, 5, { h: 1.1, col: i % 2 ? COL.teal : COL.copper, col2: COL.straw, move: {} });
    isle.perches = [[0, 0], [2.2, 0], [-2.2, 0]];
    L.prop('island', 0, -0.75, 0, { follow: isle.i, scale: 0.6, yaw: i });
    isles.push(isle);
  });
  for (const [x, z] of around(4, 24.6)) {
    const pylon = L.disc(x, 0.8, z, 3.4, { h: 1.1, col: COL.cobalt, col2: COL.brass, move: {} });
    pylon.perches = [[0, 0]];
    L.prop('island_b', 0, -0.75, 0, { follow: pylon.i, scale: 0.4 });
    pylons.push(pylon);
  }
  for (const [x, z, a] of around(8, 9.3, TAU / 16)) {
    spans.push(L.box(x, 0, z, 4.8, 2.3, { yaw: -a, h: 0.6, style: STYLE.WOOD, col: COL.wood, col2: COL.dark, move: {} }));
  }

  const core = L.disc(0, 0, 0, 2.9, { h: 1.4, col: COL.brass, col2: COL.red, move: {} });
  core.perches = [[0, 0]];
  const wedges = [];
  for (let i = 0; i < 6; i++) {
    const a0 = (i / 6) * TAU + 0.025, a1 = ((i + 1) / 6) * TAU - 0.025, a = (a0 + a1) / 2;
    const wedge = L.ring(0, 0, 0, 3.0, 7.3, a0, a1, { h: 1.1, col: i % 2 ? COL.red : COL.straw, col2: COL.porcelain, move: {} });
    wedge.perches = [[Math.cos(a) * 5.1, Math.sin(a) * 5.1]];
    wedges.push(wedge);
  }

  // what goes when: edge inwards, and in the end everything
  const strike = (list, from, to) => L.shuffle(list.slice()).forEach((s, i) => {
    s.move.drop = from + (list.length > 1 ? (i / (list.length - 1)) * (to - from) : 0);
  });
  strike(pylons, 8, 20);
  strike(spans, 22, 58);
  strike(isles, 14, 62);
  strike(wedges, 56, 76);
  core.move.drop = 90;

  const turn = L.sign(), arm = L.sweeper(0, 0, 0, { arm: 6.6, double: true, speed: turn * 0.9, col: COL.cobalt });
  arm.move.spin.accel = turn * 0.032;
  arm.move.drop = 90;
  L.solids[arm.i + 1].move = { drop: 90 };
  Object.assign(L.props[L.props.length - 1], { follow: arm.i + 1, x: 0, y: 0.7, z: 0 });

  for (const [x, z] of around(8, 16.2, TAU / 16)) L.spawns.push([x, 0.05, z, facing(x, z)]);
  for (let ring = 0; ring < 7; ring++) {
    for (const [cx, cz] of around(8, 16.2, TAU / 16)) {
      const a = (ring / 7) * TAU + Math.atan2(cz, cx);
      const x = cx + Math.cos(a) * 2.8, z = cz + Math.sin(a) * 2.8;
      L.spawns.push([x, 0.05, z, facing(x, z)]);
    }
  }
  return L.build();
}
