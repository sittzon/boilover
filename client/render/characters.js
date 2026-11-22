// The kettle folk on screen: up to 64, three detail levels, hats, and what they need from the shader.
import { sphereVisible } from '../../engine/gfx/cull.js';
import { ENAMELS, HATS } from '../../shared/looks.js';
import { Batch, linear } from './gl.js';

const FLOATS = 6;

export class CharacterSet {
  constructor(gl, models) {
    const batch = (name) => new Batch(gl, models.meshes[name], FLOATS, 16);
    this.body = [batch('kettle'), batch('kettle_l1'), batch('kettle_l2')];
    this.shadow = batch('kettle_shadow');
    this.hats = HATS.map((h) => h.mesh && [batch(h.mesh), batch(`${h.mesh}_l1`)]);
    this.all = [...this.body, this.shadow, ...this.hats.flatMap((h) => h || [])];
    this.tints = ENAMELS.map(linear);
  }

  // figures: see anim/figure.js
  update(figures, view, q) {
    for (const b of this.all) b.clear();
    const { planes, eye, focus } = view;
    for (const f of figures) {
      if (!f.shown) continue;
      const scale = f.scale, cy = f.y + 0.75 * scale;
      if (q.shadow) {
        const sx = f.x - focus[0], sz = f.z - focus[2];
        if (sx * sx + sz * sz < q.shadowSpan * q.shadowSpan * 0.3) this.write(this.shadow, f);
      }
      if (!sphereVisible(planes, f.x, cy, f.z, 1.3 * scale)) continue;
      const dx = f.x - eye[0], dy = cy - eye[1], dz = f.z - eye[2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) / scale;
      if (d > q.drawFar) continue;
      const lod = d < q.lod[0] ? 0 : d < q.lod[1] ? 1 : 2;
      this.write(this.body[lod], f);
      const hat = this.hats[f.look.hat];
      if (hat) this.write(hat[lod ? 1 : 0], f);
    }
    for (const b of this.all) b.upload();
  }

  write(batch, f) {
    const o = batch.next(), d = batch.data, body = this.tints[f.look.body], trim = this.tints[f.look.trim];
    d[o] = f.x; d[o + 1] = f.y; d[o + 2] = f.z; d[o + 3] = f.yaw;
    d[o + 4] = f.phase; d[o + 5] = f.run; d[o + 6] = f.air; d[o + 7] = f.squash;
    d[o + 8] = f.pitch; d[o + 9] = f.roll; d[o + 10] = f.blink; d[o + 11] = f.flail;
    d[o + 12] = body[0]; d[o + 13] = body[1]; d[o + 14] = body[2]; d[o + 15] = f.pressure;
    d[o + 16] = trim[0]; d[o + 17] = trim[1]; d[o + 18] = trim[2]; d[o + 19] = f.scale;
    d[o + 20] = f.rattle; d[o + 21] = f.wave; d[o + 22] = f.fade; d[o + 23] = f.joy;
  }

  draw() {
    let triangles = 0;
    for (const b of this.all) if (b !== this.shadow) triangles += b.draw();
    return triangles;
  }

  drawShadow() { return this.shadow.draw(); }
}
