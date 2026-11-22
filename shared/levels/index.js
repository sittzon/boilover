// The show, in running order. Adding a round is a module here and a line in this list.
import { MAX_PLAYERS, BOTS_FILL } from '../config.js';
import * as morningRush from './morning-rush.js';
import * as clockworkCrossing from './clockwork-crossing.js';
import * as spillway from './spillway.js';
import * as lazySusan from './lazy-susan.js';
import * as tempest from './tempest.js';
import * as hotPlates from './hot-plates.js';

export const ROUNDS = [morningRush, clockworkCrossing, spillway, lazySusan, tempest, hotPlates];
export const ROUND_INFO = ROUNDS.map((r) => r.info);
// the final is whichever round runs last, whatever its kind
export const isFinal = (index) => index === ROUNDS.length - 1;
// how many of a full house of 64 are through after each round
export const THROUGH = [42, 30, 20, 14, 8, 1];

// how many bots a setting comes to beside so many people
export function botsBeside(bots, people) {
  const seats = MAX_PLAYERS - people;
  return bots === BOTS_FILL ? seats : Math.min(bots, seats);
}

export function buildLevel(index, seed) {
  return ROUNDS[index].build(seed >>> 0);
}
