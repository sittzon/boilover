// Instanced Blender props: culled, detail by distance, some of them riding solids.
import { sphereVisible } from '../../engine/gfx/cull.js';
import { poseAt, DROP_DEPTH } from '../../shared/motion.js';
import { DT } from '../../shared/config.js';
import { Batch, linear } from './gl.js';

const FLOATS = 5;
const LOD_DISTANCE = 4.5;   // times the radius

export class PropSet {
  constructor(gl, models, list, solids) {
    this.batches = new Map();
    this.pose = new Float64Array(12);
    this.solids = solids;
    const batch = (name) => {
      if (!this.batches.has(name)) this.batches.set(name, new Batch(gl, models.meshes[name], FLOATS, 8));
      return this.batches.get(name);
    };
    this.items = list.map((p) => {
      const info = models.info[p.mesh], scale = p.scale ?? 1;
      const centre = [0, 1, 2].map((k) => ((info.min[k] + info.max[k]) / 2) * scale);
      return {
        p, scale, centre,
        radius: 0.5 * Math.hypot(...[0, 1, 2].map((k) => info.max[k] - info.min[k])) * scale + (p.bob || 0),
        near: batch(p.mesh), far: batch(`${p.mesh}_l1`),
        tint: linear(p.tint ?? 0xe2553f), tint2: linear(p.tint2 ?? 0xf2c14e),
        local: new Float64Array(12),
      };
    });
  }

  update(tick, time, view, q) {
    for (const b of this.batches.values()) b.clear();
    const { planes, eye } = view;
    for (const item of this.items) {
      const { p, centre, radius } = item;
      if ((p.rank || 0) > q.scenery) continue;
      let host = null, x = p.x, y = p.y, z = p.z;
      if (p.follow >= 0) {
        const s = this.solids[p.follow];
        if (s.move?.drop !== undefined) {
          const fallen = tick * DT - s.move.drop;
          if (fallen > 0 && 9 * fallen * fallen >= DROP_DEPTH) continue;
        }
        host = poseAt(s, tick, this.pose);
        x += host[9]; y += host[10]; z += host[11];
      }
      if (p.bob) y += Math.sin(time * 0.6 + p.x) * p.bob;
      const cx = x, cy = y + centre[1], cz = z, reach = radius + Math.abs(centre[0]) + Math.abs(centre[2]);
      const dx = cx - eye[0], dy = cy - eye[1], dz = cz - eye[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (d - reach > q.drawFar || !sphereVisible(planes, cx, cy, cz, reach + (p.follow >= 0 ? 4 : 0))) continue;
      const detailed = !q.simple && d < Math.max(14, radius * LOD_DISTANCE) * (q.lod[0] / 14 + 0.5);
      this.write(item, detailed ? item.near : item.far, x, y, z, host, time);
    }
    for (const b of this.batches.values()) b.upload();
  }

  write(item, batch, x, y, z, host, time) {
    const { p, scale, tint, tint2, local: m } = item;
    const yaw = p.yaw + (p.spin ? p.spin * time * 2 : 0), c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale;
    m[0] = c; m[1] = 0; m[2] = s;
    m[3] = 0; m[4] = scale * (p.stretchY || 1); m[5] = 0;
    m[6] = -s; m[7] = 0; m[8] = c;
    if (p.roll) {
      const cr = Math.cos(time * p.roll), sr = Math.sin(time * p.roll);
      for (let r = 0; r < 9; r += 3) {
        const a = m[r], b = m[r + 1];
        m[r] = a * cr + b * sr; m[r + 1] = b * cr - a * sr;
      }
    }
    let px = x, py = y, pz = z;
    if (host) {
      // the offset and the axes turn with the solid
      px = host[9] + host[0] * p.x + host[1] * p.y + host[2] * p.z;
      py = host[10] + host[3] * p.x + host[4] * p.y + host[5] * p.z;
      pz = host[11] + host[6] * p.x + host[7] * p.y + host[8] * p.z;
      for (let col = 0; col < 3; col++) {
        const a = m[col], b = m[3 + col], e = m[6 + col];
        m[col] = host[0] * a + host[1] * b + host[2] * e;
        m[3 + col] = host[3] * a + host[4] * b + host[5] * e;
        m[6 + col] = host[6] * a + host[7] * b + host[8] * e;
      }
    }
    const o = batch.next(), d = batch.data;
    d[o] = m[0]; d[o + 1] = m[1]; d[o + 2] = m[2]; d[o + 3] = px;
    d[o + 4] = m[3]; d[o + 5] = m[4]; d[o + 6] = m[5]; d[o + 7] = py;
    d[o + 8] = m[6]; d[o + 9] = m[7]; d[o + 10] = m[8]; d[o + 11] = pz;
    d[o + 12] = tint[0]; d[o + 13] = tint[1]; d[o + 14] = tint[2]; d[o + 15] = 1;
    d[o + 16] = tint2[0]; d[o + 17] = tint2[1]; d[o + 18] = tint2[2]; d[o + 19] = 1;
  }

  draw() {
    let triangles = 0;
    for (const b of this.batches.values()) triangles += b.draw();
    return triangles;
  }

  dispose() {
    for (const b of this.batches.values()) b.dispose();
  }
}
