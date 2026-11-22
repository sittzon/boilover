// One round being played: bodies, who controls them, contact between players, and the rule that ends it.
import { MODE, STATUS, PHYS as P, INTRO_TICKS, COUNTDOWN_TICKS, E } from '../config.js';
import { createBody, resetBody, roundBody } from '../body.js';
import { Field } from '../field.js';
import { step, IDLE } from '../physics.js';
import { buildLevel, THROUGH } from '../levels/index.js';
import { KIND } from '../levels/builder.js';
import { mulberry32 } from '../../engine/core/math.js';
import { RULES } from './rules.js';

// how many go through, scaled from a full show to the field that started this round
export function targetFor(index, starters) {
  if (index === THROUGH.length - 1 || starters <= 1) return 1;
  const full = index ? THROUGH[index - 1] : 64;
  return Math.max(1, Math.min(starters - 1, Math.round((THROUGH[index] * starters) / full)));
}

export class Round {
  // players: { id, brain }; emit(type, a, b): events; budget: the bots' ThinkBudget
  constructor({ index, seed, players, budget, emit }) {
    this.index = index;
    this.seed = seed;
    this.level = buildLevel(index, seed);
    this.field = new Field(this.level);
    this.rule = RULES[this.level.kind];
    this.budget = budget;
    this.emit = emit;
    this.tick = -(INTRO_TICKS + COUNTDOWN_TICKS);
    this.target = targetFor(index, players.length);
    this.qualified = [];
    this.out = [];
    this.playing = players.length;
    this.over = false;
    this.entries = players.map((player) => {
      player.brain.reset(this.level);
      return { id: player.id, player, body: createBody(), status: STATUS.PLAYING, score: 0, input: IDLE, near: [] };
    });
    this.byId = new Map(this.entries.map((e) => [e.id, e]));
    this.placeAtStart();
  }

  placeAtStart() {
    const { spawns, kind } = this.level, n = this.entries.length, rng = mulberry32(this.seed + 3);
    let spots;
    if (kind === KIND.RACE) spots = spawns.slice(spawns.length - n);          // the front rows
    else if (kind === KIND.FINAL) spots = spawns.slice(0, n);
    else spots = Array.from({ length: n }, (_, i) => spawns[Math.floor((i * spawns.length) / n)]);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [spots[i], spots[j]] = [spots[j], spots[i]];
    }
    this.entries.forEach((e, i) => resetBody(e.body, ...spots[i]));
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
      if (this.rule.update(this)) {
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
      for (const b of this.entries) {
        const B = b.body;
        if (b === a || B.safe || (B.mode !== MODE.NORMAL && B.mode !== MODE.LAUNCH)) continue;
        const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z;
        if (dx * dx + dz * dz > P.bashRange * P.bashRange || Math.abs(dy) > 1.2 || dx * A.vx + dz * A.vz <= 0) continue;
        const ux = A.vx / speed, uz = A.vz / speed;
        Object.assign(B, { vx: ux * P.bashSpeed + B.gx, vy: P.bashUp, vz: uz * P.bashSpeed + B.gz, gx: 0, gy: 0, gz: 0 });
        Object.assign(B, { grounded: 0, slip: 0, hopped: 0, coyote: 0, mode: MODE.STUN, timer: P.stunTicks, support: -1 });
        roundBody(B);
        A.vx *= 0.3; A.vz *= 0.3;
        A.mode = MODE.NORMAL; A.timer = 0;
        roundBody(A);
        this.emit(E.BASH, a.id, b.id);
        break;
      }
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

  eliminate(e) {
    if (e.status !== STATUS.PLAYING) return;
    this.playing--;
    e.status = STATUS.OUT;
    this.out.push(e);
    e.body.mode = MODE.GONE;
    this.emit(E.OUT, e.id, this.playing);
  }
}
