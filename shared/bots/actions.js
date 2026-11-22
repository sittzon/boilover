// What a bot can commit to, and a dry run of it on the real physics to see where it would end up.
import { BTN, MODE } from '../config.js';
import { createBody, copyBody } from '../body.js';
import { step } from '../physics.js';

// An action is a direction held, with a jump and / or a blast at given steps into it.
export const action = (mx, mz, { jumpAt = -1, blastAt = -1, ticks = 8, air = false } = {}) =>
  ({ mx: Math.round(mx * 127) / 127, mz: Math.round(mz * 127) / 127, jumpAt, blastAt, ticks, air });

const JUMP_HOLD = 32;

export function inputAt(a, k, out) {
  out.mx = a.mx; out.mz = a.mz;
  out.buttons = (a.jumpAt >= 0 && k >= a.jumpAt && k < a.jumpAt + JUMP_HOLD ? BTN.JUMP : 0) | (k === a.blastAt ? BTN.BLAST : 0);
  return out;
}

const ghost = createBody(), input = { mx: 0, mz: 0, buttons: 0 };
// what the last trial found
export const result = { fell: false, stunned: false, landed: false, left: false, x: 0, y: 0, z: 0, support: -1, steps: 0 };

// Runs the action from `body` for up to `ticks`, stopping early once it has left the ground and landed.
export function trial(body, a, tick, field, ticks, id = 0) {
  copyBody(ghost, body);
  ghost.held = 0;
  Object.assign(result, { fell: false, stunned: false, landed: false, left: false });
  const limit = body.y - 5;
  let k = 0;
  for (; k < ticks; k++) {
    step(ghost, inputAt(a, k, input), tick + k, field, id);
    if (ghost.mode === MODE.STUN && body.mode !== MODE.STUN) { result.stunned = true; break; }
    if (ghost.mode === MODE.RESPAWN || (ghost.y < limit && ghost.vy < -12)) { result.fell = true; break; }
    if (!ghost.grounded) result.left = true;
    else if (result.left && k > 6) { result.landed = true; break; }
  }
  result.x = ghost.x; result.y = ghost.y; result.z = ghost.z; result.support = ghost.support; result.steps = k + 1;
  return result;
}
