// A whole room in a worker, for solo and practice: no server, so it plays offline and without latency.
import { S, ROOM, TICK_MS } from '../../shared/config.js';
import { Hub } from '../../shared/game/hub.js';
import { Writer } from '../../engine/wire/codec.js';

// what SnapshotSession does on the server, less the deltas: nothing here is short of bandwidth
class LocalSession {
  constructor(conn) {
    this.conn = conn;
    this.w = new Writer(1200);
  }

  ack() {}

  flush(tick, global, personal, writeBody, shared) {
    const count = global.n + personal.n;
    if (count) this.conn.send(this.w.reset().u8(S.EVENTS).u32(tick).u16(count).raw(global.bytes()).raw(personal.bytes()).bytes());
    personal.reset();
    this.w.reset().u8(S.SNAPSHOT).u32(tick);
    writeBody(this.w);
    this.w.raw(shared);
    this.conn.send(this.w.bytes());
  }
}

const conn = {
  send(bytes) {
    const copy = bytes.slice().buffer;
    postMessage(copy, [copy]);
  },
  close() {},
};

const hub = new Hub({
  kinds: [ROOM.SOLO, ROOM.PRACTICE],
  createSession: (c) => new LocalSession(c),
  // fewer dry runs where cores are few
  roomOptions: { budget: (navigator.hardwareConcurrency || 4) <= 4 ? 280 : 520 },
  log: (...args) => console.error(...args),
});
const peer = hub.accept(conn);

let next = performance.now(), paused = false;

onmessage = ({ data }) => {
  if (data === 'pause') paused = true;
  else if (data === 'resume') { paused = false; next = performance.now(); }
  else peer.receive(data);
};

function loop() {
  const now = performance.now();
  let steps = 0;
  while (!paused && now >= next && steps < 6) {
    hub.update();
    next += TICK_MS;
    steps++;
  }
  if (now - next > 250) next = now;
  setTimeout(loop, Math.max(1, Math.min(16, next - performance.now())));
}

loop();
postMessage('ready');
