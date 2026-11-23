// The turntable is being cleared, plate by plate, while the dumpling cannons serve.
import { LevelBuilder, STYLE, COL, KIND, around, facing } from './builder.js';
import { TAU } from '../../engine/core/math.js';

export const info = {
  id: 'lazy-susan', kind: KIND.SURVIVAL, limit: 80, slot: 3,
  mood: 'noon',
};

const RINGS = [
  { r0: 6, r1: 11.4, n: 6, speed: 0.24, col: COL.teal, col2: COL.mint },
  { r0: 12.2, r1: 17.8, n: 8, speed: -0.19, col: COL.porcelain, col2: COL.cobalt },
  { r0: 18.6, r1: 24.6, n: 10, speed: 0.14, col: COL.coral, col2: COL.straw },
];

export function build(seed, rules) {
  const L = new LevelBuilder(info, seed, rules), dir = L.sign(), plates = [];

  for (const r of RINGS) {
    const spin = { speed: L.vary(r.speed) * dir };
    for (let i = 0; i < r.n; i++) {
      const gap = 0.28 / r.r0, a0 = (i / r.n) * TAU + gap, a1 = ((i + 1) / r.n) * TAU - gap;
      const plate = L.ring(0, 0, 0, r.r0, r.r1, a0, a1, {
        h: 0.9, col: i % 2 ? r.col : r.col2, col2: i % 2 ? r.col2 : r.col, move: { spin },
      });
      const a = (a0 + a1) / 2, mid = (r.r0 + r.r1) / 2, spread = (a1 - a0) * 0.22;
      plate.perches = [-1, 1].map((s) => [Math.cos(a + s * spread) * mid, Math.sin(a + s * spread) * mid]);
      plate.move = { spin };
      plates.push(plate);
    }
  }
  // all but three of them go, the hub part-way through
  const order = L.shuffle(plates.slice());
  const falling = order.slice(0, order.length - 3);
  falling.forEach((plate, i) => { plate.move.drop = 7 + Math.pow(i / falling.length, 0.85) * 66; });
  const hub = L.disc(0, 0, 0, 5.4, { h: 1.2, col: COL.brass, col2: COL.copper, move: { drop: 38 } });
  hub.perches = around(4, 3.2);

  for (const [x, z, a] of around(8, 31, TAU / 16)) {
    const yaw = facing(x, z);
    L.prop('island', x * 1.06, -2.2, z * 1.06, { scale: 0.5, yaw: a });
    L.prop('cannon', x, -1.2, z, { yaw, scale: 1.15 });
    const aim = L.sign() * (4 + L.rng() * 11);   // off centre, so they cross the rings
    const tx = -x - Math.sin(a) * aim, tz = -z + Math.cos(a) * aim;
    const shot = L.ball(x, 0.95, z, 0.95, {
      hit: 11, up: 6, hidden: true,
      move: { shot: { by: [tx - x, 0, tz - z], period: 7.5 + L.rng() * 3, phase: L.rng(), flight: 4.2 } },
    });
    L.prop('dumpling', 0, 0, 0, { follow: shot.i, scale: 0.95 });
  }

  for (const [n, r] of [[26, 21.6], [22, 15], [16, 8.7]]) {
    for (const [x, z] of around(n, r, TAU / (3 * n))) L.spawns.push([x, 0.05, z, facing(x, z)]);
  }
  return L.build();
}
