// fieldkit's Connection with Boilover's messages. Solo and practice use the same one over a worker.
import { Connection } from '../../engine/client/connection.js';
import { Writer } from '../../engine/wire/codec.js';
import { C, S, ROOM, TICK_MS, SNAPSHOT_EVERY } from '../../shared/config.js';
import * as wire from '../../shared/protocol.js';

export class GameConnection extends Connection {
  // join: { kind, code, round, look, fresh }
  constructor(handlers, join, options = {}) {
    super(handlers, {
      types: { welcome: S.WELCOME, snapshot: S.SNAPSHOT, delta: S.DELTA, pong: S.PONG },
      tickMs: TICK_MS, snapshotEvery: SNAPSHOT_EVERY,
      tokenKey: join.kind === ROOM.SOLO || join.kind === ROOM.PRACTICE ? 'boilover.local' : 'boilover.token',
      ...options,
    });
    this.join = join;
    this.heardAt = 0;
    if (join.fresh) this.token = '';
  }

  hello() { return wire.writeHello({ ...this.join, token: this.token, name: this.name }); }

  connectNow() {
    this.heardAt = performance.now();
    super.connectNow();
  }

  onMessage(data) {
    this.heardAt = performance.now();
    super.onMessage(data);
  }

  // a dead path (Wi-Fi to cellular, a lost NAT entry) often closes nothing: notice the silence
  reconnectIfSilent(after) {
    if (this.ws?.readyState !== 1 || performance.now() - this.heardAt < after) return;
    this.attempt = Math.max(1, this.attempt);
    this.connectNow();
  }

  readWelcome(r) {
    const welcome = wire.readWelcome(r);
    // a drop reconnects into the room it was in
    this.join.code = welcome.code;
    this.join.resume = false;
    return welcome;
  }

  ackMessage(tick) { return new Writer(5).u8(C.ACK).u32(tick).bytes(); }
  pingMessage() { return new Writer(9).u8(C.PING).f64(performance.now()).bytes(); }

  message(type, r) {
    if (type === S.EVENTS) for (const event of wire.readEvents(r)) this.h.event?.(event);
    else if (type === S.ROSTER) this.h.roster?.(wire.readRoster(r));
    else if (type === S.ROUND) this.h.round?.(wire.readRound(r));
    else if (type === S.KICK) {
      const reason = r.str();
      this.fail();
      this.h.kicked?.(reason);
    }
  }
}

// What stands in for the socket when the room is in this browser.
class WorkerSocket {
  constructor() {
    this.readyState = 0;
    this.bufferedAmount = 0;
    this.worker = new Worker(new URL('../local/worker.js', import.meta.url), { type: 'module' });
    this.worker.onerror = () => this.onerrorLocal?.();
    this.worker.onmessage = ({ data }) => {
      if (data === 'ready') { this.readyState = 1; this.onopen?.(); } else this.onmessage?.({ data });
    };
  }

  send(bytes) { this.worker.postMessage(bytes.slice().buffer); }
  pause(paused) { this.worker.postMessage(paused ? 'pause' : 'resume'); }

  close() {
    this.readyState = 3;
    this.worker.terminate();
  }
}

export class LocalConnection extends GameConnection {
  connectNow() {
    this.ws?.close();
    this.state = 'connecting';
    this.h.status?.(this.state, 0);
    const socket = new WorkerSocket();
    this.ws = socket;
    socket.onopen = () => socket.send(this.hello());
    socket.onmessage = (e) => this.onMessage(e.data);
    socket.onerrorLocal = () => { this.fail(); this.h.kicked?.('error'); };
  }

  onMessage(data) {
    // the worker's clock can stall or be paused, and its round trip is nothing: only recent samples count
    if (this.clockSamples.length > 3) this.clockSamples.splice(0, this.clockSamples.length - 3);
    super.onMessage(data);
  }

  setPaused(paused) {
    this.ws?.pause(paused);
    if (this.state !== 'open') return;
    if (paused) {
      this.pausedAt = this.serverTick();
      return;
    }
    // the worker's clock stood still, so ours did: from this moment, not from when the next pong arrives
    if (this.pausedAt !== undefined) this.offset = this.pausedAt - performance.now() / this.tickMs;
    this.pausedAt = undefined;
    this.clockSamples.length = 0;
    this.ping();
  }
}
