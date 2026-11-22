import test from 'node:test';
import assert from 'node:assert/strict';
import { MODE, BTN, PHYS } from '../shared/config.js';
import { createBody, resetBody, copyBody, readBody, writeBody } from '../shared/body.js';
import { Field } from '../shared/field.js';
import { step, quantizeInput, IDLE } from '../shared/physics.js';
import { buildLevel, ROUNDS } from '../shared/levels/index.js';
import { LevelBuilder } from '../shared/levels/builder.js';
import { Reader, Writer } from '../engine/wire/codec.js';

function flat(extra = () => {}) {
  const L = new LevelBuilder({ id: 'test', kind: 'survival' }, 1);
  L.box(0, 0, 0, 200, 200);
  extra(L);
  L.spawns.push([0, 0.05, 0, 0]);
  return new Field(L.build());
}

function settled(field, x = 0, z = 0, top = 0.05) {
  const body = resetBody(createBody(), x, top, z);
  for (let t = 0; t < 30; t++) step(body, IDLE, t, field);
  return body;
}

test('running reaches run speed and stays on the deck', () => {
  const field = flat(), body = settled(field);
  for (let t = 30; t < 90; t++) step(body, quantizeInput(0, -1, 0), t, field);
  assert.ok(Math.abs(-body.vz - PHYS.run) < 0.05);
  assert.ok(Math.abs(body.y) < 0.01);
  assert.equal(body.grounded, 1);
});

test('a held jump goes higher than a tap, and both land', () => {
  const apex = (hold) => {
    const field = flat(), body = settled(field);
    let top = 0;
    for (let t = 30; t < 120; t++) {
      step(body, quantizeInput(0, 0, t - 30 < hold ? BTN.JUMP : 0), t, field);
      top = Math.max(top, body.y);
    }
    assert.equal(body.grounded, 1);
    return top;
  };
  const tap = apex(2), held = apex(60);
  assert.ok(held > 1.6 && held < 2, `held ${held}`);
  assert.ok(tap < held - 0.5, `tap ${tap}`);
});

test('a blast needs full pressure', () => {
  const field = flat(), body = settled(field);
  step(body, quantizeInput(1, 0, BTN.BLAST), 30, field);
  assert.equal(body.mode, MODE.BLAST);
  assert.ok(body.vx >= PHYS.blastSpeed - 0.01);
  for (let t = 31; t < 70; t++) step(body, IDLE, t, field);
  step(body, quantizeInput(1, 0, BTN.BLAST), 70, field);
  assert.notEqual(body.mode, MODE.BLAST);
});

test('a moving deck carries whoever stands on it', () => {
  const field = flat((L) => L.box(0, 2, 0, 6, 6, { move: { slide: { by: [10, 0, 0], period: 8 } } }));
  const deck = field.solids[1], body = settled(field, 0, 0, 2.05);
  for (let t = 30; t < 240; t++) step(body, IDLE, t, field);
  assert.ok(Math.abs(body.x - field.pose(deck, 240)[9]) < 0.06, `off by ${body.x - field.pose(deck, 240)[9]}`);
  assert.ok(Math.abs(body.y - 2) < 0.02);
});

test('prediction replays exactly from what the snapshot carries', () => {
  for (let index = 0; index < ROUNDS.length; index++) {
    const field = new Field(buildLevel(index, 42)), [x, y, z, yaw] = field.level.spawns[0];
    const server = resetBody(createBody(), x, y, z, yaw), client = createBody();
    const input = (t) => quantizeInput(Math.sin(t / 40), -1, (t % 97 < 5 ? BTN.JUMP : 0) | (t % 151 === 0 ? BTN.BLAST : 0));
    for (let t = 0; t < 420; t++) {
      if (t % 30 === 0) {
        const w = new Writer(80);
        writeBody(w, server);
        copyBody(client, readBody(new Reader(w.bytes()), createBody()));
      }
      step(server, input(t), t, field, 0);
      step(client, input(t), t, field, 0);
      assert.deepEqual([client.x, client.y, client.z], [server.x, server.y, server.z], `round ${index}, tick ${t}`);
    }
  }
});

test('levels are the same from the same seed and fit the wire', () => {
  for (let index = 0; index < ROUNDS.length; index++) {
    const a = buildLevel(index, 9), b = buildLevel(index, 9);
    assert.deepEqual(a.solids, b.solids);
    assert.deepEqual(a.spawns, b.spawns);
    assert.ok(a.solids.length < 255);
    assert.ok(a.spawns.length >= 64, `${a.id} has ${a.spawns.length} spawns`);
  }
});

test('nobody is lost while the countdown runs', () => {
  for (let index = 0; index < ROUNDS.length; index++) {
    const field = new Field(buildLevel(index, 1234));
    for (const [x, y, z, yaw] of field.level.spawns) {
      const body = resetBody(createBody(), x, y, z, yaw);
      for (let t = -510; t < 0; t += 1) step(body, IDLE, t, field);
      assert.equal(body.mode, MODE.NORMAL, `${field.level.id} spawn ${x},${z}`);
    }
  }
});
