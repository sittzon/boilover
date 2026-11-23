// A bot plays by the same rules as a person: it only presses buttons. At edges and near hazards it tries its options
// on the real physics first (as well as its skill allows), so it reads any level it is given a route through.
import { MODE, PHYS, seconds } from '../config.js';
import { KIND } from '../levels/builder.js';
import { mulberry32 } from '../../engine/core/math.js';
import { action, inputAt, trial } from './actions.js';
import { createGoal } from './goals.js';
import { TUNING, DIFFICULTY } from '../levels/difficulty.js';

const STAND = action(0, 0);
const turn = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];

// simulation steps a room may spend on trials in one tick
export class ThinkBudget {
  constructor(perTick = 520) { this.perTick = perTick; this.left = perTick; }
  refill() { this.left = Math.min(this.perTick, this.left + this.perTick); }
}

export class BotBrain {
  constructor(id, seed) {
    this.id = id;
    this.rng = mulberry32((seed ^ Math.imul(id + 1, 0x9e3779b1)) >>> 0);
    const r = this.rng;
    this.base = {
      skill: 0.25 + 0.75 * r(), pace: 0.86 + 0.14 * r(), lane: r() * 2 - 1, lean: r() * 2 - 1,
      bold: r(), react: 6 + Math.floor(r() * 7),
    };
    this.traits = this.base;
    this.input = { mx: 0, mz: 0, buttons: 0 };
    this.target = { x: 0, y: 0, z: 0, hold: false };
    this.reset(null);
  }

  // an easier show plays its bots slower, clumsier and later to react, so a child can beat them
  reset(level) {
    const { pace, skill, bold, react } = TUNING[level?.difficulty ?? DIFFICULTY.HARD].bot, b = this.base;
    this.traits = { ...b, pace: b.pace * pace, skill: b.skill * skill, bold: b.bold * bold, react: b.react + react };
    this.goal = level && createGoal(level, this.traits, this.rng);
    this.level = level;
    this.action = STAND;
    this.began = 0;
    this.waiting = 0;
    this.markX = this.markZ = 0;
    this.markAt = 0;
    this.sleepUntil = level ? Math.floor(this.rng() * 22) : 0;   // reaction to the start
  }

  control(body, tick, field, budget, others) {
    const out = this.input;
    if (tick < this.sleepUntil || !this.goal) return inputAt(STAND, 0, out);
    const k = tick - this.began;
    const free = body.mode === MODE.NORMAL || body.mode === MODE.BLAST;
    if (free && budget.left > 0) {
      if (body.grounded && k >= this.action.ticks && !(this.action.air && k < 5)) this.decide(body, tick, field, budget, others);
      else if (!body.grounded && k >= 10 && body.vy < -3 && (tick + this.id) % 9 === 0) this.recover(body, tick, field, budget);
    }
    return inputAt(this.action, tick - this.began, out);
  }

  commit(a, tick) {
    this.action = a;
    this.began = tick;
  }

  decide(body, tick, field, budget, others) {
    const { rng, traits, target: to } = this;
    this.goal.update(body, tick, field, to);
    let dx = to.x - body.x, dz = to.z - body.z;
    const dist = Math.sqrt(dx * dx + dz * dz);

    if (this.level.kind !== KIND.RACE && this.shove(body, tick, field, budget, others)) return;
    if (to.hold && dist < 1.1) {
      this.waiting = 0;
      this.markAt = tick;
      return this.avoid(body, tick, field, budget, 0, 0, traits.react);
    }
    if (dist > 1e-3) { dx /= dist; dz /= dist; }
    if (this.isStuck(body, tick)) return this.unstick(body, tick, dx, dz);

    const speed = Math.sqrt((body.vx + body.gx) ** 2 + (body.vz + body.gz) ** 2);
    const ahead = Math.min(dist + 0.3, 0.9 + speed * 0.085), ax = body.x + dx * ahead, az = body.z + dz * ahead;
    const floor = field.floor(ax, az, body.y + 4, body.y - 2.6, tick + 5);
    if (!floor) return this.leap(body, tick, field, budget, dx, dz, dist);

    const rise = floor.y - body.y;
    if (rise > 1.65) return this.wait(body, tick, field, dx, dz);
    // a step up; a slope is just walked
    if (rise > 0.3 && (!floor.solid.pitch || rise > 0.9)) return this.commit(action(dx, dz, { jumpAt: 0, ticks: 20, air: true }), tick);
    this.waiting = 0;
    const gain = traits.pace * Math.min(1, to.hold ? dist / 1.5 : 1);
    this.avoid(body, tick, field, budget, dx * gain, dz * gain, body.slip ? 4 : traits.react);
  }

  // walk, unless that gets hit
  avoid(body, tick, field, budget, mx, mz, ticks) {
    const walk = action(mx, mz, { ticks });
    if (this.rng() > this.traits.skill || !this.hazardNear(body, field, tick)) return this.commit(walk, tick);
    const look = 26;
    const safe = (a) => {
      const r = trial(body, a, tick, field, look, this.id);
      budget.left -= r.steps;
      return !r.stunned && !r.fell;
    };
    if (safe(walk)) return this.commit(walk, tick);
    const options = [action(mx, mz, { jumpAt: 0, ticks: 26, air: true })];
    if (mx || mz) options.push(action(0, 0, { ticks }), action(...turn(mx, mz, this.traits.lane < 0 ? 1.2 : -1.2), { ticks }));
    else options.push(action(this.traits.lane, this.traits.lean, { ticks }));
    for (const a of options) if (safe(a)) return this.commit(a, tick);
    this.commit(options[0], tick);
  }

  hazardNear(body, field, tick) {
    for (const s of field.around(body.x, body.z)) {
      if (!s.hit || !s.move) continue;
      const p = field.pose(s, tick), range = Math.max(s.sx, s.sy, s.sz) + 6;
      const dx = p[9] - body.x, dy = p[10] - body.y, dz = p[11] - body.z;
      if (Math.abs(dy) < 8 && dx * dx + dz * dz < range * range) return true;
    }
    return false;
  }

  leap(body, tick, field, budget, dx, dz, dist) {
    const full = body.charge >= PHYS.chargeTicks, options = [action(dx, dz, { jumpAt: 0, ticks: 14, air: true })];
    if (dist < 4.5) options.push(action(dx, dz, { ticks: 14, air: true }));
    if (full) {
      options.push(action(dx, dz, { jumpAt: 0, blastAt: 20, ticks: 22, air: true }));
      if (this.waiting < 2) options.push(action(dx, dz, { jumpAt: 0, blastAt: 7, ticks: 10, air: true }));
    } else {
      options.push(action(dx * 0.6, dz * 0.6, { jumpAt: 0, ticks: 14, air: true }));
    }
    // the careless just go
    if (this.waiting === 0 && this.rng() > this.traits.skill + 0.45) return this.commit(options[0], tick);
    for (const a of options) {
      const r = trial(body, a, tick, field, 84, this.id);
      budget.left -= r.steps;
      if (r.fell || r.stunned || !r.landed) continue;
      const left = Math.hypot(this.target.x - r.x, this.target.z - r.z);
      if (left > dist + 1 && this.target.z < body.z - 1 && r.z > body.z - 0.8) continue;
      this.waiting = 0;
      return this.commit(a, tick);
    }
    this.wait(body, tick, field, dx, dz);
  }

  wait(body, tick, field, dx, dz) {
    this.markAt = tick;   // waiting is not being stuck
    if (++this.waiting > 24) {
      this.waiting = 1;
      this.goal.giveUp(body, tick, field);
      if (this.rng() < 0.3) return this.commit(action(dx, dz, { jumpAt: 0, blastAt: 20, ticks: 24, air: true }), tick);
    }
    this.commit(action(0, 0, { ticks: 9 + Math.floor(this.rng() * 4) }), tick);
  }

  recover(body, tick, field, budget) {
    if (body.charge < PHYS.chargeTicks || this.rng() > this.traits.skill + 0.2) return;
    if (field.floor(body.x + body.vx * 0.25, body.z + body.vz * 0.25, body.y + 0.5, body.y - 9, tick + 15)) return;
    this.goal.update(body, tick, field, this.target);
    const dx = this.target.x - body.x, dz = this.target.z - body.z, l = Math.sqrt(dx * dx + dz * dz) || 1;
    this.commit(action(dx / l, dz / l, { blastAt: 0, ticks: 8, air: true }), tick);
    budget.left -= 4;
  }

  // a rival in reach, and somewhere to land afterwards
  shove(body, tick, field, budget, others) {
    if (!others || body.charge < PHYS.chargeTicks || this.rng() > this.traits.bold * 0.12) return false;
    let tx = 0, tz = 0, nearest = Infinity;
    for (let i = 0; i < others.length; i += 3) {
      const dx = others[i] - body.x, dy = others[i + 1] - body.y, dz = others[i + 2] - body.z, d2 = dx * dx + dz * dz;
      if (d2 > 6 || d2 < 0.2 || d2 >= nearest || Math.abs(dy) > 0.8) continue;
      tx = dx; tz = dz; nearest = d2;
    }
    if (nearest === Infinity) return false;
    const d = Math.sqrt(nearest), a = action(tx / d, tz / d, { blastAt: 0, ticks: 24, air: true });
    const r = trial(body, a, tick, field, 70, this.id);
    budget.left -= r.steps;
    if (r.fell || r.stunned || !r.landed) return false;
    this.commit(a, tick);
    return true;
  }

  isStuck(body, tick) {
    if (tick - this.markAt < seconds(1.1)) return false;
    const moved = Math.hypot(body.x - this.markX, body.z - this.markZ);
    this.markX = body.x; this.markZ = body.z; this.markAt = tick;
    return moved < 1.2;
  }

  unstick(body, tick, dx, dz) {
    const [sx, sz] = turn(dx, dz, (this.rng() < 0.5 ? 1 : -1) * (0.8 + this.rng() * 1.1));
    this.commit(action(sx, sz, { jumpAt: this.rng() < 0.7 ? 0 : -1, ticks: 26, air: true }), tick);
  }
}
