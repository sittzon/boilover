// Everyone else: interpolated a little in the past, except that someone riding a moving deck is drawn on the deck as
// it is shown (which is ahead), not where the deck used to be.
import { DT } from '../../shared/config.js';
import { poseAt, toLocal, toWorld } from '../../shared/motion.js';
import { NONE, visible } from '../../shared/protocol.js';
import { lerp, lerpAngle } from '../../engine/core/math.js';

const POSE = new Float64Array(12), A = [0, 0, 0], B = [0, 0, 0], W = [0, 0, 0];

export class Remotes {
  constructor() { this.drawn = new Map(); }

  clear() { this.drawn.clear(); }

  // a, b, t: from the snapshot buffer; drawTick: the level tick the decks are drawn at
  update(a, b, t, round, drawTick, dt, skipId) {
    for (const d of this.drawn.values()) d.shown = false;
    for (const pb of b.players.values()) {
      if (pb.id === skipId) continue;
      const before = a.players.get(pb.id);
      const pa = before && visible(before) ? before : pb;
      const jumped = Math.abs(pa.x - pb.x) + Math.abs(pa.z - pb.z) > 8;
      const from = jumped ? pb : pa;
      let d = this.drawn.get(pb.id);
      if (!visible(pb)) {
        if (d) { d.mode = pb.mode; d.status = pb.status; }
        continue;
      }
      if (!d) {
        d = { id: pb.id, ox: 0, oy: 0, oz: 0, fresh: true };
        this.drawn.set(pb.id, d);
      } else if (!d.wasShown || jumped) {
        d.fresh = true;
      }
      d.shown = true;
      const x = lerp(from.x, pb.x, t), y = lerp(from.y, pb.y, t), z = lerp(from.z, pb.z, t);
      let vx = lerp(from.vx, pb.vx, t), vz = lerp(from.vz, pb.vz, t);
      let ox = 0, oy = 0, oz = 0;

      if (round && pb.support !== NONE && from.support === pb.support) {
        const s = round.level.solids[pb.support];
        // a snapshot of tick T holds positions as of the pose at T + 1
        const ta = a.tick + 1 - round.start, tb = b.tick + 1 - round.start;
        toLocal(poseAt(s, ta, POSE), from.x, from.y, from.z, A);
        toLocal(poseAt(s, tb, POSE), pb.x, pb.y, pb.z, B);
        toWorld(poseAt(s, drawTick, POSE), lerp(A[0], B[0], t), lerp(A[1], B[1], t), lerp(A[2], B[2], t), W);
        ox = W[0] - x; oy = W[1] - y; oz = W[2] - z;
        // feet move by the speed over the deck
        const span = Math.max(1, b.tick - a.tick) * DT, lx = (B[0] - A[0]) / span, lz = (B[2] - A[2]) / span;
        vx = POSE[0] * lx + POSE[2] * lz;
        vz = POSE[6] * lx + POSE[8] * lz;
      }
      const k = d.fresh ? 1 : 1 - Math.exp(-dt * (ox || oz || oy ? 22 : 7));
      d.ox += (ox - d.ox) * k; d.oy += (oy - d.oy) * k; d.oz += (oz - d.oz) * k;
      d.x = x + d.ox; d.y = y + d.oy; d.z = z + d.oz;
      d.vx = vx; d.vy = lerp(from.vy, pb.vy, t); d.vz = vz;
      d.yaw = lerpAngle(from.yaw, pb.yaw, t);
      const now = t < 0.5 ? from : pb;
      d.mode = now.mode; d.grounded = now.grounded; d.slip = now.slip; d.status = pb.status; d.score = pb.score;
      d.fresh = false;
    }
    for (const d of this.drawn.values()) d.wasShown = d.shown;
    return this.drawn;
  }
}
