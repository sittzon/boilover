// Draws a level's solids: one batch per primitive, refilled from their poses each frame.
import { SHAPE, reach } from '../../shared/shapes.js';
import { poseAt, DROP_WARN, DROP_DEPTH } from '../../shared/motion.js';
import { DT } from '../../shared/config.js';
import { STYLE, KIND } from '../../shared/levels/builder.js';
import { HOB, litHobs, spellAt } from '../../shared/levels/hot-plates.js';
import { sphereVisible } from '../../engine/gfx/cull.js';
import { roundedBox, roundedCylinder, ringSector, ball } from './geometry.js';
import { staticMesh, Batch, linear } from './gl.js';

const FLOATS = 6;   // vec4s per instance

export class DeckSet {
  constructor(gl, level) {
    this.level = level;
    this.meshes = [];
    this.batches = new Map();
    this.items = [];
    const batch = (key, geometry) => {
      if (!this.batches.has(key)) {
        const mesh = staticMesh(gl, geometry());
        this.meshes.push(mesh);
        this.batches.set(key, new Batch(gl, mesh, FLOATS, 24));
      }
      return this.batches.get(key);
    };
    for (const s of level.solids) {
      if (s.hidden) continue;
      const item = { s, colA: linear(s.col), colB: linear(s.col2), pose: new Float64Array(12), radius: reach(s), turn: null };
      if (s.shape === SHAPE.BOX) {
        item.batch = batch('box', () => roundedBox(2));
        item.size = [s.sx, s.sy, s.sz, Math.min(0.17, s.sx * 0.8, s.sy * 0.8, s.sz * 0.8)];
      } else if (s.shape === SHAPE.CYL) {
        item.batch = batch('cylinder', () => roundedCylinder(48, 3));
        item.size = [s.sx, s.sy, s.sx, Math.min(0.2, s.sx * 0.8, s.sy * 0.8)];
      } else if (s.shape === SHAPE.BALL) {
        item.batch = batch('ball', () => ball(32, 16));
        item.size = [s.sx, s.sx, s.sx, s.sx];
      } else {
        const span = s.a1 - s.a0, mid = (s.a0 + s.a1) / 2;
        item.batch = batch(`ring:${s.r0},${s.r1},${s.sy},${span.toFixed(4)}`, () => ringSector(s.r0, s.r1, s.sy, span));
        item.size = [1, 1, 1, 0];   // its geometry is full size already
        item.turn = [Math.cos(mid), Math.sin(mid)];
      }
      if (!s.move) poseAt(s, 0, item.pose);
      this.items.push(item);
    }
    this.heat = new Float32Array(level.burners.length);
  }

  updateHeat(tick) {
    this.heat.fill(0);
    if (this.level.kind !== KIND.SCORE) return;
    const spell = spellAt(tick), next = spellAt(tick + HOB.warn);
    if (next !== spell) {
      // the next lot warm up, flickering
      for (const i of litHobs(this.level, next)) this.heat[i] = 0.18 + 0.14 * Math.sin(tick * 0.5);
    }
    if (tick >= 0) for (const i of litHobs(this.level, spell)) this.heat[i] = 1;
  }

  // tick: the (fractional) level tick shown
  update(tick, planes, viewer, far) {
    this.updateHeat(tick);
    for (const b of this.batches.values()) b.clear();
    for (const item of this.items) {
      const { s, pose: p } = item;
      if (s.move) poseAt(s, tick, p);
      let state = s.belt, shake = 0;
      if (s.burner !== undefined) state = this.heat[s.burner];
      else if (s.style === STYLE.HOB) state = 0.7;
      const drop = s.move?.drop;
      if (drop !== undefined) {
        const left = drop - tick * DT;
        if (left < DROP_WARN) {
          if (left < 0 && 9 * left * left >= DROP_DEPTH) continue;
          const urgency = Math.min(1, 1 - left / DROP_WARN);
          state = 0.15 + 0.85 * urgency;
          if (left > 0) shake = Math.sin(tick * 1.9 + s.i) * 0.07 * urgency;
        }
      }
      const r = item.radius + 1, dx = p[9] - viewer[0], dz = p[11] - viewer[2];
      if (Math.sqrt(dx * dx + dz * dz) - r > far) continue;
      // shadows need what is just behind the camera too
      if (planes && !sphereVisible(planes, p[9], p[10], p[11], r + 14)) continue;
      this.write(item, p, state, shake);
    }
    for (const b of this.batches.values()) b.upload();
  }

  write(item, p, state, shake) {
    const { batch, size, colA, colB, turn } = item, o = batch.next(), d = batch.data;
    for (let row = 0; row < 3; row++) {
      let ax = p[row * 3], az = p[row * 3 + 2];
      const ay = p[row * 3 + 1];
      if (turn) {
        const [c, s] = turn, x = ax;
        ax = x * c + az * s;
        az = -x * s + az * c;
      }
      d[o + row * 4] = ax;
      d[o + row * 4 + 1] = ay;
      d[o + row * 4 + 2] = az;
      d[o + row * 4 + 3] = p[9 + row] + shake;
    }
    d.set(size, o + 12);
    d[o + 16] = colA[0]; d[o + 17] = colA[1]; d[o + 18] = colA[2]; d[o + 19] = item.s.style;
    d[o + 20] = colB[0]; d[o + 21] = colB[1]; d[o + 22] = colB[2]; d[o + 23] = state || 0;
  }

  draw() {
    let triangles = 0;
    for (const b of this.batches.values()) triangles += b.draw();
    return triangles;
  }

  dispose() {
    for (const b of this.batches.values()) b.dispose();
    for (const m of this.meshes) m.dispose();
  }
}
