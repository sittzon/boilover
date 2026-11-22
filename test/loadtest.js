// 64 real clients (WebSocket, deltas, prediction), each played by a bot brain, through a proxy that adds latency.
//   node test/loadtest.js [clients=64] [seconds=60] [one-way ms=40] [jitter ms=10] [rooms=1]
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import net from 'node:net';
import { createGameServer } from '../server/main.js';
import { Session } from '../client/game/session.js';
import { BotBrain, ThinkBudget } from '../shared/bots/brain.js';
import { ROOM, MODE, PHASE, seconds } from '../shared/config.js';

const CLIENTS_PER_THREAD = 11;

async function delayProxy(port, delay, jitter) {
  const pipe = (from, to) => {
    let due = 0;
    from.on('data', (data) => {
      due = Math.max(due, performance.now() + delay + Math.random() * jitter);   // late, but in order
      setTimeout(() => { if (!to.destroyed) to.write(data); }, due - performance.now());
    });
    from.on('close', () => setTimeout(() => to.destroy(), delay + jitter));
    from.on('error', () => {});
  };
  const proxy = net.createServer((client) => {
    const upstream = net.connect(port, '127.0.0.1');
    client.setNoDelay(true);
    upstream.setNoDelay(true);
    pipe(client, upstream);
    pipe(upstream, client);
  });
  await new Promise((resolve) => proxy.listen(0, '127.0.0.1', resolve));
  return proxy;
}

const percentile = (list, p) => (list.length ? list[Math.min(list.length - 1, Math.floor(p * list.length))] : 0);

async function main() {
  const [clients = 64, duration = 60, delay = 40, jitter = 10, rooms = 1] = process.argv.slice(2).map(Number);
  const game = await createGameServer({ port: 0, dev: true, log: () => {}, roomOptions: { lobbyTicks: seconds(4) } });
  const proxy = await delayProxy(game.port, delay, jitter);
  const url = `ws://127.0.0.1:${proxy.address().port}/ws`;
  const threads = [];
  for (let i = 0; i < clients; i += CLIENTS_PER_THREAD) {
    threads.push(new Worker(new URL(import.meta.url), { workerData: { url, count: Math.min(CLIENTS_PER_THREAD, clients - i), first: i, duration } }));
  }
  // company: rooms of house kettles, to see what more rooms cost
  for (let i = 1; i < rooms; i++) {
    const conn = { open: true, bufferedAmount: 0, send() {}, close() {}, terminate() {} };
    const { Room } = await import('../shared/game/room.js');
    const room = new Room({ kind: ROOM.PRIVATE, createSession: game.hub.createSession });
    room.join(conn, 'Company', { body: 0, trim: 1, hat: 0 });
    room.startShow();
    game.hub.rooms.add(room);
  }

  const ticks = [], out = [];

  const sampler = setInterval(() => {
    const live = game.loop.live();
    if (![...game.hub.rooms].some((room) => room.round && room.round.tick > 0)) return;
    ticks.push(live);
    out.push(live.outKBs);
  }, 2000);
  const reports = await Promise.all(threads.map((t) => new Promise((resolve, reject) => {
    t.once('message', resolve);
    t.once('error', reject);
  })));
  clearInterval(sampler);

  const all = reports.flat(), errors = all.flatMap((c) => c.errors).sort((a, b) => a - b);
  const mean = (f) => all.reduce((sum, c) => sum + f(c), 0) / all.length;
  console.log(`clients      ${all.length} connected ${all.filter((c) => c.joined).length}, in a round ${all.filter((c) => c.played).length}`);
  console.log(`network      ${delay} ms each way, up to ${jitter} ms jitter; rtt seen ${mean((c) => c.rtt).toFixed(0)} ms, lead ${mean((c) => c.lead).toFixed(1)} ticks`);
  console.log(`per client   ${mean((c) => c.down).toFixed(1)} KB/s down, ${mean((c) => c.up).toFixed(1)} KB/s up`);
  console.log(`corrections  median ${(percentile(errors, 0.5) * 100).toFixed(1)} cm, p90 ${(percentile(errors, 0.9) * 100).toFixed(1)} cm, ` +
    `p99 ${(percentile(errors, 0.99) * 100).toFixed(1)} cm, over 1 m ${((errors.filter((e) => e > 1).length / errors.length) * 100).toFixed(2)}%`);
  console.log(`server       tick avg ${(ticks.reduce((s, t) => s + t.avgTickMs, 0) / ticks.length).toFixed(2)} ms, ` +
    `worst ${Math.max(...ticks.map((t) => t.maxTickMs)).toFixed(1)} ms, rate ${Math.min(...ticks.map((t) => t.tickRate))}-${Math.max(...ticks.map((t) => t.tickRate))} Hz, ` +
    `${(out.reduce((s, v) => s + v, 0) / out.length).toFixed(0)} KB/s out, ${game.hub.rooms.size} room(s)`);
  for (const t of threads) await t.terminate();
  proxy.close();
  await game.close();
  process.exit(0);
}

function client(url, i) {
  const session = new Session({
    name: `Load ${i}`, url,
    join: { kind: ROOM.PUBLIC, fresh: true, look: { body: i % 16, trim: (i + 3) % 16, hat: i % 8 } },
  });
  const brain = new BotBrain(i, 777), budget = new ThinkBudget(1e6), errors = [];
  let level = null, played = false, saidOk = 0;
  const correct = session.me.correct.bind(session.me);
  session.me.correct = (...args) => {
    const { body } = session.me, { x, y, z, mode } = body, was = session.me.active;
    correct(...args);
    const live = was && mode !== MODE.RESPAWN && body.mode !== MODE.RESPAWN && session.round?.start < args[0].tick;
    if (live) errors.push(Math.hypot(body.x - x, body.y - y, body.z - z));
  };
  const sample = () => {
    const { round, me } = session;
    if (!round || !me.active) return { mx: 0, mz: 0, buttons: 0 };
    if (round.level !== level) { level = round.level; brain.reset(level); }
    const tick = me.tick - round.start;
    if (tick < 0) return { mx: 0, mz: 0, buttons: 0 };
    played = true;
    budget.refill();
    const { mx, mz, buttons } = brain.control(me.body, tick, round.field, budget, me.others.slice());
    return { mx, mz, buttons };
  };
  session.connect();
  return {
    session,
    frame(dt) {
      session.update(dt, sample);
      if (session.phase === PHASE.LOBBY && session.id >= 0 && !session.ready && performance.now() - saidOk > 500) {
        session.setReady(true);
        saidOk = performance.now();
      }
      while (session.nextEvent());
    },
    report(elapsed) {
      const { net: connection } = session;
      return {
        errors, played, joined: session.id >= 0, rtt: connection.rtt, lead: session.me.lead,
        down: connection.bytesIn / 1024 / elapsed, up: connection.bytesOut / 1024 / elapsed,
      };
    },
  };
}

function clients() {
  const { url, count, first, duration } = workerData;
  console.warn = () => {};
  const list = Array.from({ length: count }, (_, i) => client(url, first + i));
  const began = performance.now();
  let last = began;
  const timer = setInterval(() => {
    const now = performance.now(), dt = (now - last) / 1000;
    last = now;
    for (const c of list) c.frame(dt);
    if (now - began < duration * 1000) return;
    clearInterval(timer);
    parentPort.postMessage(list.map((c) => c.report((now - began) / 1000)));
    for (const c of list) c.session.leave();
  }, 16);
}

if (isMainThread) await main();
else clients();
