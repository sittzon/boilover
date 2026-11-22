// Guards for edge cases in fieldkit's WebSocket layer, kept here so the vendored engine stays unmodified.
//   sockets.js  new URL() throws on some upgrade targets ('//'); a refused upgrade has no error listener and, being
//               only half closed, stays open for as long as the client likes
//   ws.js       frames are still parsed and delivered after close(), and what arrives then is still buffered;
//               a fragmented message's bytes are capped but not its fragments; pings are answered however much
//               is already waiting to be sent
const MAX_FRAGMENTS = 16;
const MAX_UNREAD = 1024 * 1024;   // bytes sent that the peer has not taken
const LINGER_MS = 1000;

export function hardenUpgrades(server) {
  server.prependListener('upgrade', (req, socket) => {
    socket.on('error', () => {});
    // 'finish' is our side having ended: a refusal, or a close
    socket.once('finish', () => setTimeout(() => socket.destroy(), LINGER_MS).unref());
    try {
      new URL(req.url, 'http://host');
    } catch {
      req.url = '/invalid';
    }
  });
}

export function hardenConnection(ws) {
  const parse = ws._parseFrame.bind(ws);
  ws._parseFrame = () => {
    if (!ws.open) return false;
    if (ws.fragments.length > MAX_FRAGMENTS || ws.bufferedAmount > MAX_UNREAD) {
      ws.terminate();
      return false;
    }
    return parse();
  };
  // runs after the engine's own listener, so a closed connection never holds more than one chunk
  ws.socket.on('data', () => {
    if (!ws.open) ws.buffer = Buffer.alloc(0);
  });
}

// every TCP connection, upgraded or not, so shutdown can end them all
export function trackSockets(server) {
  const sockets = new Set();
  server.on('connection', (socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
  });
  return () => {
    for (const socket of sockets) socket.destroy();
  };
}
