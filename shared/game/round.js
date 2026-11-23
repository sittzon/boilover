// One round being played: bodies, who controls them, contact between players, and the rule that ends it.
import { MODE, STATUS, MAX_PLAYERS, PHYS as P, INTRO_TICKS, COUNTDOWN_TICKS, E } from '../config.js';
import { createBody, resetBody, roundBody } from '../body.js';
import { Field } from '../field.js';
import { step, IDLE } from '../physics.js';
import { buildLevel, isFinal, THROUGH } from '../levels/index.js';
import { KIND } from '../levels/builder.js';
import { cleanRules } from '../levels/difficulty.js';
import { mulberry32 } from '../../engine/core/math.js';
import { RULES } from './rules.js';

// How many go through. A full show of 64 follows THROUGH. A smaller one takes the same curve down to a final of
// about the square root of the show, never under two: a round with nobody to spare sends everybody through.
export function targetFor(index, starters, show = MAX_PLAYERS) {
  if (isFinal(index) || starters <= 1) return 1;
  const last = THROUGH[THROUGH.length - 2], finalists = show < 2 ? 1 : Math.max(2, Math.round(Math.sqrt(show)));
  const share = (THROUGH[index] - last) / (MAX_PLAYERS - last);
  return Math.min(starters, Math.round(finalists + (show - finalists) * share));
}

export class Round {
  // index: the place in the show; level: which round (into ROUNDS), built to rules { difficulty, noFall }
  // players: { id, brain }; show: how many started the show; emit(type, a, b): events; budget: the bots' ThinkBudget
  constructor({ index, level = index, rules, seed, players, show = MAX_PLAYERS, budget, emit }) {
    this.index = index;
    this.final = isFinal(index);
    this.seed = seed;
    this.levelIndex = level;
    this.rules = cleanRules(rules);
    this.level = buildLevel(level, seed, this.rules);
    this.field = new Field(this.level);
    this.rule = RULES[this.level.kind];
    this.budget = budget;
    this.emit = emit;
    this.tick = -(INTRO_TICKS + COUNTDOWN_TICKS);
    this.target = targetFor(index, players.length, show);
    this.open = !this.final && this.target >= players.length;   // nobody goes home from this one
    this.deserted = false;
    this.qualified = [];
    this.out = [];
    this.playing = players.length;
    this.over = false;
    this.entries = players.map((player) => {
      player.brain.reset(this.level);
      return { id: player.id, player, body: createBody(), status: STATUS.PLAYING, score: 0, heat: 0, lot: 0, input: IDLE, near: [] };
    });
    this.byId = new Map(this.entries.map((e) => [e.id, e]));
    this.placeAtStart();
  }

  placeAtStart() {
    const { spawns, kind, fillSpawns } = this.level, n = this.entries.length, rng = mulberry32(this.seed + 3);
    let spots;
    if (kind === KIND.RACE) {
      // the front rows; a handful stand in the middle of the first
      const from = spawns.length - (n < 8 ? Math.ceil((8 + n) / 2) : n);
      spots = spawns.slice(from, from + n);
    } else if (fillSpawns) {
      // the first eight spots are a ring: a handful spread round it
      spots = n < 8 ? Array.from({ length: n }, (_, i) => spawns[Math.floor((i * 8) / n)]) : spawns.slice(0, n);
    }
    else spots = Array.from({ length: n }, (_, i) => spawns[Math.floor((i * spawns.length) / n)]);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    this.entries.forEach((e, i) => {
      e.lot = rng();            // settles a dead heat, so a low id is no advantage
      resetBody(e.body, ...spots[i]);
    });
  }

  // control(entry): the input of a person's kettle this tick, or null for the bot to drive it
  update(control) {
    if (this.over) return;
    this.budget.refill();
    this.gatherNeighbours();
    const { entries, tick, field, budget } = this, n = entries.length;
    for (let k = 0; k < n; k++) {
      // start at a different bot each tick, so the budget does not starve the same ones
      const e = entries[(k + tick * 7 + n * 1e6) % n];
      if (e.body.mode === MODE.GONE) continue;
      e.input = control(e) || (tick < 0 ? IDLE : e.player.brain.control(e.body, tick, field, budget, e.near));
    }
    for (const e of entries) step(e.body, e.input, tick, field, e.id, e.near);
    if (tick >= 0) {
      this.bash();
      if (this.rule.update(this) || (this.final && this.deserted && this.playing <= 1)) {
        this.rule.finish(this);
        this.over = true;
      }
    }
    this.tick++;
  }

  // positions as they were at the start of the tick, so the order players step in does not matter
  gatherNeighbours() {
    const live = this.entries.filter((e) => e.body.mode !== MODE.GONE && e.body.mode !== MODE.RESPAWN);
    for (const e of this.entries) e.near.length = 0;
    for (let i = 0; i < live.length; i++) {
      const a = live[i].body;
      for (let j = i + 1; j < live.length; j++) {
        const b = live[j].body, dx = a.x - b.x;
        if (dx > 2.5 || dx < -2.5) continue;
        const dz = a.z - b.z;
        if (dz > 2.5 || dz < -2.5) continue;
        live[i].near.push(b.x, b.y, b.z);
        live[j].near.push(a.x, a.y, a.z);
      }
    }
  }

  bash() {
    for (const a of this.entries) {
      const A = a.body;
      if (A.mode !== MODE.BLAST || P.blastTicks - A.timer < 1) continue;
      const speed = Math.sqrt(A.vx * A.vx + A.vz * A.vz);
      if (speed < 5) continue;
      let b = null, nearest = Infinity;
      for (const other of this.entries) {
        const O = other.body;
        if (other === a || O.safe || (O.mode !== MODE.NORMAL && O.mode !== MODE.LAUNCH)) continue;
        const dx = O.x - A.x, dy = O.y - A.y, dz = O.z - A.z, d2 = dx * dx + dz * dz;
        if (d2 > P.bashRange * P.bashRange || d2 >= nearest || Math.abs(dy) > 1.2 || dx * A.vx + dz * A.vz <= 0) continue;
        b = other; nearest = d2;
      }
      if (!b) continue;
      const B = b.body, ux = A.vx / speed, uz = A.vz / speed;
      Object.assign(B, { vx: ux * P.bashSpeed + B.gx, vy: P.bashUp, vz: uz * P.bashSpeed + B.gz, gx: 0, gy: 0, gz: 0 });
      Object.assign(B, { grounded: 0, slip: 0, hopped: 0, coyote: 0, mode: MODE.STUN, timer: P.stunTicks, support: -1 });
      roundBody(B);
      A.vx *= 0.3; A.vz *= 0.3;
      A.mode = MODE.NORMAL; A.timer = 0;
      roundBody(A);
      this.emit(E.BASH, a.id, b.id);
    }
  }

  qualify(e) {
    if (e.status === STATUS.QUALIFIED) return;
    if (e.status === STATUS.PLAYING) this.playing--;
    else this.out.splice(this.out.indexOf(e), 1);
    e.status = STATUS.QUALIFIED;
    this.qualified.push(e);
    e.body.mode = MODE.GONE;
    this.emit(E.QUALIFY, e.id, this.qualified.length);
  }

  // left for good, with no bot to take over
  forfeit(e) {
    if (this.over || e.status !== STATUS.PLAYING) return;
    this.eliminate(e);
    this.out.pop();             // never topped up from
    this.deserted = true;
    this.target = Math.min(this.target, this.qualified.length + this.playing + this.out.length);
  }

  eliminate(e) {
    if (e.status !== STATUS.PLAYING) return;
    this.playing--;
    e.status = STATUS.OUT;
    this.out.push(e);
    e.body.mode = MODE.GONE;
    this.emit(E.OUT, e.id, this.playing);
  }
}
