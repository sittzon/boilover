// What every side of Boilover agrees on: rates, tuning, message and state numbers.
export const VERSION = 4;           // bump on any change to messages or to shared simulation
export const TICK_RATE = 60;
export const TICK_MS = 1000 / TICK_RATE;
export const DT = 1 / TICK_RATE;
export const SNAPSHOT_EVERY = 3;
export const MAX_PLAYERS = 64;
export const BOTS_FILL = 255;       // as many bots as there are free seats
export const seconds = (s) => Math.round(s * TICK_RATE);

export const C = { HELLO: 1, INPUT: 2, ACK: 3, PING: 4, READY: 5, LEAVE: 6, RETRY: 7, SKIP: 8, EMOTE: 9, AGAIN: 10, BOTS: 11, RULES: 12 };
export const S = { WELCOME: 20, SNAPSHOT: 21, DELTA: 22, EVENTS: 23, PONG: 24, KICK: 25, ROSTER: 26, ROUND: 27 };
export const E = { QUALIFY: 1, OUT: 2, BASH: 3, EMOTE: 4, WINNER: 5 };

export const ROOM = { PUBLIC: 0, PRIVATE: 1, SOLO: 2, PRACTICE: 3 };
export const PHASE = { LOBBY: 0, ROUND: 1, RESULT: 2, PODIUM: 3, OVER: 4 };
export const STATUS = { PLAYING: 0, QUALIFIED: 1, OUT: 2 };
export const MODE = { NORMAL: 0, BLAST: 1, STUN: 2, RESPAWN: 3, GONE: 4, LAUNCH: 5 };
export const BTN = { JUMP: 1, BLAST: 2 };

// metres, seconds; the *Ticks are simulation steps
export const PHYS = {
  radius: 0.46, height: 1.3, substep: 0.28,
  gravity: 26, maxFall: 30,
  run: 8.2, accel: 64, brake: 48, airAccel: 24, airDrag: 3,
  slipAccel: 15, slipDrag: 0.22, slipMax: 18,
  jump: 9.8, jumpCut: 0.55, coyoteTicks: 8, bufferTicks: 8,
  blastSpeed: 14.5, blastUp: 4.2, blastTicks: 20, blastGravity: 0.45, chargeTicks: 120,
  bashSpeed: 10.5, bashUp: 5.5, bashRange: 1.3, stunTicks: 36, safeTicks: 45,
  respawnTicks: 45, groundNormal: 0.64, snap: 0.2, push: 0.14, pushMax: 0.055,
};

export const INTRO_TICKS = seconds(5.5);
export const COUNTDOWN_TICKS = seconds(3);
export const RESULT_TICKS = seconds(6);
export const PODIUM_TICKS = seconds(14);
export const LOBBY_TICKS = seconds(3);     // from the last OK to the start
