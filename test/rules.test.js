// The host's rules: how hard a show is, and whether anyone can fall off.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, PHASE, MODE, seconds } from '../shared/config.js';
import { createBody, resetBody } from '../shared/body.js';
import { Field } from '../shared/field.js';
import { step, quantizeInput, IDLE, NO_FALL } from '../shared/physics.js';
import { ROUND_INFO, buildLevel, playlist } from '../shared/levels/index.js';
import { LevelBuilder, KIND } from '../shared/levels/builder.js';
import { DIFFICULTY, TUNING, packRules, unpackRules } from '../shared/levels/difficulty.js';
import { readRoster, readRound, readHello, writeHello } from '../shared/protocol.js';
import { BotBrain } from '../shared/bots/brain.js';
import { Reader } from '../engine/wire/codec.js';
import { mulberry32 } from '../engine/core/math.js';
import { createRoom, fakeConnection } from './helpers.js';

const LOOK = { body: 0, trim: 1, hat: 0 };
const EASY = { difficulty: DIFFICULTY.EASY, noFall: false };
const HARD = { difficulty: DIFFICULTY.HARD, noFall: false };
const find = (id) => ROUND_INFO.findIndex((info) => info.id === id);
const last = (conn, type) => conn.sent.filter((b) => b[0] === type).at(-1);

test('rules fit a byte and come back the same', () => {
  for (const difficulty of [0, 1, 2]) {
    for (const noFall of [false, true]) assert.deepEqual(unpackRules(packRules({ difficulty, noFall })), { difficulty, noFall });
  }
  assert.equal(unpackRules(3).difficulty, DIFFICULTY.HARD);
});

test('a room opens easy, with falling on, unless its opener chose otherwise', () => {
  assert.deepEqual(createRoom(ROOM.PRIVATE).rules, EASY);
  const hello = new Reader(writeHello({ look: LOOK, rules: { difficulty: 2, noFall: true } }));
  hello.u8();
  assert.deepEqual(readHello(hello).rules, { difficulty: 2, noFall: true });
});

test('only the host sets the rules, and everyone OKs them again', () => {
  const room = createRoom(ROOM.PRIVATE, { lobbyTicks: seconds(3) });
  const [host, guest] = ['H', 'G'].map((name) => room.join(fakeConnection(), name, LOOK));
  room.requestReady(guest, true, room.bots, room.rules);
  room.requestRules(guest, HARD);
  assert.deepEqual(room.rules, EASY);
  room.requestRules(host, { difficulty: 1, noFall: true });
  assert.deepEqual(room.rules, { difficulty: 1, noFall: true });
  assert.ok(!guest.ready);
  room.requestReady(guest, true, room.bots, EASY);     // pressed on what was on the screen before
  assert.ok(!guest.ready);
  room.requestReady(guest, true, room.bots, room.rules);
  assert.ok(guest.ready);
  room.update();
  const conn = guest.conn, roster = new Reader(last(conn, 26));
  roster.u8();
  assert.deepEqual(readRoster(roster).rules, { difficulty: 1, noFall: true });
});

test('the rules go out with every round, and the round is built to them', () => {
  const room = createRoom(ROOM.SOLO, { rules: { difficulty: 2, noFall: true } });
  const me = room.join(fakeConnection(), 'Me', LOOK);
  room.requestReady(me, true, room.bots, room.rules);
  room.update();
  assert.equal(room.phase, PHASE.ROUND);
  const r = new Reader(last(me.conn, 27));
  r.u8();
  const msg = readRound(r);
  assert.deepEqual(msg.rules, { difficulty: 2, noFall: true });
  assert.equal(msg.level, room.sequence[0]);
  assert.equal(msg.index, 0);
  assert.equal(room.round.level.difficulty, 2);
  assert.ok(room.round.level.noFall);
});

test('with nobody falling off, a show has no survival rounds', () => {
  const rng = mulberry32(9);
  for (let k = 0; k < 100; k++) {
    const show = playlist(rng, { difficulty: k % 3, noFall: true }), kinds = show.map((i) => ROUND_INFO[i].kind);
    assert.ok(!kinds.includes(KIND.SURVIVAL), show.join());
    assert.equal(ROUND_INFO[show.at(-1)].id, 'hot-plates');
    assert.equal(new Set(show).size, show.length);
  }
});

test('easier is slower, softer and longer, and the same seed lays the same course', () => {
  for (let level = 0; level < ROUND_INFO.length; level++) {
    const easy = buildLevel(level, 31, EASY), hard = buildLevel(level, 31, HARD);
    assert.ok(easy.limit > hard.limit, ROUND_INFO[level].id);
    if (ROUND_INFO[level].gentle) continue;       // these lay out more when it is harder: no solid-for-solid match
    for (let i = 0; i < hard.solids.length; i++) {
      const a = easy.solids[i], b = hard.solids[i];
      if (b.hit && !b.bumper) assert.ok(a.hit < b.hit);
      if (b.move?.spin?.speed) assert.ok(Math.abs(a.move.spin.speed) < Math.abs(b.move.spin.speed));
      if (b.move?.slide) assert.ok(a.move.slide.period > b.move.slide.period);
      if (b.move?.drop !== undefined) assert.equal(a.move.drop, b.move.drop);    // a survival round's clock
    }
    assert.deepEqual(JSON.stringify(buildLevel(level, 31, EASY).solids), JSON.stringify(easy.solids));
  }
});

test('a motion two solids share is slowed once', () => {
  const L = new LevelBuilder({ id: 't', kind: KIND.SURVIVAL, limit: 10 }, 1, EASY), spin = { speed: 1 };
  L.disc(0, 0, 0, 3, { move: { spin } });
  L.disc(9, 0, 0, 3, { move: { spin } });
  const shared = { slide: { by: [1, 0, 0], period: 2 } };
  L.box(0, 0, 9, 1, 1, { move: shared });
  L.box(3, 0, 9, 1, 1, { move: shared });
  const { solids } = L.build();
  assert.equal(solids[0].move.spin.speed, TUNING[0].pace);
  assert.equal(solids[1].move.spin.speed, TUNING[0].pace);
  assert.equal(solids[2].move.slide.period, 2 / TUNING[0].pace);
  assert.equal(spin.speed, 1);
});

test('easy bots run slower and see less', () => {
  const easy = new BotBrain(3, 1), hard = new BotBrain(3, 1);
  easy.reset(buildLevel(0, 1, EASY));
  hard.reset(buildLevel(0, 1, HARD));
  assert.ok(easy.traits.pace < hard.traits.pace && easy.traits.skill < hard.traits.skill);
  assert.equal(hard.traits.pace, hard.base.pace);
});

// a deck with a drop off its far end, and a checkpoint well back
function ledge(noFall) {
  const info = { id: 'ledge', kind: KIND.RACE, limit: 60 };
  const L = new LevelBuilder(info, 1, { difficulty: 0, noFall });
  L.deck(10, -10, 10);
  L.deck(-30, -40, 10);
  L.startGrid(8);
  L.node(0, 0, 0, 4); L.node(-35, 0, 0, 4);
  return new Field(L.build());
}

function walkOff(field) {
  const body = resetBody(createBody(), 0, 0.05, 0);
  let fellAt = -1, lowest = Infinity;
  for (let t = 0; t < seconds(4); t++) {
    step(body, t < seconds(1.5) ? quantizeInput(0, -1, 0) : IDLE, t, field);
    lowest = Math.min(lowest, body.y);
    if (body.mode === MODE.RESPAWN && fellAt < 0) fellAt = t;
  }
  return { body, fellAt, lowest };
}

test('with nobody falling off, a kettle over the edge is back on it at once', () => {
  const { body, fellAt, lowest } = walkOff(ledge(true));
  assert.ok(fellAt > 0);
  assert.ok(lowest > -NO_FALL.drop - 0.6, `dropped to ${lowest}`);
  assert.equal(body.mode, MODE.NORMAL);
  assert.ok(body.z < -8.5 && body.z > -10.5, `put back at ${body.z}, by the edge`);
  assert.ok(Math.abs(body.y) < 0.1 && body.grounded);
});

test('otherwise a fall goes all the way down and back to the checkpoint', () => {
  const { body, lowest } = walkOff(ledge(false));
  assert.ok(lowest < -7);
  assert.ok(body.z > -1, `back at the start, ${body.z}`);
});

test('a survival round ignores the setting', () => {
  assert.ok(!buildLevel(find('tempest'), 1, { difficulty: 0, noFall: true }).noFall);
  assert.ok(buildLevel(find('hot-plates'), 1, { difficulty: 0, noFall: true }).noFall);
});
