// The wire: every message written and read in one file.
import { Writer } from '../engine/wire/codec.js';
import { TAU } from '../engine/core/math.js';
import { C, S, VERSION, MODE, BOTS_FILL } from './config.js';
import { readBody, writeBody, createBody } from './body.js';
import { packRules, unpackRules } from './levels/difficulty.js';

export const NONE = 255;
export const INPUT_REDUNDANCY = 3;
const CODE = /^[A-Z0-9]{4,5}$/;

// -- client -> server ------------------------------------------------------------------------------------------------

// resume: only take back the seat the token holds, never a new one
// rules: { difficulty, noFall } for a room this opens
export function writeHello({ token = '', name = '', kind = 0, code = '', round = 0, resume = false, bots = BOTS_FILL, rules, look }) {
  return new Writer(96).u8(C.HELLO).u8(VERSION).str(token).str(name).u8(kind).str(code).u8(round).u8(resume ? 1 : 0).u8(bots)
    .u8(packRules(rules)).u8(look.body).u8(look.trim).u8(look.hat).bytes();
}

export function readHello(r) {
  const version = r.u8();
  if (version !== VERSION) return { version };   // an older client's hello may be laid out differently
  const token = r.str(), name = r.str(), kind = r.u8(), code = r.str().toUpperCase(), round = r.u8();
  const resume = !!r.u8(), bots = r.u8(), rules = unpackRules(r.u8());
  return { version, token, name, kind, code: CODE.test(code) ? code : '', badCode: !!code && !CODE.test(code), round, resume, bots, rules,
    look: { body: r.u8(), trim: r.u8(), hat: r.u8() } };
}

// inputs: consecutive ticks, oldest first, the last one for `newest`
export function writeInputs(newest, inputs) {
  const w = new Writer(6 + inputs.length * 3).u8(C.INPUT).u32(newest).u8(inputs.length);
  for (const i of inputs) w.i8(i.mx * 127).i8(i.mz * 127).u8(i.buttons);
  return w.bytes();
}

export function readInputs(r, each) {
  const newest = r.u32(), n = r.u8();
  if (n > 16) throw new RangeError('too many inputs');
  for (let i = 0; i < n; i++) {
    let mx = Math.max(-127, r.i8()) / 127, mz = Math.max(-127, r.i8()) / 127;
    const length = Math.sqrt(mx * mx + mz * mz);
    // no diagonal speed-up from a modified client (rounding alone never passes 1.01)
    if (length > 1.01) { mx /= length; mz /= length; }
    each(newest - n + 1 + i, mx, mz, r.u8() & 3);
  }
  return newest;
}

export const command = (type, arg = 0) => new Writer(3).u8(type).u8(arg).bytes();
// bots, rules: the settings on the screen when it was pressed, so nobody OKs ones they have not seen
export const writeReady = (ready, bots, rules) => new Writer(4).u8(C.READY).u8(ready ? 1 : 0).u8(bots).u8(packRules(rules)).bytes();
export const writeRules = (rules) => command(C.RULES, packRules(rules));

// -- server -> client ------------------------------------------------------------------------------------------------

export function writeWelcome({ id, tick, token, kind, code }) {
  return new Writer(64).u8(S.WELCOME).u8(id).u32(tick).str(token).u8(kind).str(code).bytes();
}
export const readWelcome = (r) => ({ id: r.u8(), tick: r.u32(), token: r.str(), kind: r.u8(), code: r.str() });

export const writeKick = (reason) => new Writer(64).u8(S.KICK).str(reason).bytes();
export const writePong = (time, tick) => new Writer(17).u8(S.PONG).f64(time).f64(tick).bytes();

export function writeRoster(hostId, bots, rules, players) {
  const w = new Writer(2048).u8(S.ROSTER).u8(hostId).u8(bots).u8(packRules(rules)).u8(players.length);
  for (const p of players) {
    w.u8(p.id).u8((p.bot ? 1 : 0) | (p.conn ? 2 : 0) | (p.ready ? 4 : 0)).str(p.name).u8(p.look.body).u8(p.look.trim).u8(p.look.hat);
  }
  return w.bytes();
}

export function readRoster(r) {
  const host = r.u8(), bots = r.u8(), rules = unpackRules(r.u8()), n = r.u8(), players = new Map();
  for (let i = 0; i < n; i++) {
    const id = r.u8(), flags = r.u8();
    players.set(id, { id, bot: !!(flags & 1), online: !!(flags & 2), ready: !!(flags & 4), name: r.str(), look: { body: r.u8(), trim: r.u8(), hat: r.u8() } });
  }
  return { host, bots, rules, players };
}

// index: the place in the show; level: which round; start: the room tick at which the level tick is 0
export function writeRound({ index, level, rules, seed, start, target, ids }) {
  const w = new Writer(96).u8(S.ROUND).u8(index).u8(level).u8(packRules(rules)).u32(seed).u32(start).u8(target).u8(ids.length);
  for (const id of ids) w.u8(id);
  return w.bytes();
}

export function readRound(r) {
  const index = r.u8(), level = r.u8(), rules = unpackRules(r.u8()), seed = r.u32(), start = r.u32(), target = r.u8(), ids = [];
  for (let n = r.u8(); n > 0; n--) ids.push(r.u8());
  return { index, level, rules, seed, start, target, ids };
}

export function readEvents(r) {
  const tick = r.u32(), out = [];
  for (let n = r.u16(); n > 0; n--) out.push({ tick, type: r.u8(), a: r.u8(), b: r.u8() });
  return out;
}

// -- snapshots: the receiver's own part, then the part every client shares ------------------------------------------

export function writeSelf(w, entry, margin) {
  w.u8(entry ? 1 : 0);
  if (!entry) return;
  w.i8(margin);
  writeBody(w, entry.body);
}

export function writeShared(w, { phase, timer, round, winner }) {
  w.reset().u8(phase).u16(Math.max(0, timer)).u8(winner);
  if (!round) { w.u8(0).u8(0).u8(0).u8(0); return w.bytes(); }
  w.u8(round.qualified.length).u8(round.target).u8(round.playing).u8(round.entries.length);
  for (const e of round.entries) {
    const b = e.body, riding = b.grounded && b.support >= 0 && round.level.solids[b.support].move;
    const vx = b.vx + b.gx, vy = b.vy + b.gy, vz = b.vz + b.gz;
    w.u8(e.id).u8(b.mode | (e.status << 3) | (b.grounded << 5) | (b.slip << 6)).pos(b.x).pos(b.y).pos(b.z)
      .i8(vx * 4).i8(vy * 4).i8(vz * 4)
      .u8(Math.round((b.yaw / TAU) * 256) & 255).u8(riding ? b.support : NONE).u8(Math.min(255, e.score));
  }
  return w.bytes();
}

export function readSnapshot(r) {
  const tick = r.u32(), snap = { tick, self: null, margin: 0, players: new Map() };
  if (r.u8()) { snap.margin = r.i8(); snap.self = readBody(r, createBody()); }
  snap.phase = r.u8(); snap.timer = r.u16(); snap.winner = r.u8();
  snap.qualified = r.u8(); snap.target = r.u8(); snap.playing = r.u8();
  for (let n = r.u8(); n > 0; n--) {
    const id = r.u8(), f = r.u8();
    snap.players.set(id, {
      id, mode: f & 7, status: (f >> 3) & 3, grounded: !!(f & 32), slip: !!(f & 64),
      x: r.pos(), y: r.pos(), z: r.pos(), vx: r.i8() / 4, vy: r.i8() / 4, vz: r.i8() / 4,
      yaw: (r.u8() / 256) * TAU, support: r.u8(), score: r.u8(),
    });
  }
  return snap;
}

export const visible = (p) => p.mode !== MODE.GONE && p.mode !== MODE.RESPAWN;
