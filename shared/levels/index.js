// The show, in running order. Adding a round is a module here and a line in this list.
import * as morningRush from './morning-rush.js';
import * as hotPlates from './hot-plates.js';
import * as clockworkCrossing from './clockwork-crossing.js';
import * as spillway from './spillway.js';
import * as lazySusan from './lazy-susan.js';
import * as tempest from './tempest.js';

export const ROUNDS = [morningRush, hotPlates, clockworkCrossing, spillway, lazySusan, tempest];
export const ROUND_INFO = ROUNDS.map((r) => r.info);
// how many of a full house of 64 are through after each round
export const THROUGH = [42, 30, 20, 14, 8, 1];

export function buildLevel(index, seed) {
  return ROUNDS[index].build(seed >>> 0);
}
