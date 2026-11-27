// The Boilover server: the PWA, the WebSocket endpoint and every room, on fieldkit's server parts.
//
//   npm start                                   http://localhost:8080
//   PORT, DEV=1, MAX_ROOMS, MAX_PER_IP, ALLOWED_ORIGINS, TRUST_PROXY=1, LOBBY_SECONDS, STATS_TOKEN
import http from 'node:http';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createStaticHost } from '../engine/server/static.js';
import { attachWebSockets } from '../engine/server/sockets.js';
import { SnapshotSession, createNetStats } from '../engine/server/session.js';
import { startLoop } from '../engine/server/loop.js';
import { sendJson, fromLocalTool, lanAddresses } from '../engine/server/http.js';
import { S, TICK_RATE, seconds } from '../shared/config.js';
import { Hub } from '../shared/game/hub.js';
import { hardenUpgrades, hardenConnection, trackSockets } from './hardening.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ENGINE_PARTS = ['core', 'wire', 'client', 'input', 'audio', 'gfx', 'quality', 'assets'];
const STATS_HEADER = 'X-Boilover-Stats';
const TYPES = { events: S.EVENTS, snapshot: S.SNAPSHOT, delta: S.DELTA };
// the developers' inspector (/inspector.html): never downloaded for offline play, and never answered by the worker,
// which would otherwise give every navigation the game's own page
const INSPECTOR = ['/inspector.html', '/client/inspector/', '/css/inspector.css'];

const HEADERS = {
  'Content-Security-Policy': [
    "default-src 'self'", "img-src 'self' data: blob:", "connect-src 'self' ws: wss:", "worker-src 'self'",
    "object-src 'none'", "base-uri 'none'", "frame-ancestors 'self'",
  ].join('; '),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'same-origin',
};

export function createGameServer({
  port = 8080, dev = false, maxRooms = 24, maxPerIp = 80, allowedOrigins = [], trustProxy = false,
  statsToken = '', roomOptions = {}, log = console.log,
} = {}) {
  const stats = createNetStats();
  const hub = new Hub({
    maxRooms, roomOptions, log,
    createSession: (conn) => new SnapshotSession(conn, { types: TYPES, stats }),
  });
  const statics = createStaticHost({
    mounts: [
      ...ENGINE_PARTS.map((part) => [`/engine/${part}/`, join(ROOT, 'engine', part)]),
      ['/shared/', join(ROOT, 'shared')],
      ['/client/', join(ROOT, 'client')],
      ['/', join(ROOT, 'public')],
    ],
    dev, log, headers: HEADERS,
    sw: { name: 'boilover', lazy: INSPECTOR, bypass: ['/ws', '/api', '/healthz', ...INSPECTOR] },
  });

  const server = http.createServer((req, res) => {
    let pathname;
    try {
      ({ pathname } = new URL(req.url, 'http://host'));
    } catch {
      res.writeHead(400);
      return res.end();
    }
    if (pathname === '/healthz') return sendJson(res, 200, { ok: true });
    if (pathname === '/api/status') return sendJson(res, 200, hub.stats());
    if (pathname === '/api/stats') {
      if (!fromLocalTool(req, { header: STATS_HEADER, token: statsToken })) return sendJson(res, 404, {});
      return sendJson(res, 200, { ...hub.stats(), net: stats, loop: loop.live(), heapMB: process.memoryUsage().heapUsed / 1048576 });
    }
    statics.serve(req, res, pathname);
  });

  const destroySockets = trackSockets(server);
  hardenUpgrades(server);
  const sockets = attachWebSockets(server, {
    path: '/ws', maxPerIp, allowedOrigins, trustProxy, maxPayload: 1024,
    onConnection(ws, ip) {
      hardenConnection(ws);
      const peer = hub.accept(ws, ip);
      ws.on('message', (data, binary) => (binary ? peer.receive(data) : ws.close(1003, 'binary only')));
      ws.on('close', () => peer.closed());
    },
  });
  const loop = startLoop({ rate: TICK_RATE, step: () => hub.update(), bytes: () => stats.bytesTotal, log });

  return new Promise((resolve, reject) => {
    server.once('error', (error) => { loop.stop(); reject(error); });
    server.listen(port, () => resolve({
      hub, server, port: server.address().port, loop,
      close: () => new Promise((done) => {
        loop.stop();
        for (const conn of sockets.conns) conn.terminate();
        server.close(done);
        destroySockets();
      }),
    }));
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const env = process.env, roomOptions = {};
  if (env.LOBBY_SECONDS) roomOptions.lobbyTicks = seconds(Number(env.LOBBY_SECONDS));
  const game = await createGameServer({
    port: Number(env.PORT) || 8080,
    dev: env.DEV === '1',
    maxRooms: Number(env.MAX_ROOMS) || 24,
    maxPerIp: Number(env.MAX_PER_IP) || 80,
    allowedOrigins: env.ALLOWED_ORIGINS ? env.ALLOWED_ORIGINS.split(',') : [],
    trustProxy: env.TRUST_PROXY === '1',
    statsToken: env.STATS_TOKEN,
    roomOptions,
  });
  console.log(`[boilover] http://localhost:${game.port}`);
  for (const { url } of lanAddresses(game.port)) console.log(`[boilover] on your network: ${url}`);
  const stop = () => game.close().then(() => process.exit(0));
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}
