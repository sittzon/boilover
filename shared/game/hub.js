// Connections to rooms: the hello, matchmaking, private codes, resuming, and what each message may do.
import { C, ROOM, PHASE, VERSION, seconds } from '../config.js';
import { cleanName, cleanLook } from '../looks.js';
import { readHello, readInputs, writeKick, writePong } from '../protocol.js';
import { Reader } from '../../engine/wire/codec.js';
import { Room } from './room.js';
import { unpackRules } from '../levels/difficulty.js';
import { randomCode } from './random.js';

const HELLO_WITHIN = seconds(10);
const MESSAGES_PER_SECOND = 400;
const ROOMS_PER_ADDRESS = 8;
const PUBLIC_RESERVE = 0.25;     // the share of rooms parties cannot take

class Peer {
  constructor(hub, conn, address) {
    this.hub = hub;
    this.address = address;
    this.conn = conn;
    this.room = null;
    this.player = null;
    this.since = hub.tick;
    this.second = 0;
    this.count = 0;
  }

  // whether this connection still speaks for its player (a resume elsewhere takes over)
  get current() { return !!this.player && this.player.conn === this.conn; }

  receive(data) {
    if (this.conn.open === false) return;   // fieldkit still delivers what was buffered behind a close
    const second = Math.floor(this.hub.tick / 60);
    if (second !== this.second) { this.second = second; this.count = 0; }
    if (++this.count > MESSAGES_PER_SECOND) return this.conn.close?.(4008, 'too many messages');
    try {
      const r = new Reader(data), type = r.u8();
      if (this.player) {
        if (this.current) this.handle(type, r);
      } else if (type === C.HELLO) {
        this.hub.hello(this, readHello(r));
      } else {
        this.conn.close?.(4001, 'expected hello');
      }
    } catch (error) {
      if (!(error instanceof RangeError)) this.hub.log('[game] message failed', error);
      this.conn.close?.(4000, 'bad message');
    }
  }

  handle(type, r) {
    const { room, player: p } = this;
    switch (type) {
      case C.INPUT: {
        const newest = readInputs(r, (tick, mx, mz, buttons) => room.storeInput(p, tick, mx, mz, buttons));
        p.newest = newest;
        break;
      }
      case C.ACK: p.session.ack(r.u32()); break;
      case C.PING: this.conn.send(writePong(r.f64(), room.tick)); break;
      case C.READY: room.requestReady(p, !!r.u8(), r.u8(), unpackRules(r.u8())); break;
      case C.BOTS: room.requestBots(p, r.u8()); break;
      case C.RULES: room.requestRules(p, unpackRules(r.u8())); break;
      case C.AGAIN: room.requestAgain(p); break;
      case C.RETRY: room.requestRetry(p); break;
      case C.SKIP: room.requestSkip(p); break;
      case C.EMOTE: room.requestEmote(p, r.u8()); break;
      case C.LEAVE: room.leave(p); this.player = null; this.room = null; break;
      default:
    }
  }

  closed() {
    this.hub.peers.delete(this);
    if (this.current) this.room.detach(this.player);
  }
}

export class Hub {
  constructor({ createSession, kinds = [ROOM.PUBLIC, ROOM.PRIVATE], maxRooms = 24, roomOptions = {}, log = () => {} }) {
    Object.assign(this, { createSession, kinds, maxRooms, roomOptions, log });
    this.rooms = new Set();
    this.peers = new Set();
    this.tick = 0;
  }

  accept(conn, address = '') {
    const peer = new Peer(this, conn, address);
    this.peers.add(peer);
    return peer;
  }

  hello(peer, hello) {
    const refuse = (reason) => {
      peer.conn.send(writeKick(reason));
      peer.conn.close?.(4002, reason);
    };
    if (hello.version !== VERSION) return refuse('version');
    if (!this.kinds.includes(hello.kind)) return refuse('mode');
    if (hello.badCode) return refuse('no-room');

    for (const room of this.rooms) {
      const player = room.resumable(hello.token);
      if (!player) continue;
      room.attach(player, peer.conn);
      Object.assign(peer, { room, player });
      return;
    }

    if (hello.resume) return refuse('gone');

    let room = null;
    if (hello.kind === ROOM.PRIVATE && hello.code) {
      room = [...this.rooms].find((x) => x.code === hello.code);
      if (!room) return refuse('no-room');
      if (room.phase !== PHASE.LOBBY) return refuse('started');
      if (!room.joinable) return refuse('full');
    } else if (hello.kind === ROOM.PUBLIC) {
      room = [...this.rooms].find((x) => x.kind === ROOM.PUBLIC && x.joinable);
    }
    if (!room) {
      if (this.rooms.size >= this.maxRooms) return refuse('busy');
      if (hello.kind === ROOM.PRIVATE) {
        const parties = [...this.rooms].filter((x) => x.kind === ROOM.PRIVATE).length;
        if (parties >= this.maxRooms - Math.floor(this.maxRooms * PUBLIC_RESERVE)) return refuse('busy');
      }
      let code = '';
      if (hello.kind === ROOM.PRIVATE) {
        do code = randomCode(); while ([...this.rooms].some((x) => x.code === code));
      }
      if (peer.address) {
        const opened = [...this.rooms].filter((x) => x.openedBy === peer.address).length;
        if (opened >= ROOMS_PER_ADDRESS) return refuse('busy');
      }
      room = new Room({ kind: hello.kind, code, round: hello.round, bots: hello.bots, rules: hello.rules, createSession: this.createSession, ...this.roomOptions });
      room.openedBy = peer.address;
      this.rooms.add(room);
    }
    const player = room.join(peer.conn, cleanName(hello.name), cleanLook(hello.look));
    Object.assign(peer, { room, player });
  }

  update() {
    this.tick++;
    for (const room of this.rooms) {
      try {
        room.update();
      } catch (error) {
        // one broken room must not stop the others
        this.log('[game] room failed', error);
        room.broadcast(writeKick('error'));
        this.rooms.delete(room);
        continue;
      }
      if (room.abandoned) this.rooms.delete(room);
      else if (room.expired) {
        room.broadcast(writeKick('ended'));
        this.rooms.delete(room);
      }
    }
    if (this.tick % 60 === 0) {
      for (const peer of this.peers) if (!peer.player && this.tick - peer.since > HELLO_WITHIN) peer.conn.close?.(4001, 'no hello');
    }
  }

  stats() {
    const rooms = [...this.rooms];
    return { rooms: rooms.length, players: rooms.reduce((n, r) => n + r.connected.length, 0) };
  }
}
