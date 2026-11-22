// The world round a course: islands, houses, cups, balloons, cloud. Placed from the seed, never in the simulation.
import { mulberry32, TAU } from '../../engine/core/math.js';
import { reach, SHAPE } from '../../shared/shapes.js';
import { KIND, COL, STYLE } from '../../shared/levels/builder.js';

const TINTS = [COL.red, COL.teal, COL.cobalt, COL.brass, COL.coral, COL.mint, COL.leaf];
const TOPPINGS = ['kettle_house', 'cup_tower', 'mug', 'windmill', 'topiary', 'sugar'];

export function courseBounds(level) {
  const b = { minX: 1e9, maxX: -1e9, minY: 1e9, maxY: -1e9, minZ: 1e9, maxZ: -1e9 };
  for (const s of level.solids) {
    if (s.move?.shot) continue;
    const r = s.shape === SHAPE.BOX ? Math.max(s.sx, 1) : reach(s);
    const rz = s.shape === SHAPE.BOX ? Math.max(s.sz, 1) : r;
    b.minX = Math.min(b.minX, s.x - r); b.maxX = Math.max(b.maxX, s.x + r);
    b.minY = Math.min(b.minY, s.y); b.maxY = Math.max(b.maxY, s.y);
    b.minZ = Math.min(b.minZ, s.z - rz); b.maxZ = Math.max(b.maxZ, s.z + rz);
  }
  return b;
}

// the course's height at z
function courseY(level, z) {
  return level.route.length ? level.killY(z) + 8 : 0;
}

export function buildScenery(level) {
  const rng = mulberry32(level.seed + 99), bounds = courseBounds(level), out = [];
  const add = (mesh, x, y, z, o = {}) => {
    out.push({
      mesh, x, y, z, yaw: 0, scale: 1, follow: -1, rank: 0,
      tint: TINTS[Math.floor(rng() * TINTS.length)], tint2: COL.straw, ...o,
    });
  };
  const range = (a, b) => a + (b - a) * rng();
  const race = level.kind === KIND.RACE;

  const landmark = (x, y, z, size) => {
    add(rng() < 0.5 ? 'island' : 'island_b', x, y, z, { scale: size, yaw: range(0, TAU), rank: rng() });
    const mesh = TOPPINGS[Math.floor(rng() * TOPPINGS.length)], rank = rng(), yaw = range(0, TAU);
    const topY = y + 0.5 * size, scale = size * range(0.8, 1.15) * (mesh === 'topiary' ? 1.6 : 1);
    add(mesh, x, topY, z, { scale, yaw, rank });
    if (mesh === 'windmill') {
      const reachOut = 2.3 * scale;
      add('windmill_blades', x - Math.sin(yaw) * reachOut, topY + 5.9 * scale, z - Math.cos(yaw) * reachOut,
        { scale, yaw, rank, roll: range(0.4, 0.8) });
    }
    for (let i = 0; i < 3; i++) {
      const a = range(0, TAU), r = range(4.6, 6.2) * size;
      add(rng() < 0.7 ? 'topiary' : 'lamp', x + Math.cos(a) * r, y + 0.55 * size, z + Math.sin(a) * r,
        { scale: range(0.7, 1.1) * size, yaw: a, rank: 0.4 + rng() * 0.6 });
    }
  };

  if (race) {
    for (let z = bounds.maxZ + 20; z > bounds.minZ - 60; z -= 17) {
      for (const side of [-1, 1]) {
        if (rng() < 0.2) continue;
        const size = range(0.8, 1.9), x = (side < 0 ? bounds.minX : bounds.maxX) + side * (8 * size + range(7, 34));
        landmark(x, courseY(level, z) + range(-13, 1), z + range(-6, 6), size);
      }
    }
    landmark(0, courseY(level, bounds.minZ) - 3, bounds.minZ - 30, 2.6);
    landmark(range(-8, 8), courseY(level, bounds.maxZ) - 5, bounds.maxZ + 42, 2.2);
  } else {
    const r0 = Math.max(bounds.maxX, -bounds.minX, bounds.maxZ, -bounds.minZ);
    const stage = level.kind === 'stage';
    for (let i = 0; i < 26; i++) {
      const size = range(0.8, stage ? 1.3 : 2.2), a = (i / 26) * TAU + range(0, 0.15), r = r0 + 8 * size + (stage ? range(26, 70) : range(6, 38));
      landmark(Math.cos(a) * r, range(-14, 2), Math.sin(a) * r, size);
    }
  }

  // what holds the course up
  for (const s of level.solids) {
    if (s.move || s.hidden) continue;
    if (s.shape === SHAPE.BOX && !s.pitch && s.sx >= 10 && s.sz >= 3 && s.style !== STYLE.BELT) {
      const spacing = 19, n = Math.max(1, Math.round((s.sz * 2) / spacing));
      for (let i = 0; i < n; i++) {
        const z = s.z + ((i + 0.5) / n - 0.5) * s.sz * 2;
        const scale = Math.min(1.35, s.sx / 9.5, (s.sz * 2) / n / 14);
        add('island_b', s.x, s.y - s.sy - 1.45 * scale, z, { scale, yaw: range(0, TAU), rank: rng() * 0.5 });
        const side = rng() < 0.5 ? -1 : 1;
        add('pipes', s.x + side * (s.sx + 2.8), s.y - 4.5, z, { yaw: range(-0.4, 0.4) + (side < 0 ? Math.PI : 0), rank: rng() });
        add('lamp', s.x - side * (s.sx + 0.9), s.y + s.sy - 0.1, z, { yaw: (side * -TAU) / 4, rank: rng() * 0.6, scale: 1.2 });
      }
    } else if (s.shape === SHAPE.CYL && s.sx >= 5) {
      add('island_b', s.x, s.y - s.sy - (1.4 * s.sx) / 10, s.z, { scale: s.sx / 10, yaw: range(0, TAU) });
    }
  }
  if (!race && level.kind === KIND.SCORE) add('island_b', 0, -17, 0, { scale: 2.1 });

  const midY = (bounds.minY + bounds.maxY) / 2, spanZ = bounds.maxZ - bounds.minZ;
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1, x = side * (Math.max(bounds.maxX, -bounds.minX) + range(14, 75));
    add('balloon', x, courseY(level, bounds.maxZ - (spanZ * i) / 16) + range(3, 20), bounds.maxZ + 25 - ((spanZ + 70) * i) / 16,
      { scale: range(0.8, 1.6), yaw: range(0, TAU), bob: range(0.5, 1.2), rank: rng(), tint2: COL.cream });
  }
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1, z = range(bounds.minZ - 70, bounds.maxZ + 70);
    add('cloud', side * (Math.max(bounds.maxX, -bounds.minX) + range(18, 110)), courseY(level, z) + range(-17, 24), z,
      { scale: range(1.2, 3.4), yaw: range(0, TAU), bob: range(0.2, 0.6), rank: rng(), midY });
  }
  return out;
}
