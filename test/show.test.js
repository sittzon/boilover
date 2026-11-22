import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, PHASE, STATUS, RESULT_TICKS } from '../shared/config.js';
import { THROUGH } from '../shared/levels/index.js';
import { targetFor } from '../shared/game/round.js';
import { createRoom, fakeConnection } from './helpers.js';

const LOOK = { body: 1, trim: 2, hat: 3 };

test('a whole show: 64 start, every round cuts the field, one wins', () => {
  const room = createRoom(ROOM.PRIVATE);
  const host = room.join(fakeConnection(), 'Host', LOOK);
  room.requestStart(host);
  assert.equal(room.players.size, 64);
  const fields = [];
  for (let t = 0; t < 60 * 60 * 18 && room.phase !== PHASE.PODIUM; t++) {
    room.update();
    if (room.phase === PHASE.RESULT && room.timer === RESULT_TICKS) fields.push(room.round.qualified.length);
  }
  assert.equal(room.phase, PHASE.PODIUM);
  assert.equal(fields.length, THROUGH.length);
  for (let i = 1; i < fields.length; i++) assert.ok(fields[i] <= fields[i - 1], fields.join());
  assert.equal(fields.at(-1), 1);
  assert.ok(room.players.has(room.winner));
});

test('targets scale to any field', () => {
  for (let index = 0; index < THROUGH.length; index++) {
    for (let n = 2; n <= 64; n++) {
      const target = targetFor(index, n);
      assert.ok(target >= 1 && target < n, `round ${index}, ${n} starting: ${target}`);
    }
  }
});

test('solo waits for a choice after a loss, and retry brings the same field back', () => {
  const room = createRoom(ROOM.SOLO);
  const me = room.join(fakeConnection(), 'Me', LOOK);   // connected, never touches the controls
  for (let t = 0; t < 60 * 180 && room.phase === PHASE.ROUND; t++) room.update();
  assert.equal(room.round.byId.get(me.id).status, STATUS.OUT);
  for (let t = 0; t < RESULT_TICKS + 120; t++) room.update();
  assert.equal(room.phase, PHASE.RESULT);
  room.requestRetry(me);
  assert.equal(room.phase, PHASE.ROUND);
  assert.equal(room.round.index, 0);
  assert.equal(room.round.entries.length, 64);
});

test('watching on moves the show along', () => {
  const room = createRoom(ROOM.SOLO);
  const me = room.join(fakeConnection(), 'Me', LOOK);
  for (let t = 0; t < 60 * 180 && room.phase === PHASE.ROUND; t++) room.update();
  room.requestSkip(me);
  room.update();
  assert.equal(room.phase, PHASE.ROUND);
  assert.equal(room.round.index, 1);
});

test('practice has the field that round has in a show', () => {
  for (const [round, size] of [[0, 64], [1, THROUGH[0]], [5, THROUGH[4]]]) {
    const room = createRoom(ROOM.PRACTICE, { round });
    room.join(fakeConnection(), 'Me', LOOK);
    assert.equal(room.round.entries.length, size);
  }
});
