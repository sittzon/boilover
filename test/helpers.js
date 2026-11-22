// Shared by the tests: a connection that only records, and a room to put it in.
import { Room } from '../shared/game/room.js';

export function fakeConnection() {
  return {
    open: true,
    sent: [],
    send(bytes) { this.sent.push(bytes.slice()); },
    close() { this.open = false; },
  };
}

export const quietSession = () => ({
  ack() {},
  flush(tick, global, personal) { personal.reset(); },
});

export const createRoom = (kind, options = {}) => new Room({ kind, createSession: quietSession, ...options });

export async function until(check, ms = 5000) {
  const end = Date.now() + ms;
  while (!check()) {
    if (Date.now() > end) throw new Error('timed out waiting');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}
