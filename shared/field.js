// A level as the simulation sees it: the solids near a point, their poses per tick, and what is underfoot.
import { PHYS } from './config.js';
import { poseAt, toLocal, toWorld } from './motion.js';
import { reach, topAt } from './shapes.js';

const CELL = 6;
const SLOTS = 16;   // ticks of poses kept per moving solid: more than prediction usually replays
const cellKey = (cx, cz) => (cx + 2048) * 4096 + (cz + 2048);

export class Field {
  constructor(level) {
    this.level = level;
    this.solids = level.solids;
    this.fixed = new Array(this.solids.length);
    this.poses = new Array(this.solids.length);
    this.stamps = new Array(this.solids.length);
    this.cells = new Map();
    this.movers = [];
    this.near = [];
    this.local = [0, 0, 0];
    this.world = [0, 0, 0];
    for (const s of this.solids) {
      if (s.move) this._addMover(s);
      else this._addFixed(s);
    }
  }

  _addMover(s) {
    this.poses[s.i] = Array.from({ length: SLOTS }, () => new Float64Array(12));
    this.stamps[s.i] = new Float64Array(SLOTS).fill(NaN);
    const travel = s.move.slide?.by || s.move.shot?.by || [0, 0, 0];
    const [ox, oy, oz] = s.off;
    this.movers.push({
      s, x: s.x + travel[0] / 2, z: s.z + travel[2] / 2,
      r: reach(s) + Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.sqrt(travel[0] ** 2 + travel[2] ** 2) / 2 + PHYS.radius + 0.1,
    });
  }

  _addFixed(s) {
    const p = this.fixed[s.i] = poseAt(s, 0, new Float64Array(12));
    const r = reach(s) + PHYS.radius + 0.1;
    for (let cx = Math.floor((p[9] - r) / CELL); cx <= Math.floor((p[9] + r) / CELL); cx++) {
      for (let cz = Math.floor((p[11] - r) / CELL); cz <= Math.floor((p[11] + r) / CELL); cz++) {
        const k = cellKey(cx, cz);
        if (!this.cells.has(k)) this.cells.set(k, []);
        this.cells.get(k).push(s);
      }
    }
  }

  pose(s, tick) {
    if (!s.move) return this.fixed[s.i];
    const slot = tick & (SLOTS - 1), stamps = this.stamps[s.i], p = this.poses[s.i][slot];
    if (stamps[slot] !== tick) { stamps[slot] = tick; poseAt(s, tick, p); }
    return p;
  }

  // the solids that could touch something at (x, z), in a list reused by the next query
  around(x, z) {
    const out = this.near, fixed = this.cells.get(cellKey(Math.floor(x / CELL), Math.floor(z / CELL)));
    out.length = 0;
    if (fixed) for (let i = 0; i < fixed.length; i++) out.push(fixed[i]);
    for (let i = 0; i < this.movers.length; i++) {
      const m = this.movers[i], dx = x - m.x, dz = z - m.z;
      if (dx * dx + dz * dz <= m.r * m.r) out.push(m.s);
    }
    return out;
  }

  // highest top under (x, z) that is no higher than maxY and no lower than minY; null if none
  floor(x, z, maxY, minY, tick) {
    let best = null, bestY = minY;
    const list = this.around(x, z), L = this.local, W = this.world;
    for (let i = 0; i < list.length; i++) {
      const s = list[i];
      if (s.noStand) continue;
      const p = this.pose(s, tick);
      if (p[4] < 0.5) continue;
      // drop the point onto the plane of the solid's top, along world y
      toLocal(p, x, p[10], z, L);
      const down = (s.sy - L[1]) / p[4];
      const lx = L[0] + p[3] * down, lz = L[2] + p[5] * down, top = topAt(s, lx, lz);
      if (Number.isNaN(top)) continue;
      const y = toWorld(p, lx, top, lz, W)[1];
      if (y <= maxY && y >= bestY) { bestY = y; best = s; }
    }
    return best && { solid: best, y: bestY };
  }
}
