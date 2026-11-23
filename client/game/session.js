// A player's side of a room, without a DOM: the connection, the round it describes, prediction and interpolation.
// The browser and the headless tests both use it.
import { C, E, MODE, PHASE, STATUS, ROOM, BOTS_FILL, TICK_MS } from '../../shared/config.js';
import { buildLevel } from '../../shared/levels/index.js';
import { Field } from '../../shared/field.js';
import { command, writeReady, writeRules, readSnapshot } from '../../shared/protocol.js';
import { DEFAULT_RULES, cleanRules } from '../../shared/levels/difficulty.js';
import { EventTimeline } from '../../engine/client/timeline.js';
import { GameConnection, LocalConnection } from '../net/connection.js';
import { SelfPlayer } from './self.js';
import { Remotes } from './remotes.js';

const SILENCE_MS = 5000;   // twenty snapshots a second: this long without one is a dead link

export class Session {
  // join: { kind, code, round, look, fresh }; on: { welcome, roster, round, kicked, status, phase }
  constructor({ name, join, on = {}, url = null }) {
    this.on = on;
    this.kind = join.kind;
    this.local = join.kind === ROOM.SOLO || join.kind === ROOM.PRACTICE;
    this.id = -1;
    this.code = '';
    this.name = name;
    this.roster = { host: -1, bots: join.bots ?? BOTS_FILL, rules: cleanRules(join.rules ?? DEFAULT_RULES), players: new Map() };
    this.round = null;
    this.latest = null;
    this.phase = -1;
    this.outs = [];     // by round, in the order they went
    this.me = new SelfPlayer();
    this.remotes = new Remotes();
    this.events = new EventTimeline({ lead: 3, max: 300 });
    this.renderTick = 0;
    const handlers = {
      welcome: (w) => this.onWelcome(w),
      roster: (r) => { this.roster = r; on.roster?.(r); },
      round: (r) => this.onRound(r),
      snapshot: (r) => this.onSnapshot(readSnapshot(r)),
      event: (e) => {
        this.events.push(e);
        if (e.type === E.OUT && this.round) (this.outs[this.round.index] ??= []).push(e.a);
      },
      kicked: (reason) => on.kicked?.(reason),
      status: (state, attempt) => on.status?.(state, attempt),
    };
    const Net = this.local ? LocalConnection : GameConnection;
    this.net = new Net(handlers, join, url ? { url } : {});
  }

  connect() { this.net.connect(this.name); }

  onWelcome(welcome) {
    this.id = welcome.id;
    this.code = welcome.code;
    this.kind = welcome.kind;
    this.me.reset();
    this.me.synced = false;
    this.on.welcome?.(welcome);
  }

  onRound(msg) {
    const r = this.round;
    if (r && r.index === msg.index && r.level === msg.level && r.seed === msg.seed) {   // the same round, its clock moved
      r.start = msg.start;
      this.on.round?.(r, false);
      return;
    }
    const level = buildLevel(msg.level, msg.seed, msg.rules);
    this.round = { ...msg, level, field: new Field(level) };
    this.me.reset();
    this.remotes.clear();
    this.events.clear();
    this.outs.length = msg.index;     // this round's again on a retry, and earlier ones for a small podium
    this.net.buffer.clear();
    this.latest = null;
    this.on.round?.(this.round, true);
    // a round's message is its start: no screen of the last phase over the new course until a snapshot says so
    if (this.phase !== PHASE.ROUND) {
      this.phase = PHASE.ROUND;
      this.on.phase?.(PHASE.ROUND, null);
    }
  }

  onSnapshot(snap) {
    this.latest = snap;
    this.net.pushSnapshot(snap);
    if (snap.phase === PHASE.LOBBY) this.round = null;
    const playing = snap.phase === PHASE.ROUND && snap.self?.mode !== MODE.GONE;
    if (playing) this.me.correct(snap, this.id, this.round, this.net.rtt / TICK_MS);
    else this.me.reset();
    if (snap.phase !== this.phase) {
      this.phase = snap.phase;
      this.on.phase?.(snap.phase, snap);
    }
  }

  // one frame; sample(): the input to use for a tick. Returns the level tick the world is drawn at.
  update(dt, sample, onStep) {
    const { net, me, round, latest } = this;
    if (!this.local) net.reconnectIfSilent(SILENCE_MS);
    if (net.offset === null) return 0;
    const serverTick = net.serverTick();
    me.advance({ dt, serverTick, id: this.id, round, snap: latest, sample, onStep, send: (bytes) => net.send(bytes) });
    me.decay(dt);
    this.renderTick = serverTick - net.interpDelay();
    return round ? me.drawTick(round) : serverTick;
  }

  others(drawTick, dt) {
    const pair = this.net.sample(this.renderTick);
    if (!pair) return this.remotes.drawn;
    return this.remotes.update(pair[0], pair[1], pair[2], this.round, drawTick, dt, this.me.active ? this.id : -1);
  }

  nextEvent() { return this.events.next(this.renderTick, this.renderTick - 120); }

  get status() {
    return this.latest?.players.get(this.id)?.status ?? null;
  }

  get playing() {
    return this.phase === PHASE.ROUND && this.status === STATUS.PLAYING;
  }

  // second and third: the last two out, which in a small show reaches back past the final
  runnersUp(winner) {
    const last = [...new Set(this.outs.flatMap((round) => round ?? []).reverse())];
    return last.filter((id) => id !== winner).slice(0, 2);
  }

  get isHost() { return this.roster.host === this.id; }

  get ready() { return !!this.roster.players.get(this.id)?.ready; }

  setReady(ready) { this.net.send(writeReady(ready, this.roster.bots, this.roster.rules)); }
  setRules(rules) { this.net.send(writeRules(rules)); }
  setBots(bots) { this.net.send(command(C.BOTS, bots)); }
  again() { this.net.send(command(C.AGAIN)); }
  retry() { this.net.send(command(C.RETRY)); }
  skip() { this.net.send(command(C.SKIP)); }
  emote(n) { this.net.send(command(C.EMOTE, n)); }
  setPaused(paused) { if (this.local) this.net.setPaused(paused); }

  leave() {
    this.net.send(command(C.LEAVE));
    this.net.close();
  }
}
