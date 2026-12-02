// Levels are code: a builder lays down solids, the props that dress them, checkpoints and the bots' route.
// Coordinates: x right, y up, courses run toward -z. `top` arguments are the height of the walkable surface.
import { SHAPE } from '../shapes.js';
import { TAU, lerp, mulberry32 } from '../../engine/core/math.js';
import { TUNING, cleanRules } from './difficulty.js';

export const STYLE = {
  TILE: 0, COPPER: 1, STRIPE: 2, BELT: 3, HOB: 4, WOOD: 5, GLAZE: 6, ENAMEL: 7, COG: 8, FINISH: 9, BRASS: 10, RUBBER: 11,
};
export const COL = {
  porcelain: 0xeef4ec, cream: 0xf1dfbf, straw: 0xefd58a, brass: 0xefb54a, copper: 0xd9774a, red: 0xc8443c,
  coral: 0xf08a5d, teal: 0x1f8a8c, deep: 0x17606b, mint: 0x9fd8bf, cobalt: 0x2c5bb0, sky: 0x8fbfe0,
  iron: 0x34424a, wood: 0xb9794a, dark: 0x7a4a35, leaf: 0x4e9a55, hot: 0xff6a26,
};
export const KIND = { RACE: 'race', SCORE: 'score', SURVIVAL: 'survival' };

export class LevelBuilder {
  // rules: { difficulty, noFall }, the host's choice for the show
  constructor(info, seed, rules) {
    this.info = info;
    this.seed = seed;
    this.rules = cleanRules(rules);
    this.difficulty = this.rules.difficulty;
    this.rng = mulberry32(seed ^ 0x5bd1e995);
    this.solids = [];
    this.props = [];
    this.checkpoints = [];
    this.route = [];
    this.spawns = [];
    this.burners = [];
    this.finishZ = -Infinity;
  }

  // one of three by difficulty: easy, medium, hard
  pick(easy, medium = easy, hard = medium) { return [easy, medium, hard][this.difficulty]; }

  sign() { return this.rng() < 0.5 ? -1 : 1; }
  vary(v, by = 0.12) { return v * (1 - by + this.rng() * 2 * by); }
  shuffle(list) {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  }

  solid(shape, opts) {
    const s = {
      i: this.solids.length, shape,
      x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, off: [0, 0, 0],
      sx: 0, sy: 0, sz: 0, r0: 0, r1: 0, a0: 0, a1: 0,
      move: null, style: STYLE.TILE, col: COL.porcelain, col2: COL.mint,
      hit: 0, up: 5.5, bumper: false, noStand: false, slip: false, belt: 0, launch: null, hidden: false,
      ...opts,
    };
    this.solids.push(s);
    return s;
  }

  // full width, height and depth
  box(x, top, z, w, d, o = {}) {
    const { h = 1.2, ...rest } = o;
    return this.solid(SHAPE.BOX, { x, y: top - h / 2, z, sx: w / 2, sy: h / 2, sz: d / 2, ...rest });
  }

  // a deck from z0 down to z1
  deck(z0, z1, w, o = {}) {
    const { x = 0, top = 0, ...rest } = o;
    return this.box(x, top, (z0 + z1) / 2, w, Math.abs(z0 - z1), { h: 1.4, ...rest });
  }

  // a slab whose top runs from (z0, y0) to (z1, y1)
  ramp(x, w, z0, y0, z1, y1, o = {}) {
    const { h = 1.2, ...rest } = o, run = z0 - z1, rise = y1 - y0, pitch = Math.atan2(rise, run);
    return this.solid(SHAPE.BOX, {
      x, y: (y0 + y1) / 2, z: (z0 + z1) / 2, pitch, off: [0, -h / 2, 0],
      sx: w / 2, sy: h / 2, sz: Math.sqrt(run * run + rise * rise) / 2, ...rest,
    });
  }

  disc(x, top, z, r, o = {}) {
    const { h = 1.2, ...rest } = o;
    return this.solid(SHAPE.CYL, { x, y: top - h / 2, z, sx: r, sy: h / 2, style: STYLE.COG, ...rest });
  }

  ring(x, top, z, r0, r1, a0, a1, o = {}) {
    const { h = 1.2, ...rest } = o;
    return this.solid(SHAPE.RING, { x, y: top - h / 2, z, r0, r1, a0, a1, sy: h / 2, ...rest });
  }

  ball(x, y, z, r, o = {}) {
    return this.solid(SHAPE.BALL, { x, y, z, sx: r, sy: r, noStand: true, ...o });
  }

  prop(mesh, x, y, z, o = {}) {
    this.props.push({ mesh, x, y, z, yaw: 0, scale: 1, tint: COL.red, tint2: COL.straw, follow: -1, ...o });
  }

  // low kerbs either side of a deck
  rails(z0, z1, w, o = {}) {
    const { x = 0, top = 0, h = 0.7, ...rest } = o;
    for (const s of [-1, 1]) {
      this.box(x + s * (w / 2 + 0.2), top + h, (z0 + z1) / 2, 0.5, Math.abs(z0 - z1), {
        h: h + 0.5, style: STYLE.BRASS, col: COL.brass, ...rest,
      });
    }
  }

  // a ramp with kerbs that climb or fall with it; rail: how far they stand above the ramp
  hill(x, w, z0, y0, z1, y1, o = {}) {
    const { rail = 0.7, ...rest } = o;
    const ramp = this.ramp(x, w, z0, y0, z1, y1, rest);
    for (const s of [-1, 1]) {
      this.ramp(x + s * (w / 2 + 0.2), 0.5, z0, y0 + rail, z1, y1 + rail, { h: rail + 0.6, style: STYLE.BRASS, col: COL.brass });
    }
    return ramp;
  }

  // a rotating bar you jump
  sweeper(x, top, z, { arm = 5, speed = 1.5, phase = 0, double = false, height = 0.72, col = COL.red } = {}) {
    const half = double ? arm : arm / 2;
    const bar = this.solid(SHAPE.BOX, {
      x, y: top + height - 0.24, z, sx: half, sy: 0.24, sz: 0.3, off: [double ? 0 : half + 0.5, 0, 0],
      move: { spin: { speed, phase } }, style: STYLE.STRIPE, col, col2: COL.porcelain, hit: 9, noStand: true,
    });
    this.solid(SHAPE.CYL, { x, y: top + 0.8, z, sx: 0.8, sy: 0.8, style: STYLE.COPPER, col: COL.copper, noStand: true });
    this.prop('whisk', x, top + 1.5, z, { scale: 1.1, spin: speed });
    return bar;
  }

  bumper(x, top, z, r = 0.8, col = COL.coral) {
    return this.solid(SHAPE.CYL, {
      x, y: top + 0.65, z, sx: r, sy: 0.65, bumper: true, hit: 9.5, up: 3.5, noStand: true, style: STYLE.STRIPE, col,
    });
  }

  // a ladle swinging across the path
  pendulum(x, top, z, { amp = 0.95, period = 3, phase = 0 } = {}) {
    const bowl = this.ball(x, top + 8.5, z, 1.36, {
      off: [0, -7, 0], move: { swing: { amp, period, phase } }, hit: 10, style: STYLE.COPPER, hidden: true,
    });
    this.prop('ladle', 0, 7, 0, { follow: bowl.i });
    return bowl;
  }

  // where you come back after falling, once past z
  checkpoint(z, spotZ, { x = 0, top = 0, w = 12, yaw = 0, flags = true } = {}) {
    const spots = [];
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 8; i++) spots.push([x + (i / 7 - 0.5) * w, top + 0.05, spotZ + row * 1.6]);
    }
    this.checkpoints.push({ z, spots, yaw });
    if (!flags || !this.checkpoints[this.checkpoints.length - 2]) return;
    for (const s of [-1, 1]) this.prop('pennant', x + s * (w / 2 + 2), top, spotZ, { scale: 1.2, tint: COL.teal });
  }

  startGrid(z = 12, top = 0, { dx = 3.3, dz = 2.3 } = {}) {
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) this.spawns.push([(col - 3.5) * dx + (row % 2 ? 0.5 : -0.5), top + 0.05, z - row * dz, 0]);
    }
    this.checkpoint(Infinity, z - 8, { top, w: 14 });
  }

  // A layer of the bots' route: any of `xs` (a centre, or several), up to w to either side.
  node(z, y, xs = 0, w = 2) {
    this.route.push({ z, y, xs: Array.isArray(xs) ? xs : [xs], w });
  }

  finish(lineZ, top, width) {
    this.finishZ = lineZ;
    this.box(0, top + 0.08, lineZ, width, 1.4, { h: 0.3, style: STYLE.FINISH, col: COL.porcelain, col2: COL.iron });
    this.prop('arch', 0, top, lineZ, { scale: width / 11 });
  }

  build() {
    if (this.solids.length >= 255) throw new Error(`${this.info.id}: ${this.solids.length} solids, the wire allows 254`);
    const { info, route } = this, race = info.kind === KIND.RACE;
    const respawns = race || info.kind === KIND.SCORE;
    // the kill plane follows the course down
    const killY = !race ? () => -9 : (z) => {
      if (z >= route[0].z) return route[0].y - 8;
      for (let i = 1; i < route.length; i++) {
        const a = route[i - 1], b = route[i];
        if (z >= b.z) return lerp(a.y, b.y, (a.z - z) / Math.max(1e-6, a.z - b.z)) - 8;
      }
      return route[route.length - 1].y - 8;
    };
    if (!this.checkpoints.length) this.checkpoints.push({ z: Infinity, spots: this.spawns.map((s) => s.slice(0, 3)), yaw: 0 });
    const { seed, solids, props, checkpoints, spawns, burners, finishZ, difficulty, rules } = this;
    const tune = TUNING[difficulty];
    const seen = new Set();   // a motion two solids share is slowed once
    for (const s of solids) {
      if (s.hit) s.hit *= s.bumper ? Math.sqrt(tune.hit) : tune.hit;
      if (s.move && !seen.has(s.move)) { seen.add(s.move); slowDown(s.move, tune); }
    }
    for (const p of props) {
      if (p.spin) p.spin *= tune.pace;
      if (p.roll) p.roll *= tune.pace;
    }
    return {
      ...info, limit: info.limit && Math.round(info.limit * tune.time), seed, solids, props, checkpoints, route, spawns, burners, finishZ,
      respawns, killY, difficulty, noFall: rules.noFall && respawns,
    };
  }
}

// The easier the show, the slower everything moves and the softer it knocks. Every motion is scaled alike, so
// parts timed against each other stay in step. When things fall stays as it is: that is a survival round's clock.
function slowDown(m, { pace }) {
  if (pace === 1) return;
  if (m.spin) {
    m.spin = { ...m.spin, speed: m.spin.speed * pace };
    if (m.spin.accel) m.spin.accel *= pace * pace;
  }
  if (m.swing) m.swing = { ...m.swing, period: m.swing.period / pace };
  if (m.slide) m.slide = { ...m.slide, period: m.slide.period / pace };
  if (m.shot) m.shot = { ...m.shot, period: m.shot.period / pace, flight: m.shot.flight / pace };
}

// n evenly spaced places round a circle: [x, z, angle]
export function around(n, r, turn = 0) {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU + turn;
    return [Math.cos(a) * r, Math.sin(a) * r, a];
  });
}

// yaw that faces (x, z) from the spawn at (sx, sz)
export const facing = (sx, sz, x = 0, z = 0) => Math.atan2(sx - x, sz - z);
