// A room: a lobby, then a show of rounds, then a podium. No DOM and no Node: the server runs many, and the browser
// runs one in a worker for solo and practice, over the same protocol.
import {
  MAX_PLAYERS, BOTS_FILL, SNAPSHOT_EVERY, TICK_RATE, ROOM, PHASE, STATUS, E,
  LOBBY_TICKS, RESULT_TICKS, PODIUM_TICKS, seconds,
} from '../config.js';
import { IDLE } from '../physics.js';
import { BotBrain, ThinkBudget } from '../bots/brain.js';
import { botIdentity } from '../looks.js';
import { ROUNDS, ROUND_INFO, THROUGH, botsBeside, playlist } from '../levels/index.js';
import { DEFAULT_RULES, cleanRules, packRules } from '../levels/difficulty.js';
import { mulberry32 } from '../../engine/core/math.js';
import { Writer } from '../../engine/wire/codec.js';
import { NONE, writeKick, writeWelcome, writeRoster, writeRound, writeSelf, writeShared } from '../protocol.js';
import { Round } from './round.js';
import { randomSeed, randomToken } from './random.js';

const INPUT_SLOTS = 128;
const INPUT_HOLD = seconds(0.5);      // a missing input repeats the last one this long
const RESUME_WINDOW = seconds(45);
const PARTY_RESUME_WINDOW = seconds(180);   // long enough to go and send someone the code
const EMOTE_GAP = seconds(0.8);
const LOBBY_RESUME_WINDOW = seconds(15);    // a closed tab must not hold up a public start for long
const ROSTER_GAP = seconds(0.15);     // lobby changes are cheap to send, and go to everyone
const OVER_LINGER = seconds(300);     // a finished room's hold on a server slot

class Queue {
  constructor() { this.w = new Writer(256); this.n = 0; }
  push() { this.n++; return this.w; }
  bytes() { return this.w.bytes(); }
  reset() { this.w.reset(); this.n = 0; }
}

class Player {
  constructor(id, { name, look, bot, seed }) {
    Object.assign(this, { id, name, look, bot });
    this.brain = new BotBrain(id, seed);
    this.token = bot ? '' : randomToken();
    this.conn = null;
    this.session = null;
    this.events = new Queue();
    this.lostAt = 0;
    this.emotedAt = -EMOTE_GAP;
    this.inputs = Array.from({ length: INPUT_SLOTS }, () => ({ tick: -1, mx: 0, mz: 0, buttons: 0 }));
    this.held = IDLE;
    this.heldAt = -1;
    this.newest = 0;
    this.ready = false;
    this.gone = false;   // left a show that has no bots to take over
  }

  // the input for a tick: the one sent for it, or briefly the last one again
  inputFor(tick) {
    const input = this.inputs[tick & (INPUT_SLOTS - 1)];
    if (input.tick === tick) { this.held = input; this.heldAt = tick; return input; }
    return tick - this.heldAt < INPUT_HOLD ? this.held : IDLE;
  }
}

export class Room {
  // createSession(conn): what delivers events and snapshots to one connection
  // bots: a number, or BOTS_FILL; rules: { difficulty, noFall }; round: which one to practise
  // lobbyTicks: from the last OK to the start
  constructor({
    kind, code = '', round = 0, bots = BOTS_FILL, rules = DEFAULT_RULES, createSession, budget = 520, lobbyTicks = LOBBY_TICKS,
  }) {
    Object.assign(this, { kind, code, createSession, lobbyTicks: kind === ROOM.SOLO ? 0 : lobbyTicks });
    this.bots = bots < MAX_PLAYERS ? bots : BOTS_FILL;
    this.rules = cleanRules(rules);
    this.botsTakeOver = true;
    this.showSize = MAX_PLAYERS;
    this.seed = randomSeed();
    this.rng = mulberry32(this.seed);
    // a practice round stands where it would in a show, with the field it would have there
    this.practice = Math.min(ROUNDS.length - 1, round);
    const slot = ROUND_INFO[this.practice].slot;
    this.practiceField = slot > 0 ? THROUGH[slot - 1] : MAX_PLAYERS;
    this.sequence = [];
    this.budget = new ThinkBudget(budget);
    this.players = new Map();
    this.tick = 0;
    this.events = new Queue();
    this.sharedWriter = new Writer(1024);
    this.rosterDirty = true;
    this.rosterAt = -ROSTER_GAP;
    this.toLobby();
  }

  get isLocal() { return this.kind === ROOM.SOLO || this.kind === ROOM.PRACTICE; }
  get humans() { return [...this.players.values()].filter((p) => !p.bot); }
  get connected() { return this.humans.filter((p) => p.conn); }
  get joinable() { return this.phase === PHASE.LOBBY && this.connected.length < MAX_PLAYERS; }
  get hostId() { return this.connected[0]?.id ?? NONE; }

  // online it takes two to race; alone on your own device is fine
  get canStart() {
    const people = this.humans.length;
    return people > 0 && (this.isLocal || people + botsBeside(this.bots, people) >= 2);
  }

  // everyone with a seat, so someone reconnecting is waited for
  get allReady() { return this.humans.every((p) => p.ready && p.conn); }

  toLobby() {
    this.phase = PHASE.LOBBY;
    this.timer = 0;
    this.counting = false;
    for (const p of this.players.values()) p.ready = false;
    this.round = null;
    this.roundMsg = null;
    this.roundAt = 0;
    this.winner = NONE;
    this.skip = false;
  }

  // -- people -------------------------------------------------------------------------------------------------------

  join(conn, name, look) {
    if (this.players.size >= MAX_PLAYERS) {
      // a full lobby: whoever has been disconnected longest gives up the seat
      const away = this.humans.filter((q) => !q.conn).sort((a, b) => a.lostAt - b.lostAt)[0];
      if (away) this.leave(away);
    }
    this.counting = false;
    this.timer = 0;
    let id = 0;
    while (this.players.has(id)) id++;
    const p = new Player(id, { name, look, bot: false, seed: this.seed });
    this.players.set(id, p);
    this.attach(p, conn);
    if (this.kind === ROOM.PRACTICE) this.startShow();
    return p;
  }

  attach(p, conn) {
    if (p.conn && p.conn !== conn) {
      p.conn.send(writeKick('elsewhere'));   // told, so it does not reconnect and take the kettle back
      p.conn.close?.(4003, 'resumed elsewhere');
    }
    p.conn = conn;
    p.session = this.createSession(conn);
    p.events.reset();
    p.newest = this.tick;
    this.rosterDirty = true;
    conn.send(writeWelcome({ id: p.id, tick: this.tick, token: p.token, kind: this.kind, code: this.code }));
    conn.send(this.roster());
    if (this.roundMsg) conn.send(this.roundMsg);
  }

  detach(p) {
    p.conn = p.session = null;
    p.lostAt = this.tick;
    this.rosterDirty = true;
  }

  // for good: gone from a lobby; from a show a bot takes over, or with bots off the kettle is out
  leave(p) {
    this.detach(p);
    p.token = '';
    if (this.phase === PHASE.LOBBY) { this.players.delete(p.id); return; }
    p.bot = true;
    if (this.botsTakeOver) return;
    p.gone = true;
    const entry = this.round?.byId.get(p.id);
    if (entry && this.phase === PHASE.ROUND) this.round.forfeit(entry);
  }

  roster() { return writeRoster(this.hostId, this.bots, this.rules, [...this.players.values()]); }

  resumable(token) {
    if (!token) return null;
    for (const p of this.players.values()) if (!p.bot && p.token === token) return p;
    return null;
  }

  storeInput(p, tick, mx, mz, buttons) {
    if (tick <= this.tick || tick > this.tick + INPUT_SLOTS - 8) return;
    const i = p.inputs[tick & (INPUT_SLOTS - 1)];
    i.tick = tick; i.mx = mx; i.mz = mz; i.buttons = buttons;
  }

  // -- what people ask for -------------------------------------------------------------------------------------------

  requestReady(p, ready, bots, rules) {
    const seen = bots === this.bots && packRules(rules) === packRules(this.rules);
    if (this.phase !== PHASE.LOBBY || p.ready === ready || (ready && !seen)) return;
    p.ready = ready;
    this.rosterDirty = true;
  }

  // the host's choice; everyone then OKs it again
  requestBots(p, bots) {
    if (this.phase !== PHASE.LOBBY || p.id !== this.hostId) return;
    const value = bots < MAX_PLAYERS ? bots : BOTS_FILL;
    if (value === this.bots) return;
    this.bots = value;
    for (const q of this.players.values()) q.ready = false;
    this.rosterDirty = true;
  }

  // the host's choice of difficulty and falling off; everyone then OKs it again
  requestRules(p, rules) {
    if (this.phase !== PHASE.LOBBY || p.id !== this.hostId) return;
    const value = cleanRules(rules);
    if (packRules(value) === packRules(this.rules)) return;
    this.rules = value;
    for (const q of this.players.values()) q.ready = false;
    this.rosterDirty = true;
  }

  requestAgain(p) {
    if (this.phase !== PHASE.OVER && this.phase !== PHASE.PODIUM && !this.isLocal) return;
    if (this.kind === ROOM.PUBLIC || (this.kind === ROOM.PRIVATE && p.id !== this.hostId)) return;
    for (const q of [...this.players.values()]) if (q.bot || !q.conn) this.players.delete(q.id);
    this.rosterDirty = true;
    this.toLobby();
    if (this.kind === ROOM.PRACTICE) this.startShow();
  }

  // local shows only: the same round again, with the same field
  requestRetry() {
    if (this.isLocal && this.round && (this.phase === PHASE.ROUND || this.phase === PHASE.RESULT || this.phase === PHASE.OVER)) {
      this.beginRound(this.roundAt, this.round.entries.map((e) => e.player));
    }
  }

  // local shows only: stop watching, get on with it
  requestSkip(p) {
    if (!this.isLocal) return;
    if (this.phase === PHASE.RESULT) { this.timer = 0; this.choiceMade = true; }
    else if (this.phase === PHASE.ROUND) {
      if (this.round.tick < -seconds(3)) this.cutIntro();
      else if (this.round.byId.get(p.id)?.status !== STATUS.PLAYING) this.skip = true;
    }
  }

  cutIntro() {
    this.round.tick = -seconds(3);
    this.announceRound();
  }

  requestEmote(p, n) {
    if (this.tick - p.emotedAt < EMOTE_GAP) return;
    p.emotedAt = this.tick;
    this.emit(E.EMOTE, p.id, n & 3);
  }

  // -- the show ------------------------------------------------------------------------------------------------------

  startShow() {
    const practice = this.kind === ROOM.PRACTICE, people = this.players.size;
    const field = practice ? this.practiceField : people + botsBeside(this.bots, people);
    this.botsTakeOver = practice || this.bots !== 0;
    this.showSize = practice ? MAX_PLAYERS : field;
    for (let id = 0; this.players.size < field && id < MAX_PLAYERS; id++) {
      if (this.players.has(id)) continue;
      this.players.set(id, new Player(id, { ...botIdentity(id, this.rng), bot: true, seed: this.seed }));
    }
    this.rosterDirty = true;
    this.rosterAt = -ROSTER_GAP;     // the names go out with the round
    this.counting = false;
    this.winner = NONE;
    this.sequence = practice ? [this.practice] : playlist(this.rng, this.rules);
    this.beginRound(0, [...this.players.values()]);
  }

  beginRound(at, field) {
    const level = this.sequence[at], index = this.kind === ROOM.PRACTICE ? ROUND_INFO[level].slot : at;
    this.roundAt = at;
    this.round = new Round({
      index, level, rules: this.rules, seed: randomSeed(), players: field, show: this.showSize, budget: this.budget, emit: (type, a, b) => this.emit(type, a, b),
    });
    this.phase = PHASE.ROUND;
    this.skip = false;
    this.winner = NONE;
    this.announceRound();
  }

  announceRound() {
    const { round } = this;
    // the next update processes round.tick
    this.start = this.tick + 1 - round.tick;
    this.roundMsg = writeRound({
      index: round.index, level: round.levelIndex, rules: round.rules, seed: round.seed, start: this.start, target: round.target, ids: round.entries.map((e) => e.id),
    });
    this.broadcast(this.roundMsg);
  }

  control(entry) {
    const p = entry.player;
    if (!p.bot && p.conn && !this.skip) return p.inputFor(this.tick);
    return this.botsTakeOver ? null : IDLE;
  }

  endRound() {
    this.choiceMade = false;
    this.phase = PHASE.RESULT;
    this.timer = RESULT_TICKS;
    this.skip = false;
  }

  // a person playing alone who just went out picks: retry, watch on, or leave
  waitsForChoice() {
    return this.kind === ROOM.SOLO
      && this.humans.some((p) => p.conn && this.round.byId.get(p.id)?.status === STATUS.OUT);
  }

  afterResult() {
    this.choiceMade = false;
    const last = this.roundAt + 1 === this.sequence.length;
    // who won keeps the Whistle, gone or not; only those still here play on
    const through = this.round.qualified.map((e) => e.player).filter((p) => last || !p.gone);
    const playOn = through.length > 1 || (through.length === 1 && this.showSize === 1);
    if (this.kind === ROOM.PRACTICE) {
      this.phase = PHASE.OVER;
    } else if (!last && playOn) {
      this.beginRound(this.roundAt + 1, through);
    } else {
      this.winner = through[0]?.id ?? NONE;
      this.phase = PHASE.PODIUM;
      this.timer = PODIUM_TICKS;
      this.emit(E.WINNER, this.winner, 0);
    }
  }

  update() {
    this.tick++;
    if (this.timer > 0) this.timer--;
    switch (this.phase) {
      case PHASE.LOBBY: {
        if (!this.canStart || !this.allReady) {
          this.counting = false;
          this.timer = 0;
          break;
        }
        if (!this.counting) {
          this.counting = true;
          this.timer = this.lobbyTicks;
        }
        if (this.timer === 0) this.startShow();
        break;
      }
      case PHASE.ROUND: {
        const control = (entry) => this.control(entry);
        if (this.skip) {
          const t0 = performance.now();
          while (!this.round.over && performance.now() - t0 < 10) this.round.update(control);
        } else {
          this.round.update(control);
        }
        if (this.round.over) this.endRound();
        break;
      }
      case PHASE.RESULT: {
        if (this.timer === 0 && (this.choiceMade || !this.waitsForChoice())) this.afterResult();
        break;
      }
      case PHASE.PODIUM:
        if (this.timer === 0) {
          this.phase = PHASE.OVER;
          this.overSince = this.tick;
        }
        break;
      default:
    }
    for (const p of this.players.values()) {
      if (!p.bot && !p.conn && this.tick - p.lostAt > this.resumeWindow) this.leave(p);
    }
    if (this.rosterDirty && (this.phase !== PHASE.LOBBY || this.tick - this.rosterAt >= ROSTER_GAP)) {
      this.rosterDirty = false;
      this.rosterAt = this.tick;
      this.broadcast(this.roster());
    }
    if (this.tick % SNAPSHOT_EVERY === 0) this.flush();
  }

  // nobody has been here for long enough that nobody is coming back
  get abandoned() {
    for (const p of this.players.values()) if (!p.bot) return false;
    return true;
  }

  // never a lobby: it waits for as long as anyone is in it
  get expired() {
    return !this.isLocal && this.phase === PHASE.OVER && this.tick - this.overSince > OVER_LINGER;
  }

  get resumeWindow() {
    if (this.phase !== PHASE.LOBBY) return RESUME_WINDOW;
    return this.kind === ROOM.PRIVATE ? PARTY_RESUME_WINDOW : LOBBY_RESUME_WINDOW;
  }

  timeLeft() {
    if (this.phase !== PHASE.ROUND) return this.timer;
    return this.round.level.limit * TICK_RATE - Math.max(0, this.round.tick);
  }

  flush() {
    const shared = writeShared(this.sharedWriter, { phase: this.phase, timer: this.timeLeft(), round: this.round, winner: this.winner });
    for (const p of this.players.values()) {
      if (!p.session) continue;
      const entry = this.round?.byId.get(p.id);
      p.session.flush(this.tick, this.events, p.events, (w) => writeSelf(w, entry, p.newest - this.tick), shared);
    }
    this.events.reset();
  }

  emit(type, a, b) { this.events.push().u8(type).u8(a).u8(b); }

  broadcast(bytes) {
    for (const p of this.players.values()) p.conn?.send(bytes);
  }
}
