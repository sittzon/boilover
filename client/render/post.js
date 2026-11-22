// The screen-sized targets and what happens to the scene after it is drawn.
import { colorTarget, sceneTarget } from './gl.js';

const BLOOM_LEVELS = 5;

export class Post {
  constructor(gl, programs, hdrSupported) {
    this.gl = gl;
    this.programs = programs;
    this.hdrSupported = hdrSupported;
    this.scene = null;
    this.resolved = null;
    this.bloom = [];
    this.key = '';
    this.vao = gl.createVertexArray();
  }

  configure(w, h, q) {
    const { gl } = this, hdr = q.hdr && this.hdrSupported, offscreen = hdr || q.msaa > 0;
    const key = `${w},${h},${hdr},${q.msaa},${hdr && q.bloom}`;
    if (key === this.key) return;
    this.key = key;
    this.release();
    this.hdr = hdr;
    this.w = w; this.h = h;
    if (!offscreen) return;
    const format = hdr ? gl.R11F_G11F_B10F : gl.RGBA8;
    const most = gl.getInternalformatParameter(gl.RENDERBUFFER, format, gl.SAMPLES)?.[0] || 0;
    this.scene = sceneTarget(gl, w, h, format, Math.min(q.msaa, most));
    if (!this.scene.complete) {
      this.release();
      this.hdr = false;
      this.hdrSupported = false;
      return;
    }
    // always a single-sampled copy first: a multisampled resolve needs identical formats, and what format the
    // opaque canvas has is the browser's business (resolving straight into it leaves it black)
    this.resolved = colorTarget(gl, w, h, format);
    if (!hdr || !q.bloom) return;
    for (let i = 1; i <= BLOOM_LEVELS; i++) this.bloom.push(colorTarget(gl, Math.max(2, w >> i), Math.max(2, h >> i), format));
  }

  release() {
    this.scene?.dispose();
    this.resolved?.dispose();
    for (const t of this.bloom) t.dispose();
    this.scene = this.resolved = null;
    this.bloom = [];
  }

  begin() {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, this.scene?.fbo ?? null);
    this.gl.viewport(0, 0, this.w, this.h);
  }

  end({ sun, rays, rayColor, time, speed }) {
    const { gl, scene, resolved } = this;
    if (!scene) return;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, scene.fbo);
    gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, resolved.fbo);
    gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.invalidateFramebuffer(gl.READ_FRAMEBUFFER, [gl.COLOR_ATTACHMENT0, gl.DEPTH_ATTACHMENT]);
    if (!this.hdr) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, resolved.fbo);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
      gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      return;
    }

    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(this.vao);
    if (this.bloom.length) this.renderBloom();

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.w, this.h);
    const grade = this.programs.get('grade').use();
    this.bind(0, resolved.texture);
    this.bind(1, this.bloom[0]?.texture ?? resolved.texture);
    grade.i('uScene', 0).i('uBloom', 1).f('uBloomAmount', this.bloom.length ? 0.22 : 0);
    grade.f('uTime', time % 100).f('uSpeed', speed).v3('uRayColor', rayColor);
    const onScreen = sun && Math.abs(sun[0] - 0.5) < 0.8 && Math.abs(sun[1] - 0.5) < 0.8;
    grade.f('uRays', rays && onScreen ? 1 : 0).v2('uSunScreen', sun?.[0] ?? 0, sun?.[1] ?? 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
  }

  renderBloom() {
    const { gl, bloom } = this, down = this.programs.get('down').use();
    down.i('uSource', 0);
    let from = this.resolved;
    bloom.forEach((to, i) => {
      this.target(to);
      this.bind(0, from.texture);
      down.v2('uTexel', 1 / from.w, 1 / from.h).f('uThreshold', i ? 0 : 1.05);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      from = to;
    });
    const up = this.programs.get('up').use();
    up.i('uSource', 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    for (let i = bloom.length - 1; i > 0; i--) {
      this.target(bloom[i - 1]);
      this.bind(0, bloom[i].texture);
      up.v2('uTexel', 1 / bloom[i].w, 1 / bloom[i].h);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    gl.disable(gl.BLEND);
  }

  target(t) {
    this.gl.bindFramebuffer(this.gl.FRAMEBUFFER, t.fbo);
    this.gl.viewport(0, 0, t.w, t.h);
  }

  bind(unit, texture) {
    this.gl.activeTexture(this.gl.TEXTURE0 + unit);
    this.gl.bindTexture(this.gl.TEXTURE_2D, texture);
  }
}
