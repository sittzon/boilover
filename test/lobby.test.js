// The lobby's ready check, the bots it can be given, and shows with few kettles or none but people.
import test from 'node:test';
import assert from 'node:assert/strict';
import { ROOM, PHASE, STATUS, MODE, BOTS_FILL, MAX_PLAYERS, seconds } from '../shared/config.js';
import { Hub } from '../shared/game/hub.js';
import { IDLE } from '../shared/physics.js';
import { SHOW_LENGTH, THROUGH, botsBeside } from '../shared/levels/index.js';
import { targetFor } from '../shared/game/round.js';
import { Session } from '../client/game/session.js';
import { readRoster, writeRoster, writeHello, readHello } from '../shared/protocol.js';
import { Reader } from '../engine/wire/codec.js';
import { createRoom, fakeConnection, quietSession } from './helpers.js';

const LOOK = { body: 0, trim: 1, hat: 0 };
const COUNTDOWN = seconds(3);

function lobby(n, options = {}, kind = ROOM.PUBLIC) {
  const room = createRoom(kind, options);
  const people = Array.from({ length: n }, (_, i) => room.join(fakeConnection(), `P${i}`, LOOK));
  return { room, people };
}
const run = (room, ticks) => { for (let i = 0; i < ticks; i++) room.update(); };
const ok = (room, ...people) => { for (const p of people) room.requestReady(p, true, room.bots, room.rules); };

function started(n, options, kind) {
  const it = lobby(n, options, kind);
  ok(it.room, ...it.people);
  run(it.room, COUNTDOWN + 2);
  assert.equal(it.room.phase, PHASE.ROUND);
  return it;
}

for (const [name, kind] of [['public', ROOM.PUBLIC], ['private', ROOM.PRIVATE]]) {
  test(`a ${name} lobby waits for as long as anyone has not pressed OK`, () => {
    const { room, people } = lobby(3, {}, kind);
    ok(room, people[0], people[1]);
    run(room, seconds(600));
    assert.equal(room.phase, PHASE.LOBBY);
    ok(room, people[2]);
    run(room, COUNTDOWN - 2);
    assert.equal(room.phase, PHASE.LOBBY);
    run(room, 4);
    assert.equal(room.phase, PHASE.ROUND);
  });

  test(`taking OK back stops a ${name} countdown`, () => {
    const { room, people } = lobby(2, {}, kind);
    ok(room, ...people);
    run(room, 90);
    room.requestReady(people[0], false, room.bots, room.rules);
    run(room, seconds(20));
    assert.equal(room.phase, PHASE.LOBBY);
  });
}

test('someone joining stops the countdown until they press OK', () => {
  const { room, people } = lobby(2);
  ok(room, ...people);
  run(room, 90);
  const late = room.join(fakeConnection(), 'Late', LOOK);
  run(room, seconds(20));
  assert.equal(room.phase, PHASE.LOBBY);
  ok(room, late);
  run(room, COUNTDOWN + 2);
  assert.equal(room.phase, PHASE.ROUND);
  assert.ok(room.round.byId.has(late.id));
});

test('someone leaving stops holding the others up', () => {
  const { room, people } = lobby(3);
  ok(room, people[0], people[1]);
  room.leave(people[2]);
  run(room, COUNTDOWN + 2);
  assert.equal(room.phase, PHASE.ROUND);
});

test('a dropped connection is waited for, briefly in public', () => {
  const { room, people } = lobby(3);
  ok(room, ...people);
  room.detach(people[2]);
  run(room, seconds(14));
  assert.equal(room.phase, PHASE.LOBBY);
  run(room, seconds(5));
  assert.equal(room.phase, PHASE.ROUND);
  assert.equal(room.round.entries.filter((e) => !e.player.bot).length, 2);
});

test('a party waits for whoever went to share the code', () => {
  const { room, people } = lobby(2, {}, ROOM.PRIVATE);
  ok(room, ...people);
  room.detach(people[0]);
  run(room, seconds(170));
  assert.equal(room.phase, PHASE.LOBBY);
  room.attach(people[0], fakeConnection());
  run(room, COUNTDOWN + 2);
  assert.equal(room.phase, PHASE.ROUND);
});

test('only the host sets the bots, and then everyone OKs again', () => {
  const { room, people: [host, guest] } = lobby(2);
  ok(room, host, guest);
  room.requestBots(guest, 4);
  assert.equal(room.bots, BOTS_FILL);
  room.requestBots(host, 4);
  assert.equal(room.bots, 4);
  assert.ok(!host.ready && !guest.ready);
  room.requestReady(guest, true, BOTS_FILL, room.rules);      // pressed on the old setting
  assert.equal(guest.ready, false);
  room.leave(host);
  room.requestBots(guest, 0);                     // the host now
  assert.equal(room.bots, 0);
});

test('nothing changes the bots or OKs once a show runs', () => {
  const { room, people } = started(2, { bots: 0 });
  room.requestBots(people[0], 9);
  room.requestReady(people[0], false, 0, room.rules);
  assert.equal(room.bots, 0);
  assert.equal(room.phase, PHASE.ROUND);
});

test('bots: none, some, or the seats that are free', () => {
  for (const [n, bots, total] of [[2, 0, 2], [5, 0, 5], [64, 0, 64], [1, 1, 2], [3, 7, 10], [60, 20, 64], [3, BOTS_FILL, 64]]) {
    const { room } = started(n, { bots });
    assert.equal(room.round.entries.length, total, `${n} people, ${bots} bots`);
    assert.equal(room.round.entries.filter((e) => e.player.bot).length, total - n, `${n} people, ${bots} bots`);
  }
  assert.equal(botsBeside(BOTS_FILL, 10), MAX_PLAYERS - 10);
});

test('online without bots waits for a second player', () => {
  for (const kind of [ROOM.PUBLIC, ROOM.PRIVATE]) {
    const { room, people } = lobby(1, { bots: 0 }, kind);
    ok(room, ...people);
    run(room, seconds(120));
    assert.equal(room.phase, PHASE.LOBBY);
    ok(room, room.join(fakeConnection(), 'Two', LOOK));
    run(room, COUNTDOWN + 2);
    assert.equal(room.round.entries.length, 2);
  }
});

test('solo opens a lobby, starts on OK, and may be all alone', () => {
  for (const [bots, total] of [[0, 1], [5, 6], [BOTS_FILL, 64]]) {
    const { room, people } = lobby(1, { bots }, ROOM.SOLO);
    run(room, seconds(30));
    assert.equal(room.phase, PHASE.LOBBY);
    ok(room, ...people);
    run(room, 1);
    assert.equal(room.round.entries.length, total);
  }
});

test('play again comes back to the lobby with nobody OK', () => {
  const { room, people } = started(2, { bots: 3 }, ROOM.PRIVATE);
  room.phase = PHASE.OVER;
  room.requestAgain(people[0]);
  run(room, seconds(10));
  assert.equal(room.phase, PHASE.LOBBY);
  assert.equal(room.players.size, 2);
  assert.ok(people.every((p) => !p.ready));
});

test('practice starts at once, whatever the bots setting', () => {
  const room = createRoom(ROOM.PRACTICE, { round: 1, bots: 0 });
  room.join(fakeConnection(), 'Me', LOOK);
  assert.equal(room.phase, PHASE.ROUND);
  assert.equal(room.round.entries.length, THROUGH[0]);
});

test('with bots off nobody is ever played by a bot', () => {
  const { room, people } = started(3, { bots: 0 });
  const entry = room.round.byId.get(people[1].id);
  assert.notEqual(room.control(entry), null);
  room.detach(people[1]);
  assert.equal(room.control(entry), IDLE, 'stands still while away');
  run(room, seconds(47));
  assert.equal(room.control(entry), IDLE);
  assert.ok(entry.status === STATUS.OUT || room.phase !== PHASE.ROUND, 'out once the seat lapses');
});

test('with some bots on, a bot takes over as before', () => {
  const { room, people } = started(3, { bots: 4 });
  room.leave(people[1]);
  assert.equal(room.control(room.round.byId.get(people[1].id)), null);
});

test('who left a bot-free show is not in the next round', () => {
  const { room, people } = started(4, { bots: 0 });
  room.leave(people[3]);
  assert.equal(room.round.byId.get(people[3].id).status, STATUS.OUT);
  room.round.entries.slice(0, 3).forEach((e) => room.round.qualify(e));
  room.afterResult();
  assert.deepEqual(room.round.entries.map((e) => e.id).sort(), people.slice(0, 3).map((p) => p.id).sort());
});

test('the last one left in a bot-free show wins it', () => {
  const { room, people } = started(2, { bots: 0 });
  room.leave(people[1]);
  room.round.qualify(room.round.byId.get(people[0].id));
  room.afterResult();
  assert.equal(room.phase, PHASE.PODIUM);
  assert.equal(room.winner, people[0].id);
});

test('leaving the final hands it to the one who stayed', () => {
  const { room, people } = started(2, { bots: 0 });
  room.beginRound(5, people);
  room.leave(people[0]);
  room.round.tick = 0;
  run(room, 1);
  assert.equal(room.round.qualified[0].id, people[1].id);
});

test('when everybody has left the room goes', () => {
  const { room, people } = started(2, { bots: 0 });
  for (const p of people) room.leave(p);
  assert.ok(room.abandoned);
});

test('falling in a round with nobody to spare still goes through', () => {
  const { room, people } = started(2, { bots: 0 });
  room.beginRound(4, people);
  const { round } = room, [first] = round.entries;
  assert.ok(round.open);
  first.body.mode = MODE.RESPAWN;
  round.tick = 0;
  assert.ok(round.rule.update(round));
  round.rule.finish(round);
  assert.equal(first.status, STATUS.QUALIFIED);
  assert.equal(round.qualified.length, 2);
});

test('every size of show narrows evenly to a final', () => {
  for (let show = 1; show <= MAX_PLAYERS; show++) {
    let field = show;
    for (let index = 0; index < SHOW_LENGTH; index++) {
      if (index === SHOW_LENGTH - 1) assert.ok(field >= Math.min(2, show), `show of ${show}`);
      const next = targetFor(index, field, show);
      assert.ok(next <= field && next >= 1, `show of ${show}, round ${index}`);
      if (show === MAX_PLAYERS) assert.equal(next, THROUGH[index]);
      field = next;
    }
    assert.equal(field, 1);
  }
});

test('small shows reach the podium through all six rounds', () => {
  for (const total of [2, 4, 9]) {
    const { room, people } = lobby(1, { bots: total - 1 }, ROOM.SOLO);
    ok(room, ...people);
    run(room, 1);
    people[0].bot = true;                          // played by a brain
    const played = new Set();
    for (let t = 0; t < seconds(15 * 60) && room.phase !== PHASE.PODIUM; t++) {
      played.add(room.round.index);
      room.update();
    }
    assert.equal(room.phase, PHASE.PODIUM, `show of ${total}`);
    assert.equal(played.size, SHOW_LENGTH, `show of ${total}`);
    assert.ok(room.players.has(room.winner));
  }
});

test('a podium of three reaches back past a final of two', () => {
  const { runnersUp } = Session.prototype;
  assert.deepEqual(runnersUp.call({ outs: [, [7], , , , [4]] }, 1), [4, 7]);
  assert.deepEqual(runnersUp.call({ outs: [[9, 1], , , , , [2, 3, 5, 4]] }, 1), [4, 5]);
});

test('the bot setting and the OKs travel', () => {
  const hello = new Reader(writeHello({ look: LOOK, bots: 9 }));
  hello.u8();
  assert.equal(readHello(hello).bots, 9);
  const { room, people } = lobby(2, { bots: 9 });
  ok(room, people[1]);
  const r = new Reader(writeRoster(room.hostId, room.bots, room.rules, [...room.players.values()]));
  r.u8();
  const roster = readRoster(r);
  assert.equal(roster.bots, 9);
  assert.deepEqual([...roster.players.values()].map((p) => p.ready), [false, true]);
});

test('a lobby cannot be used to flood everyone with rosters', () => {
  const { room, people } = lobby(8);
  run(room, 20);
  const sent = people[0].conn.sent.length;
  for (let t = 0; t < seconds(1); t++) {
    room.requestReady(people[1], t % 2 === 0, room.bots, room.rules);
    room.update();
  }
  assert.ok(people[0].conn.sent.length - sent <= 8);
});

test('matchmaking puts people in the waiting lobby, with the opener\u2019s bots', () => {
  const hub = new Hub({ createSession: quietSession });
  const enter = (bots) => {
    const conn = fakeConnection();
    hub.accept(conn).receive(writeHello({ kind: ROOM.PUBLIC, look: LOOK, bots }));
  };
  enter(0);
  enter(BOTS_FILL);
  assert.equal(hub.rooms.size, 1);
  const [room] = hub.rooms;
  assert.equal(room.bots, 0);
  assert.equal(room.connected.length, 2);
});

for (const [name, kind] of [['public', ROOM.PUBLIC], ['private', ROOM.PRIVATE]]) {
  test(`the hub keeps a ${name} lobby for as long as someone is in it`, () => {
    const hub = new Hub({ createSession: quietSession }), conn = fakeConnection();
    conn.send = () => {};
    hub.accept(conn).receive(writeHello({ kind, look: LOOK, bots: 0 }));
    const [room] = hub.rooms;
    for (let i = 0; i < seconds(2 * 60 * 60); i++) hub.update();
    assert.ok(hub.rooms.has(room));
    assert.equal(room.phase, PHASE.LOBBY);
  });
}
