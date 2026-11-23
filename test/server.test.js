import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import net from 'node:net';
import { randomBytes } from 'node:crypto';
import { createGameServer } from '../server/main.js';
import { Session } from '../client/game/session.js';
import { C, S, ROOM, PHASE, VERSION } from '../shared/config.js';
import { readInputs, writeHello } from '../shared/protocol.js';
import { Reader, Writer } from '../engine/wire/codec.js';
import { until } from './helpers.js';

const LOOK = { body: 0, trim: 1, hat: 0 };

async function withServer(options, run) {
  const game = await createGameServer({ port: 0, dev: true, log: () => {}, ...options });
  try { await run(game); } finally { await game.close(); }
}

function join(game, join = {}) {
  const kicks = [];
  const session = new Session({
    name: join.name || 'Tester', url: `ws://localhost:${game.port}/ws`,
    join: { kind: ROOM.PUBLIC, fresh: true, look: LOOK, ...join },
    on: { kicked: (reason) => kicks.push(reason) },
  });
  session.connect();
  return { session, kicks };
}

function frame(opcode, payload, fin = true) {
  const mask = randomBytes(4), body = Buffer.from(payload);
  for (let i = 0; i < body.length; i++) body[i] ^= mask[i & 3];
  return Buffer.concat([Buffer.from([(fin ? 0x80 : 0) | opcode, 0x80 | body.length]), mask, body]);
}

async function rawSocket(game, path = '/ws') {
  const socket = net.connect(game.port, '127.0.0.1');
  socket.on('error', () => {});
  await new Promise((resolve) => socket.once('connect', resolve));
  socket.write(`GET ${path} HTTP/1.1\r\nHost: localhost\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
    `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: ${randomBytes(16).toString('base64')}\r\n\r\n`);
  const reply = await new Promise((resolve) => socket.once('data', (d) => resolve(String(d))));
  return { socket, reply };
}

function statsStatus(game, headers = {}) {
  return new Promise((resolve, reject) => {
    http.get({ host: '127.0.0.1', port: game.port, path: '/api/stats', headers: { Host: 'localhost', ...headers } }, (res) => {
      res.resume();
      resolve(res.statusCode);
    }).on('error', reject);
  });
}

test('the public queue gathers players into one show', () => withServer({ roomOptions: { lobbyTicks: 30 } }, async (game) => {
  const a = join(game, { name: 'Ada' }), b = join(game, { name: '<b>Bo</b>' });
  await until(() => a.session.roster.players.size === 2 && b.session.roster.players.size === 2);
  a.session.setReady(true);
  b.session.setReady(true);
  await until(() => a.session.round && b.session.round && a.session.latest && b.session.latest);
  assert.equal(game.hub.rooms.size, 1);
  assert.equal(a.session.phase, PHASE.ROUND);
  assert.equal(a.session.roster.players.size, 64);
  assert.equal(a.session.latest.players.size, 64);
  assert.equal(a.session.roster.players.get(b.session.id).name, 'bBob');
  a.session.leave();
  b.session.leave();
}));

test('private parties: code to join, everyone to start', () => withServer({ roomOptions: { lobbyTicks: 10 } }, async (game) => {
  const host = join(game, { kind: ROOM.PRIVATE });
  await until(() => host.session.code);
  const guest = join(game, { kind: ROOM.PRIVATE, code: host.session.code });
  const lost = join(game, { kind: ROOM.PRIVATE, code: 'ZZZZZ' });
  await until(() => guest.session.id >= 0 && lost.kicks.length);
  assert.deepEqual(lost.kicks, ['no-room']);
  await until(() => guest.session.roster.players.size === 2);
  guest.session.setReady(true);
  await new Promise((resolve) => setTimeout(resolve, 150));
  assert.equal(guest.session.round, null);
  host.session.setReady(true);
  await until(() => guest.session.round);
  for (const p of [host, guest, lost]) p.session.leave();
}));

test('two real players and no bots, over sockets', () => withServer({ roomOptions: { lobbyTicks: 10 } }, async (game) => {
  const a = join(game), b = join(game);
  await until(() => a.session.roster.players.size === 2 && b.session.roster.players.size === 2);
  (a.session.isHost ? a : b).session.setBots(0);
  await until(() => a.session.roster.bots === 0 && b.session.roster.bots === 0);
  a.session.setReady(true);
  b.session.setReady(true);
  await until(() => a.session.round && b.session.round);
  assert.equal(a.session.round.ids.length, 2);
  a.session.leave();
  b.session.leave();
}));

test('solo is not hosted by the server', () => withServer({}, async (game) => {
  const socket = new WebSocket(`ws://localhost:${game.port}/ws`);
  socket.binaryType = 'arraybuffer';
  socket.onopen = () => socket.send(writeHello({ kind: ROOM.SOLO, look: LOOK }));
  const type = await new Promise((resolve) => { socket.onmessage = (e) => resolve(new Reader(e.data).u8()); });
  assert.equal(type, S.KICK);
  socket.close();
}));

test('an oversized input vector is cut back to full speed', () => {
  const r = new Reader(new Writer(16).u32(50).u8(1).i8(127).i8(127).u8(255).bytes());
  readInputs(r, (tick, mx, mz, buttons) => {
    assert.equal(tick, 50);
    assert.ok(Math.hypot(mx, mz) <= 1.0001);
    assert.equal(buttons, 3);
  });
});

test('an unparsable upgrade target is refused and the server stays up', () => withServer({}, async (game) => {
  const { socket, reply } = await rawSocket(game, '//');
  assert.match(reply, / 400 /);
  socket.destroy();
  assert.equal((await fetch(`http://localhost:${game.port}/healthz`)).status, 200);
}));

test('upgrades reset before their refusal leave the server up', () => withServer({}, async (game) => {
  for (const path of ['//', '/nope']) {
    for (let i = 0; i < 20; i++) {
      await new Promise((resolve) => {
        const socket = net.connect(game.port, '127.0.0.1', () => socket.write(
          `GET ${path} HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n\r\n`,
          () => socket.resetAndDestroy(),
        ));
        socket.on('error', () => {});
        socket.on('close', resolve);
      });
    }
  }
  assert.equal((await fetch(`http://localhost:${game.port}/healthz`)).status, 200);
}));

test('stats are closed without a configured token, also to localhost', () => withServer({}, async (game) => {
  assert.equal(await statsStatus(game), 404);
  assert.equal(await statsStatus(game, { 'X-Boilover-Stats': '' }), 404);
}));

test('stats open only to a local tool with the token', () => withServer({ statsToken: 'test-stats-token' }, async (game) => {
  const key = { 'X-Boilover-Stats': 'test-stats-token' };
  assert.equal(await statsStatus(game, key), 200);
  assert.equal(await statsStatus(game), 404, 'loopback alone');
  assert.equal(await statsStatus(game, { 'X-Boilover-Stats': 'nope-stats-token' }), 404, 'the wrong token');
  assert.equal(await statsStatus(game, { ...key, Host: 'play.example.com' }), 404, 'a public host');
  assert.equal(await statsStatus(game, { ...key, 'X-Forwarded-For': '192.0.2.7' }), 404, 'relayed');
  assert.equal(await statsStatus(game, { ...key, Origin: 'http://localhost' }), 404, 'a page');
}));

test('a hello sent behind a protocol error does not get a room', () => withServer({}, async (game) => {
  const { socket } = await rawSocket(game);
  socket.write(Buffer.concat([
    frame(2, new Writer(1).u8(C.START).bytes()),
    frame(2, writeHello({ kind: ROOM.PRIVATE, look: LOOK, name: 'Ghost' })),
  ]));
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(game.hub.rooms.size, 0);
  socket.destroy();
}));

test('endless empty continuation frames are cut off', () => withServer({}, async (game) => {
  const { socket } = await rawSocket(game);
  const closed = new Promise((resolve) => socket.once('close', resolve));
  socket.write(frame(2, [], false));
  socket.write(Buffer.concat(Array.from({ length: 40 }, () => frame(0, [], false))));
  await Promise.race([closed, new Promise((_, reject) => setTimeout(() => reject(new Error('still open')), 3000).unref())]);
}));

test('one address cannot take every room', () => withServer({}, async (game) => {
  const parties = Array.from({ length: 9 }, () => join(game, { kind: ROOM.PRIVATE }));
  await until(() => parties.some((p) => p.kicks.length));
  assert.equal(game.hub.rooms.size, 8);
  for (const p of parties) p.session.leave();
}));

test('an out-of-date client is told', () => withServer({}, async (game) => {
  const socket = new WebSocket(`ws://localhost:${game.port}/ws`);
  socket.binaryType = 'arraybuffer';
  socket.onopen = () => socket.send(new Writer(2).u8(C.HELLO).u8(VERSION + 1).bytes());
  const r = await new Promise((resolve) => { socket.onmessage = (e) => resolve(new Reader(e.data)); });
  assert.equal(r.u8(), S.KICK);
  assert.equal(r.str(), 'version');
  socket.close();
}));

// every module the page loads, followed from client/main.js and the worker, is served: an engine folder new to the
// page must be added to what the server exposes
test('the server serves every module the page imports', async () => {
  const { readFileSync } = await import('node:fs');
  const { dirname, join: joinPath, relative, resolve } = await import('node:path');
  const root = resolve(import.meta.dirname, '..'), seen = new Set(), queue = ['client/main.js', 'client/local/worker.js'];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(joinPath(root, file), 'utf8');
    for (const [, spec] of source.matchAll(/(?:from|import)\s*\(?\s*'(\.{1,2}\/[^']+\.js)'/g)) {
      queue.push(relative(root, resolve(root, dirname(file), spec)));
    }
  }
  await withServer({}, async (game) => {
    const missing = [];
    for (const file of seen) {
      const res = await fetch(`http://localhost:${game.port}/${file}`);
      await res.arrayBuffer();
      if (res.status !== 200) missing.push(`${file}: ${res.status}`);
    }
    assert.deepEqual(missing, []);
    assert.ok(seen.size > 60, `${seen.size} modules`);
    assert.ok(seen.has('engine/quality/governor.js'));
  });
});
