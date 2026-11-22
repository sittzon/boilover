// Cameras: behind your kettle, the fly-over before a round, and watching someone else.
import { clamp, lerp, smoothstep, dirFromAngles, wrapAngle, TAU } from '../../engine/core/math.js';
import { KIND } from '../../shared/levels/builder.js';
import { COUNTDOWN_TICKS, INTRO_TICKS } from '../../shared/config.js';

const FOV = 1.0;
const DISTANCE = 7.6;
const HEAD = 1.65;
export const DEFAULT_PITCH = -0.38;

export class CameraRig {
  constructor() {
    this.camera = { eye: [0, 6, 10], at: [0, 1, 0], fov: FOV };
    this.dir = [0, 0, 0];
    this.follow = null;
    this.floorY = -Infinity;
    this.shake = 0;
    this.idle = 10;
    this.kick = 0;
  }

  reset() {
    this.follow = null;
    this.shake = this.kick = 0;
    this.floorY = -Infinity;
  }

  // input: yaw / pitch, lookDX / lookDY. target: x y z vx vz grounded slip
  chase(target, input, field, tick, dt, { assist = false, blast = false } = {}) {
    const looked = Math.abs(input.lookDX) + Math.abs(input.lookDY) > 0.5;
    this.idle = looked ? 0 : this.idle + dt;
    input.lookDX = input.lookDY = 0;
    input.pitch = clamp(input.pitch, -1.15, 0.35);
    if (assist && this.idle > 0.8) this.autoTurn(target, input, dt);

    if (!this.follow) this.follow = [target.x, target.y, target.z];
    const f = this.follow;
    if (Math.abs(f[0] - target.x) + Math.abs(f[2] - target.z) > 14) { f[0] = target.x; f[1] = target.y; f[2] = target.z; }
    const k = 1 - Math.exp(-dt * 22), dy = target.y - f[1];
    f[0] += (target.x - f[0]) * k;
    f[2] += (target.z - f[2]) * k;
    f[1] += dy * (1 - Math.exp(-dt * (target.grounded || Math.abs(dy) > 2.5 ? 10 : 4)));

    const [dx, dirY, dz] = dirFromAngles(input.yaw, input.pitch, this.dir);
    const { camera } = this, at = camera.at, eye = camera.eye;
    at[0] = f[0] + dx * 1.5; at[1] = f[1] + HEAD; at[2] = f[2] + dz * 1.5;
    eye[0] = f[0] - dx * DISTANCE; eye[1] = f[1] + HEAD + 0.5 - dirY * DISTANCE; eye[2] = f[2] - dz * DISTANCE;

    if (field) {
      // stay above whatever is under the camera (uphill behind you on the slides)
      const floor = field.floor(eye[0], eye[2], f[1] + 9, f[1] - 4, Math.round(tick));
      const want = floor ? floor.y + 0.8 : -Infinity;
      if (want > eye[1]) {
        this.floorY = Number.isFinite(this.floorY) ? this.floorY + (want - this.floorY) * Math.min(1, dt * 16) : want;
        eye[1] = Math.max(eye[1], this.floorY);
      } else {
        this.floorY = -Infinity;
      }
    }
    this.kick += ((blast ? 1 : 0) - this.kick) * Math.min(1, dt * 9);
    camera.fov = FOV + this.kick * 0.14;
    this.applyShake(dt);
    return camera;
  }

  // only as far as you run forward, so strafing does not spin the view
  autoTurn(target, input, dt) {
    const speed = Math.sqrt(target.vx * target.vx + target.vz * target.vz);
    if (speed < 3) return;
    const off = wrapAngle(Math.atan2(-target.vx, -target.vz) - input.yaw), ahead = Math.cos(off);
    if (ahead > 0) input.yaw += off * ahead * Math.min(1, dt * 1.2);
    const pitch = target.slip ? -0.46 : DEFAULT_PITCH;
    input.pitch += (pitch - input.pitch) * Math.min(1, dt * 0.8);
  }

  applyShake(dt) {
    if (this.shake < 0.002) return;
    const s = this.shake * 0.18, { eye, at } = this.camera;
    const x = (Math.random() - 0.5) * s, y = (Math.random() - 0.5) * s;
    eye[0] += x; eye[1] += y; at[0] += x; at[1] += y;
    this.shake *= Math.exp(-dt * 7);
  }

  // before a round: along the course to the start (or round the arena), settling into the chase view
  intro(level, tick, chase) {
    const u = clamp((tick + INTRO_TICKS + COUNTDOWN_TICKS) / INTRO_TICKS, 0, 1);
    if (u >= 1) return chase;
    let eye, at;
    if (level.kind === KIND.RACE) {
      const z = lerp(level.finishZ - 4, 2, smoothstep(0, 1, u)), y = level.killY(z - 14) + 8, sway = Math.sin(u * 5) * 9;
      eye = [sway, level.killY(z) + 8 + 14, z + 22];
      at = [sway * 0.2, y + 1, z - 18];
    } else {
      const a = chase.eye[0] || chase.eye[2] ? Math.atan2(chase.eye[0], chase.eye[2]) : 0;
      const turn = a + (1 - u) * TAU * 0.4, r = lerp(58, 34, u);
      eye = [Math.sin(turn) * r, lerp(32, 16, u), Math.cos(turn) * r];
      at = [0, 0, 0];
    }
    const blend = smoothstep(0.74, 1, u);
    return {
      eye: eye.map((v, i) => lerp(v, chase.eye[i], blend)),
      at: at.map((v, i) => lerp(v, chase.at[i], blend)),
      fov: lerp(1.02, chase.fov, blend),
    };
  }

  overview(level, time) {
    const a = time * 0.1, race = level.kind === KIND.RACE, z = race ? level.finishZ : 0, y = race ? level.killY(z) + 8 : 0;
    const r = race ? 24 : 40;
    const { camera } = this;
    camera.eye.splice(0, 3, Math.sin(a) * r, y + (race ? 11 : 20), z + Math.cos(a) * r);
    camera.at.splice(0, 3, 0, y, z);
    camera.fov = FOV;
    return camera;
  }
}
