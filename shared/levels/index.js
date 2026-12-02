// Every round there is. A show plays six of them, drawn afresh each time (see playlist); adding a round is a module
// here and a line in this list.
import { MAX_PLAYERS, BOTS_FILL } from '../config.js';
import { KIND } from './builder.js';
import { DIFFICULTY } from './difficulty.js';
import * as morningRush from './morning-rush.js';
import * as clockworkCrossing from './clockwork-crossing.js';
import * as spillway from './spillway.js';
import * as jellyJump from './jelly-jump.js';
import * as biscuitBridges from './biscuit-bridges.js';
import * as teacupTwirl from './teacup-twirl.js';
import * as waffleTower from './waffle-tower.js';
import * as toasterHop from './toaster-hop.js';
import * as bubbleWash from './bubble-wash.js';
import * as lazySusan from './lazy-susan.js';
import * as tempest from './tempest.js';
import * as hotPlates from './hot-plates.js';
import * as picnicParade from './picnic-parade.js';
import * as sundayBrunch from './sunday-brunch.js';
import * as cocoaCreek from './cocoa-creek.js';
import * as rollingPinHill from './rolling-pin-hill.js';
import * as fruitFerry from './fruit-ferry.js';
import * as candyCaneLane from './candy-cane-lane.js';

export const ROUNDS = [
  morningRush, clockworkCrossing, spillway, jellyJump, biscuitBridges, teacupTwirl, waffleTower, toasterHop, bubbleWash,
  lazySusan, tempest, hotPlates, picnicParade, sundayBrunch, cocoaCreek,
  rollingPinHill, fruitFerry, candyCaneLane,
];
export const ROUND_INFO = ROUNDS.map((r) => r.info);
// how many of a full house of 64 are through after each round of a show
export const THROUGH = [42, 30, 20, 14, 8, 1];
export const SHOW_LENGTH = THROUGH.length;
// the final is whichever round runs last in a show, whatever its kind
export const isFinal = (index) => index === SHOW_LENGTH - 1;

const find = (id) => ROUND_INFO.findIndex((info) => info.id === id);
const COURSES = ROUND_INFO.flatMap((info, i) => (info.kind === KIND.RACE ? [i] : []));
const shuffled = (list, rng) => {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};

// The rounds of one show, by index into ROUNDS: three obstacle courses, the two survival rounds, and a fourth course
// for the final, where the first over the line wins. An easy show opens on two of the gentle courses. With falling off
// turned off a survival round could never end, so two more courses take their places. Hot Plates is practice only.
export function playlist(rng, { difficulty, noFall }) {
  let courses = shuffled(COURSES, rng);
  if (difficulty === DIFFICULTY.EASY) {
    const gentle = courses.filter((i) => ROUND_INFO[i].gentle).slice(0, 2);
    courses = [...gentle, ...courses.filter((i) => !gentle.includes(i))];
  }
  if (noFall) return courses.slice(0, SHOW_LENGTH);
  return [...courses.slice(0, 3), find('lazy-susan'), find('tempest'), courses[3]];
}

// how many bots a setting comes to beside so many people
export function botsBeside(bots, people) {
  const seats = MAX_PLAYERS - people;
  return bots === BOTS_FILL ? seats : Math.min(bots, seats);
}

// level: an index into ROUNDS; rules: { difficulty, noFall }
export function buildLevel(level, seed, rules) {
  return ROUNDS[level].build(seed >>> 0, rules);
}
