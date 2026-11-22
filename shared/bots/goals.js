// Where a bot is trying to get to, by kind of round. Each goal writes { x, y, z, hold } (hold: stay once there).
import { seconds, DT } from '../config.js';
import { KIND } from '../levels/builder.js';
import { HOB, litHobs, spellAt } from '../levels/hot-plates.js';
import { DROP_WARN, toWorld } from '../motion.js';

export function createGoal(level, traits, rng) {
  if (level.kind === KIND.RACE) return new RaceGoal(level, traits, rng);
  if (level.kind === KIND.SCORE) return new HobGoal(level, traits, rng);
  return new RefugeGoal(level, traits, rng);
}

class RaceGoal {
  constructor(level, traits, rng) {
    this.route = level.route;
    this.traits = traits;
    this.rng = rng;
    this.at = -1;
    this.x = 0;
  }

  update(body, tick, field, out) {
    let i = 0;
    while (i < this.route.length - 1 && body.z <= this.route[i].z + 0.8) i++;
    if (i !== this.at) { this.at = i; this.choose(body.x); }
    const n = this.route[i];
    out.x = this.x; out.y = n.y; out.z = n.z; out.hold = false;
  }

  // a lane: mostly the one nearest, sometimes another
  choose(fromX) {
    const { xs, w } = this.route[this.at];
    let best = xs[0], bestCost = Infinity;
    for (const x of xs) {
      const cost = Math.abs(x - fromX) + this.rng() * 9;
      if (cost < bestCost) { bestCost = cost; best = x; }
    }
    this.x = best + (this.traits.lane * 0.65 + (this.rng() - 0.5) * 0.5) * w;
  }

  // the way it was going does not work out: try another
  giveUp(body) {
    if (this.at < 0) return;
    const { xs, w } = this.route[this.at];
    this.x = xs[Math.floor(this.rng() * xs.length)] + (this.rng() - 0.5) * 2 * w;
  }
}

class HobGoal {
  constructor(level, traits, rng) {
    this.level = level;
    this.traits = traits;
    this.rng = rng;
    this.spell = -1;
    this.hob = null;
    this.ox = this.oz = 0;
    this.notice = Math.round((1 - traits.skill) * seconds(1.2));
  }

  update(body, tick, field, out) {
    const spell = spellAt(tick + HOB.warn - this.notice);
    if (spell !== this.spell) { this.spell = spell; this.choose(body); }
    const h = this.hob;
    out.x = h.x + this.ox; out.y = h.y; out.z = h.z + this.oz;
    out.hold = true;
  }

  choose(body) {
    let best = Infinity;
    for (const i of litHobs(this.level, this.spell)) {
      const h = this.level.burners[i], cost = Math.hypot(h.x - body.x, h.z - body.z) + this.rng() * 14;
      if (cost < best) { best = cost; this.hob = h; }
    }
    const a = this.rng() * 6.283, r = Math.sqrt(this.rng()) * this.hob.r * 0.72;
    this.ox = Math.cos(a) * r; this.oz = Math.sin(a) * r;
  }

  giveUp(body) { this.choose(body); }
}

const P = [0, 0, 0];

class RefugeGoal {
  constructor(level, traits, rng) {
    this.places = [];
    for (const s of level.solids) {
      for (const [x, z] of s.perches || []) this.places.push({ s, x, z, bias: 0 });
    }
    this.traits = traits;
    this.rng = rng;
    this.place = null;
    // how long before a piece falls this bot notices it shaking
    this.sees = DROP_WARN * (0.2 + 0.8 * traits.skill);
  }

  doomed(s, tick) {
    return s.move?.drop !== undefined && tick * DT > s.move.drop - this.sees;
  }

  update(body, tick, field, out) {
    const under = body.support >= 0 ? field.solids[body.support] : null;
    if (!this.place || this.doomed(this.place.s, tick) || (under && this.doomed(under, tick) && this.place.s === under)) {
      this.choose(body, tick, field);
    } else if (this.rng() < 0.012) {
      this.choose(body, tick, field);   // wanders
    }
    const p = this.place;
    if (!p) { out.x = body.x; out.y = body.y; out.z = body.z; out.hold = true; return; }
    toWorld(field.pose(p.s, tick + 12), p.x, p.s.sy, p.z, P);
    out.x = P[0] + this.traits.lane * 0.9; out.y = P[1]; out.z = P[2] + this.traits.lean * 0.9;
    out.hold = true;
  }

  choose(body, tick, field, avoid = null) {
    let best = Infinity, pick = null;
    for (const p of this.places) {
      if (p === avoid || this.doomed(p.s, tick)) continue;
      toWorld(field.pose(p.s, tick + 24), p.x, p.s.sy, p.z, P);
      if (P[1] < body.y - 6) continue;
      const cost = Math.hypot(P[0] - body.x, P[2] - body.z) + this.rng() * 4.5;
      if (cost < best) { best = cost; pick = p; }
    }
    this.place = pick;
  }

  giveUp(body, tick, field) { this.choose(body, tick, field, this.place); }
}
