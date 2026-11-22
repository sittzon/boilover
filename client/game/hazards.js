// The level's own show: hob beacons, vent steam, and pieces struck or falling.
import { DT, TICK_RATE } from '../../shared/config.js';
import { poseAt, toWorld } from '../../shared/motion.js';
import { SHAPE } from '../../shared/shapes.js';
import { KIND } from '../../shared/levels/builder.js';

const HEAT = [2.4, 0.75, 0.2], BOLT = [1.6, 2.4, 3.6];
const BOLT_SECONDS = 0.35;

export class Hazards {
  constructor(renderer, cues) {
    Object.assign(this, { renderer, cues });
    this.pose = new Float64Array(12);
    this.point = [0, 0, 0];
    this.reset(null);
  }

  reset(level) {
    this.level = level;
    this.last = null;
    this.bolts = [];
    this.vents = level ? level.props.filter((p) => p.steam) : [];
    this.falling = level ? level.solids.filter((s) => s.move?.drop !== undefined) : [];
  }

  update(tick, dt, eye) {
    const { level, renderer } = this;
    if (!level) return;
    if (level.kind === KIND.SCORE) {
      level.burners.forEach((b, i) => {
        const heat = renderer.decks.heat[i];
        if (!heat) return;
        renderer.beams.add(b.x, b.y, b.z, b.r * 1.05, 4 + heat * 6, HEAT, 0.28 * heat);
        if (heat === 1 && Math.random() < dt * 9) {
          const a = Math.random() * 6.28, r = Math.random() * b.r * 0.9;
          renderer.particles.sparks(b.x + Math.cos(a) * r, b.y + 0.2, b.z + Math.sin(a) * r, 1, HEAT, 2);
        }
      });
    }
    for (const v of this.vents) {
      if (Math.abs(v.z - eye[2]) < 60 && Math.random() < dt * 14) renderer.particles.steam(v.x, v.y + 0.3, v.z, 0, 5, 0, 1, 0.45);
    }

    const from = this.last;
    this.last = tick;
    // a jump in the clock is not a moment to play
    if (from !== null && tick > from && tick - from < TICK_RATE) {
      for (const s of this.falling) {
        const at = s.move.drop / DT;
        if (at > from && at <= tick) this.strike(s, at);
      }
    }
    this.bolts = this.bolts.filter((b) => (b.left -= dt) > 0);
    for (const b of this.bolts) renderer.beams.add(b.x, b.y, b.z, 1.7, 55, BOLT, (b.left / BOLT_SECONDS) * 1.5, true);
  }

  strike(s, at) {
    const p = poseAt(s, at, this.pose);
    let x = 0, z = 0;
    if (s.shape === SHAPE.RING) {
      const a = (s.a0 + s.a1) / 2, r = (s.r0 + s.r1) / 2;
      x = Math.cos(a) * r; z = Math.sin(a) * r;
    }
    const [wx, wy, wz] = toWorld(p, x, s.sy, z, this.point), storm = this.level.kind === KIND.FINAL;
    if (storm) {
      this.bolts.push({ x: wx, y: wy, z: wz, left: BOLT_SECONDS });
      this.renderer.flash = Math.max(this.renderer.flash, 0.7);
    }
    this.cues.strike(wx, wy, wz, storm);
  }
}
