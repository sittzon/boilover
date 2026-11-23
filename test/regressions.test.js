// One test for each defect found in review that can be reproduced without a browser.
import test from 'node:test';
import assert from 'node:assert/strict';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { createGameServer } from '../server/main.js';
import { ROOM, PHASE, C, S, MAX_PLAYERS, seconds } from '../shared/config.js';
import { Hub } from '../shared/game/hub.js';
import { cleanName } from '../shared/looks.js';
import { writeHello, readWelcome } from '../shared/protocol.js';
import { LocalConnection } from '../client/net/connection.js';
import { SelfPlayer } from '../client/game/self.js';
import { PerformanceManager } from '../client/app/performance.js';
import { resetBody } from '../shared/body.js';
import { Field } from '../shared/field.js';
import { buildLevel } from '../shared/levels/index.js';
import { Reader, Writer } from '../engine/wire/codec.js';
import { createRoom, fakeConnection, quietSession, until } from './helpers.js';

const LOOK = { body: 0, trim: 1, hat: 0 };

function hubWith(options = {}) {
  return new Hub({ createSession: quietSession, ...options });
}

function enter(hub, hello, address = '') {
  const conn = fakeConnection(), peer = hub.accept(conn, address);
  peer.receive(writeHello({ look: LOOK, ...hello }));
  const r = new Reader(conn.sent[0]), type = r.u8();
  return { conn, peer, welcome: type === S.WELCOME ? readWelcome(r) : null, refused: type === S.KICK ? r.str() : null };
}

test('resuming a paused local show carries on from the tick it stopped at', () => {
  const connection = Object.create(LocalConnection.prototype);
  Object.assign(connection, {
    state: 'open', tickMs: 1000 / 60, clockSamples: [{ rtt: 0, off: 5 }],
    offset: 1000 - performance.now() / (1000 / 60),
    ws: { pause() {} }, ping() {},
  });
  connection.setPaused(true);
  connection.offset += 7200;               // two minutes asleep
  connection.setPaused(false);
  assert.ok(Math.abs(connection.serverTick() - 1000) < 3, `${connection.serverTick()}`);
});

test('a clock that jumped back does not stop inputs', () => {
  const me = new SelfPlayer(), level = buildLevel(0, 5), round = { start: 0, field: new Field(level) };
  resetBody(me.body, ...level.spawns[63]);
  Object.assign(me, { active: true, tick: 8000, clock: 8000 });
  let sent = 0;
  for (let i = 0; i < 10; i++) {
    me.advance({
      dt: 1 / 60, serverTick: 700 + i, id: 0, round, snap: { tick: 698, players: new Map() },
      sample: () => ({ mx: 0, mz: -1, buttons: 0 }), send: () => sent++,
    });
  }
  assert.ok(sent >= 5, `${sent} input packets`);
  assert.ok(me.tick < 800);
});

// a manager on a stand-in renderer and GPU, with its own clock
function manager(settings) {
  let clock = 0;
  const renderer = {
    device: 'desktop', dynScale: 1, relief: 0, setPreset(p) { this.preset = p; }, setRelief(r) { this.relief = r; return true; },
  };
  const gl = { RENDERER: 0, getExtension: () => null, getParameter: () => 'Test GPU' };
  const perf = new PerformanceManager({ renderer, settings: { quality: 'auto', fps: 'auto', ...settings }, gl, storage: null, now: () => clock });
  return { perf, renderer, at: (t) => { clock = t; } };
}

test('frames pace evenly at the cap, on every refresh rate', () => {
  for (const hz of [60, 75, 90, 100, 120, 144, 165]) {
    const { perf, at } = manager({ fps: '60' }), gaps = [];
    let last = -1;
    for (let i = 0; i < hz * 6; i++) {
      const now = 1000 + (i * 1000) / hz;
      at(now);
      if (!perf.shouldRender(now)) continue;
      if (i > hz * 3 && last >= 0) gaps.push(now - last);
      last = now;
    }
    const rate = 1000 / (gaps.reduce((a, b) => a + b, 0) / gaps.length);
    const even = hz / Math.ceil(hz / 62.4);     // the fastest whole divisor of the refresh at or under the cap
    assert.ok(Math.abs(rate - even) < 1, `${hz} Hz paced at ${rate.toFixed(1)}, not ${even.toFixed(1)}`);
    assert.ok(Math.max(...gaps) - Math.min(...gaps) < 1.5, `${hz} Hz: uneven gaps`);
  }
});

test('a fixed preset holds its resolution and effects; Automatic gives them up when frames run late', () => {
  const fixed = manager({ quality: 'high' }), auto = manager({});
  for (const { perf, at } of [fixed, auto]) {
    for (let i = 0; i < 60 * 40; i++) {
      const now = 1000 + i * (1000 / 60);
      at(now);
      if (perf.shouldRender(now)) perf.frameDone(i % 2 ? 0.05 : 0.0167, 30, true);   // half the frames three slots late
    }
  }
  assert.equal(fixed.renderer.dynScale, 1);
  assert.equal(fixed.renderer.relief, 0);
  assert.ok(auto.renderer.dynScale < 1 || auto.renderer.relief > 0 || auto.perf.quality.fps < 60, auto.perf.quality.why);
});

test('names keep their marks, and stay bounded', () => {
  assert.equal(cleanName('हिन्दी'), 'हिन्दी');
  assert.equal(cleanName('สมชื่อ'), 'สมชื่อ');
  assert.equal(cleanName('<img src=x>'), 'img srcx');
  assert.ok([...cleanName(`a${'́'.repeat(40)}`)].length <= 4);
});

test('a blip on the final screen keeps you in your party', () => {
  const hub = hubWith(), host = enter(hub, { kind: ROOM.PRIVATE }), [room] = hub.rooms;
  room.phase = PHASE.OVER;
  host.peer.closed();
  const back = enter(hub, { kind: ROOM.PRIVATE, code: host.welcome.code, token: host.welcome.token });
  assert.equal(back.refused, null);
  assert.equal(back.welcome.id, host.welcome.id);
});

test('a reload only takes back a seat that still exists', () => {
  const hub = hubWith();
  assert.equal(enter(hub, { kind: ROOM.PUBLIC, token: 'nothing', resume: true }).refused, 'gone');
  assert.equal(hub.rooms.size, 0);
  const first = enter(hub, { kind: ROOM.PUBLIC });
  first.peer.closed();
  assert.equal(enter(hub, { kind: ROOM.PUBLIC, token: first.welcome.token, resume: true }).welcome.id, first.welcome.id);
});

test('leaving frees the room at once', () => {
  const hub = hubWith();
  for (let i = 0; i < 12; i++) {
    const host = enter(hub, { kind: ROOM.PRIVATE }, '10.0.0.1');
    assert.equal(host.refused, null, `party ${i}`);
    host.peer.receive(new Writer(2).u8(C.LEAVE).u8(0).bytes());
    hub.update();
  }
  assert.equal(hub.rooms.size, 0);
});

test('parties cannot take the rooms kept for public shows, and empty ones close', () => {
  const hub = hubWith({ maxRooms: 8 }), results = [];
  for (let i = 0; i < 8; i++) results.push(enter(hub, { kind: ROOM.PRIVATE }, `10.0.0.${i}`).refused);
  assert.equal(results.filter((r) => r === 'busy').length, 2);
  assert.equal(enter(hub, { kind: ROOM.PUBLIC }, '10.0.1.1').refused, null);
  const [party] = hub.rooms;
  for (const p of party.humans) party.detach(p);
  for (let i = 0; i < seconds(181); i++) hub.update();
  assert.ok(!hub.rooms.has(party));
});

test('a host may step away to send the code', () => {
  const room = createRoom(ROOM.PRIVATE), host = room.join(fakeConnection(), 'Host', LOOK);
  room.detach(host);
  for (let i = 0; i < seconds(120); i++) room.update();
  assert.equal(room.resumable(host.token), host);
});

test('disconnected ghosts give their seats to people who turn up', () => {
  const hub = hubWith(), host = enter(hub, { kind: ROOM.PRIVATE }), { code } = host.welcome;
  for (let i = 1; i < MAX_PLAYERS; i++) enter(hub, { kind: ROOM.PRIVATE, code }).peer.closed();
  assert.equal(enter(hub, { kind: ROOM.PRIVATE, code }).refused, null);
  assert.equal([...hub.rooms][0].players.size, MAX_PLAYERS);
});

test('a full party says so', () => {
  const hub = hubWith(), host = enter(hub, { kind: ROOM.PRIVATE }), { code } = host.welcome;
  for (let i = 1; i < MAX_PLAYERS; i++) enter(hub, { kind: ROOM.PRIVATE, code });
  assert.equal(enter(hub, { kind: ROOM.PRIVATE, code }).refused, 'full');
});

// -- over real sockets -----------------------------------------------------------------------------------------------

async function upgrade(game, path = '/ws') {
  const socket = net.connect({ port: game.port, host: '127.0.0.1', allowHalfOpen: true });
  socket.on('error', () => {});
  await new Promise((resolve) => socket.once('connect', resolve));
  socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
    `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n\r\n`);
  await new Promise((resolve) => socket.once('data', resolve));
  return socket;
}

async function withServer(run) {
  const game = await createGameServer({ port: 0, dev: true, log: () => {} });
  try { await run(game); } finally { await game.close(); }
}

const connections = (game) => new Promise((resolve) => game.server.getConnections((error, n) => resolve(error ? -1 : n)));

test('a socket that keeps sending after an error costs no memory', () => withServer(async (game) => {
  let peer = null;
  const accept = game.hub.accept.bind(game.hub);
  game.hub.accept = (conn, ip) => { peer = conn; return accept(conn, ip); };
  const socket = await upgrade(game);
  socket.write(Buffer.from([0x82, 0x00]));            // unmasked: a protocol error
  for (let i = 0; i < 24; i++) socket.write(Buffer.alloc(64 * 1024));
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.ok(peer.buffer.length < 128 * 1024, `${peer.buffer.length} bytes held`);
  socket.destroy();
}));

test('a refused upgrade does not stay open', () => withServer(async (game) => {
  const socket = await upgrade(game, '/nope');
  await new Promise((resolve) => setTimeout(resolve, 1600));
  assert.equal(await connections(game), 0);
  socket.destroy();
}));

test('a flood of empty fragments does not stall the loop', () => withServer(async (game) => {
  const socket = await upgrade(game);
  const frame = (first) => Buffer.from([first, 0x80, 1, 2, 3, 4]);
  socket.write(Buffer.concat([frame(0x02), ...Array.from({ length: 10000 }, () => frame(0x00))]));
  let worst = 0, last = performance.now();
  const probe = setInterval(() => {
    worst = Math.max(worst, performance.now() - last);
    last = performance.now();
  }, 5);
  await new Promise((resolve) => setTimeout(resolve, 500));
  clearInterval(probe);
  assert.ok(worst < 150, `stalled ${worst.toFixed(0)} ms`);
  socket.destroy();
}));

test('shutdown finishes with sockets still open', async () => {
  const game = await createGameServer({ port: 0, dev: true, log: () => {} });
  const socket = await upgrade(game, '/nope');
  let closed = false;
  game.close().then(() => { closed = true; });
  await until(() => closed, 3000);
  socket.destroy();
});
