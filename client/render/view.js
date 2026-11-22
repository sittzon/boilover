// The camera's and the sun's matrices for a frame.
import { mat4 } from '../../engine/core/math.js';
import { extractPlanes } from '../../engine/gfx/cull.js';

const NEAR = 0.25, FAR = 1100;

export class View {
  constructor() {
    this.view = mat4.create();
    this.proj = mat4.create();
    this.viewProj = mat4.create();
    this.inverse = mat4.create();
    this.planes = new Float32Array(24);
    this.eye = [0, 0, 0];
    this.focus = [0, 0, 0];
    this.right = [1, 0, 0];
    this.up = [0, 1, 0];
    this.sunView = mat4.create();
    this.sunProj = mat4.create();
    this.sunMatrix = mat4.create();
  }

  // camera: { eye, at, fov (vertical, on a landscape screen) }
  update(camera, width, height) {
    const aspect = width / height;
    // held upright, a screen keeps enough width to see the course
    const fov = aspect < 1.1 ? 2 * Math.atan(Math.tan(camera.fov / 2) * Math.min(1.75, 1.1 / aspect)) : camera.fov;
    this.tanHalf = Math.tan(fov / 2);
    this.aspect = aspect;
    this.eye = camera.eye;
    this.at = camera.at;
    mat4.lookAt(this.view, camera.eye, camera.at, [0, 1, 0]);
    mat4.perspective(this.proj, fov, aspect, NEAR, FAR);
    mat4.multiply(this.viewProj, this.proj, this.view);
    mat4.invert(this.inverse, this.viewProj);
    extractPlanes(this.viewProj, this.planes);
    const v = this.view;
    this.right = [v[0], v[4], v[8]];
    this.up = [v[1], v[5], v[9]];
  }

  updateSun(sun, span, texels) {
    const { eye, at } = this;
    let fx = at[0] - eye[0], fz = at[2] - eye[2];
    const l = Math.sqrt(fx * fx + fz * fz) || 1;
    fx /= l; fz /= l;
    const f = this.focus = [at[0] + fx * span * 0.22, at[1], at[2] + fz * span * 0.22];
    mat4.lookAt(this.sunView, [f[0] + sun[0] * 90, f[1] + sun[1] * 90, f[2] + sun[2] * 90], f, [0, 1, 0]);
    // whole texels only, so edges do not crawl as the camera moves
    const v = this.sunView, texel = span / texels;
    const origin = [v[12], v[13]].map((o) => o - Math.round(o / texel) * texel);
    mat4.ortho(this.sunProj, origin[0] - span / 2, origin[0] + span / 2, origin[1] - span / 2, origin[1] + span / 2, 10, 190);
    mat4.multiply(this.sunMatrix, this.sunProj, this.sunView);
  }

  // where a direction lands on screen in 0..1, or null if behind
  directionOnScreen(d) {
    const m = this.viewProj;
    const w = m[3] * d[0] + m[7] * d[1] + m[11] * d[2];
    if (w <= 0) return null;
    return [((m[0] * d[0] + m[4] * d[1] + m[8] * d[2]) / w) * 0.5 + 0.5, ((m[1] * d[0] + m[5] * d[1] + m[9] * d[2]) / w) * 0.5 + 0.5];
  }
}
