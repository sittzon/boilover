// The player's own kettle: simulated ahead of the server on the same tick-stamped inputs, corrected by each snapshot.
import { MODE, TICK_MS, DT } from '../../shared/config.js';
import { createBody, copyBody } from '../../shared/body.js';
import { step, IDLE } from '../../shared/physics.js';
import { INPUT_REDUNDANCY, visible, writeInputs } from '../../shared/protocol.js';
import { absorbError, decayError } from '../../engine/client/predict.js';
import { clamp, lerp, lerpAngle } from '../../engine/core/math.js';

const RING = 256;
const MARGIN = { low: 2, high: 6 };   // ticks our inputs should reach the server early
const SNAP_DISTANCE = 3;
const STALE_MARGIN = -90;

export class SelfPlayer {
  constructor() {
    this.body = createBody();
    this.before = createBody();        // one tick earlier, to draw between
    this.inputs = Array.from({ length: RING }, () => ({ tick: -1, mx: 0, mz: 0, buttons: 0 }));
    this.offset = [0, 0, 0];
    this.others = [];
    this.out = { x: 0, y: 0, z: 0, yaw: 0 };
    this.lead = 4;
    this.clock = 0;
    this.tick = 0;                     // the last room tick simulated
    this.active = false;
    this.synced = false;
  }

  reset() {
    this.active = false;
    this.body.mode = this.before.mode = MODE.GONE;
    this.offset.fill(0);
  }

  inputAt(tick) {
    const i = this.inputs[tick & (RING - 1)];
    return i.tick === tick ? i : IDLE;
  }

  // where everyone else near would be at `tick`, from the newest snapshot
  neighbours(snap, id, tick) {
    const { others, body: b } = this, dt = (tick - 1 - snap.tick) * DT;
    others.length = 0;
    for (const p of snap.players.values()) {
      if (p.id === id || !visible(p)) continue;
      const x = p.x + p.vx * dt, z = p.z + p.vz * dt;
      if (Math.abs(x - b.x) < 2.5 && Math.abs(z - b.z) < 2.5) others.push(x, p.y, z);
    }
    return others;
  }

  // round: { start, field }
  correct(snap, id, round, rttTicks) {
    if (!snap.self || !round) { this.reset(); return; }
    const { body, before, offset } = this, hadMode = body.mode, was = this.active;
    const { x, y, z } = body;
    copyBody(body, snap.self);
    body.support = -1;
    copyBody(before, body);
    if (!was) {
      this.active = true;
      if (!this.synced) {
        this.synced = true;
        this.lead = Math.ceil(rttTicks / 2) + 4;
      }
      if (this.tick < snap.tick || this.tick > snap.tick + RING / 2) {
        this.tick = snap.tick;
        this.clock = snap.tick + 1;
      }
    } else if (this.tick < snap.tick || this.tick > snap.tick + RING / 2) {
      this.tick = snap.tick;
      this.clock = snap.tick + 1;
    }
    for (let t = snap.tick + 1; t <= this.tick; t++) {
      copyBody(before, body);
      step(body, this.inputAt(t), t - round.start, round.field, id, this.neighbours(snap, id, t));
    }
    if (!was || (hadMode === MODE.RESPAWN) !== (body.mode === MODE.RESPAWN) || hadMode === MODE.GONE) offset.fill(0);
    else absorbError(offset, x - body.x, y - body.y, z - body.z, SNAP_DISTANCE);

    // steer how far ahead we run by how early our inputs arrive
    if (snap.margin < STALE_MARGIN) return;   // it has had no inputs from us yet: nothing to judge by
    if (snap.margin < MARGIN.low) this.lead += Math.min(2, (MARGIN.low - snap.margin) * 0.15);
    else if (snap.margin > MARGIN.high) this.lead -= 0.08;
    this.lead = clamp(this.lead, 1, 60);
  }

  // Steps up to now and sends what it used. sample(): the input for a tick; onStep(before, after): what to play.
  advance({ dt, serverTick, id, round, snap, sample, send, onStep }) {
    const target = serverTick + this.lead;
    this.clock += (dt * 1000) / TICK_MS;
    const error = target - this.clock;
    if (Math.abs(error) > 20) this.clock = target;
    else this.clock += error * Math.min(1, dt * 3);
    let last = Math.floor(this.clock);
    if (!this.active || !round || !snap) {
      this.tick = last;
      return;
    }
    if (this.tick - last > 24) this.tick = Math.max(last, snap.tick);   // the clock went back
    if (last - this.tick > 24) this.tick = last - 24;   // after a stall: do not spend it all in one frame
    const from = this.tick;
    while (this.tick < last) {
      const tick = ++this.tick, slot = this.inputs[tick & (RING - 1)], input = sample();
      slot.tick = tick; slot.mx = input.mx; slot.mz = input.mz; slot.buttons = input.buttons;
      copyBody(this.before, this.body);
      step(this.body, slot, tick - round.start, round.field, id, this.neighbours(snap, id, tick));
      onStep?.(this.before, this.body, slot, tick - round.start);
    }
    if (this.tick > from) {
      const count = Math.min(16, this.tick - from + INPUT_REDUNDANCY - 1), list = [];
      for (let t = this.tick - count + 1; t <= this.tick; t++) list.push(this.inputAt(t));
      send(writeInputs(this.tick, list));
    }
  }

  get alpha() { return clamp(this.clock - this.tick, 0, 1); }

  // the level tick the world is drawn at: the one this kettle is drawn at
  drawTick(round) {
    return (this.active ? this.tick : Math.floor(this.clock)) + this.alpha - round.start;
  }

  decay(dt) { decayError(this.offset, Math.exp(-dt * 11)); }

  position() {
    const { before: a, body: b, offset, out } = this;
    const jumped = Math.abs(b.x - a.x) + Math.abs(b.z - a.z) > 2;
    const t = jumped ? 1 : this.alpha;
    out.x = lerp(a.x, b.x, t) + offset[0];
    out.y = lerp(a.y, b.y, t) + offset[1];
    out.z = lerp(a.z, b.z, t) + offset[2];
    out.yaw = lerpAngle(a.yaw, b.yaw, t);
    return out;
  }
}
