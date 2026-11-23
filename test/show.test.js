import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, PHASE, STATUS, RESULT_TICKS, E, MODE, PHYS } from '../shared/config.js';
import { THROUGH, ROUND_INFO, SHOW_LENGTH, isFinal, playlist } from '../shared/levels/index.js';
import { DIFFICULTY } from '../shared/levels/difficulty.js';
import { mulberry32 } from '../engine/core/math.js';
import { HOB, litHobs } from '../shared/levels/hot-plates.js';
import { Round, targetFor } from '../shared/game/round.js';
import { RULES } from '../shared/game/rules.js';
import { createRoom, fakeConnection } from './helpers.js';

const LOOK = { body: 1, trim: 2, hat: 3 };
const find = (id) => ROUND_INFO.findIndex((info) => info.id === id);

test('a whole show: 64 start, every round cuts the field, one wins', () => {
  const room = createRoom(ROOM.PRIVATE);
  const host = room.join(fakeConnection(), 'Host', LOOK);
  room.startShow();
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
      assert.ok(target >= 1 && target <= n, `round ${index}, ${n} starting: ${target}`);
      assert.ok(isFinal(index) ? target === 1 : target >= 2, `round ${index}, ${n} starting: ${target}`);
    }
  }
});

test('solo waits for a choice after a loss, and retry brings the same field back', () => {
  const room = createRoom(ROOM.SOLO);
  const me = room.join(fakeConnection(), 'Me', LOOK);   // connected, never touches the controls
  room.requestReady(me, true, room.bots, room.rules);
  room.update();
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
  room.requestReady(me, true, room.bots, room.rules);
  room.update();
  for (let t = 0; t < 60 * 180 && room.phase === PHASE.ROUND; t++) room.update();
  room.requestSkip(me);
  room.update();
  assert.equal(room.phase, PHASE.ROUND);
  assert.equal(room.round.index, 1);
});

test('practice has the field that round has in a show', () => {
  const cases = [['morning-rush', 64], ['clockwork-crossing', THROUGH[0]], ['hot-plates', THROUGH[4]], ['toaster-hop', THROUGH[1]]];
  for (const [id, size] of cases) {
    const round = find(id);
    const room = createRoom(ROOM.PRACTICE, { round });
    room.join(fakeConnection(), 'Me', LOOK);
    assert.equal(room.round.entries.length, size);
  }
});

function finalRound(seed = 11) {
  const brain = { reset() {} }, outs = [];
  const players = Array.from({ length: 8 }, (_, id) => ({ id, brain }));
  const round = new Round({ index: SHOW_LENGTH - 1, level: find('hot-plates'), seed, players, emit: (type, id) => type === E.OUT && outs.push(id) });
  round.tick = 0;
  return { round, outs };
}

test('a show is three courses, the two survival rounds and a course for the final', () => {
  const rng = mulberry32(5), seen = new Set();
  for (let k = 0; k < 200; k++) {
    const difficulty = k % 3, show = playlist(rng, { difficulty, noFall: false }), ids = show.map((i) => ROUND_INFO[i].id);
    assert.equal(show.length, SHOW_LENGTH);
    assert.equal(new Set(show).size, SHOW_LENGTH, ids.join());
    assert.ok([0, 1, 2, 5].every((at) => ROUND_INFO[show[at]].kind === 'race'), ids.join());
    assert.deepEqual(ids.slice(3, 5), ['lazy-susan', 'tempest']);
    if (difficulty === DIFFICULTY.EASY) assert.ok(ROUND_INFO[show[0]].gentle && ROUND_INFO[show[1]].gentle, ids.join());
    for (const i of show) seen.add(i);
  }
  assert.equal(seen.size, ROUND_INFO.length - 1, 'every round but Hot Plates gets played');
  assert.ok(!seen.has(find('hot-plates')));
  assert.ok(isFinal(5) && !isFinal(4));
  assert.equal(targetFor(4, 14), 8);
  assert.equal(targetFor(5, 8), 1);
});

test('two kettles full at the same moment play on until one leads', () => {
  const { round } = finalRound(), [a, b] = round.entries, full = HOB.target * HOB.every;
  a.heat = b.heat = full;
  const score = RULES[round.level.kind];
  score.update(round);
  assert.equal(round.qualified.length, 0);
  const hob = round.level.burners[litHobs(round.level, 0)[0]];
  Object.assign(b.body, { x: hob.x, y: hob.y, z: hob.z });
  assert.ok(score.update(round));
  assert.deepEqual(round.qualified, [b]);
});

test('second and third on the podium are the hottest of the rest', () => {
  const { round, outs } = finalRound();
  round.entries.forEach((e, i) => { e.heat = [30, 900, 80, 700, 10, 800, 60, 50][i]; });
  RULES[round.level.kind].finish(round);
  assert.deepEqual(round.qualified.map((e) => e.id), [1]);
  assert.deepEqual(outs.slice(-2).reverse(), [5, 3]);
});

test('a dead heat on time does not go to the lowest id', () => {
  const winners = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const { round } = finalRound(seed);
    RULES[round.level.kind].finish(round);
    winners.add(round.qualified[0].id);
  }
  assert.ok(winners.size > 3, [...winners].join());
});

test('the final starts everyone alike, one to each of the first eight spots', () => {
  const { round } = finalRound();
  const radii = round.entries.map((e) => Math.hypot(e.body.x, e.body.z));
  assert.ok(Math.max(...radii) - Math.min(...radii) < 0.01, radii.join());
});

test('falling in the same tick is not ranked by the list', () => {
  const kept = new Set();
  for (let seed = 1; seed <= 24; seed++) {
    const players = Array.from({ length: 14 }, (_, id) => ({ id, brain: { reset() {} } }));
    const round = new Round({ index: 4, level: find('tempest'), seed, players, emit() {} }), survival = RULES[round.level.kind];
    for (const e of round.entries) e.body.mode = MODE.RESPAWN;
    assert.ok(survival.update(round));
    survival.finish(round);
    assert.equal(round.qualified.length, 8);
    kept.add(round.qualified.map((e) => e.id).sort((a, b) => a - b).join());
  }
  assert.ok(kept.size > 3);
});

test('a blast hits the nearest kettle, not the first in the list', () => {
  const { round } = finalRound(), [far, blaster, near] = round.entries;
  round.emit = () => {};
  round.entries = [far, blaster, near];
  Object.assign(blaster.body, { x: 0, y: 2, z: 0, vx: 0, vz: -14, mode: MODE.BLAST, timer: PHYS.blastTicks - 3 });
  Object.assign(far.body, { x: 0, y: 2, z: -1.2, mode: MODE.NORMAL, safe: 0 });
  Object.assign(near.body, { x: 0, y: 2, z: -0.8, mode: MODE.NORMAL, safe: 0 });
  round.bash();
  assert.equal(near.body.mode, MODE.STUN);
  assert.equal(far.body.mode, MODE.NORMAL);
});

test('a course as the final: the first over the line wins, the next two by distance', () => {
  const brain = { reset() {} }, outs = [], wins = [];
  const players = Array.from({ length: 6 }, (_, id) => ({ id, brain }));
  const round = new Round({ index: SHOW_LENGTH - 1, level: find('jelly-jump'), seed: 3, players,
    emit: (type, id) => { if (type === E.OUT) outs.push(id); if (type === E.QUALIFY) wins.push(id); } });
  assert.ok(round.final);
  assert.equal(round.target, 1);
  round.tick = 0;
  round.entries.forEach((e, i) => Object.assign(e.body, { z: [-40, -90, -20, -110, -60, -10][i], y: 3, mode: MODE.NORMAL }));
  round.entries[3].body.z = round.level.finishZ - 1;
  const race = RULES[round.level.kind];
  assert.ok(race.update(round));
  race.finish(round);
  assert.deepEqual(wins, [3]);
  assert.deepEqual(outs.slice(-2).reverse(), [1, 4]);
});
