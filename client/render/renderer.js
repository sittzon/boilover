// The renderer: forward, instanced, WebGL2. fieldkit's quality governor drives `dynScale` and setRelief().
import { deviceClass, renderSize, presetDensity } from '../../engine/gfx/device.js';
import { effective, RELIEF_LEVELS } from './quality.js';
import { MOODS } from './moods.js';
import { shadowTarget, noiseTexture } from './gl.js';
import { Programs } from './programs.js';
import { View } from './view.js';
import { Post } from './post.js';
import { DeckSet } from './decks.js';
import { PropSet } from './props.js';
import { CharacterSet } from './characters.js';
import { Particles, Blobs, Beams, Labels } from './effects.js';
import { buildScenery } from './scenery.js';

const SHADOW_UNIT = 2;
const SCALE_STEP = 0.04;   // the canvas is only resized in steps of this

export class Renderer {
  constructor(canvas, gl, models, preset) {
    Object.assign(this, { canvas, gl, models });
    this.device = deviceClass();
    this.programs = new Programs(gl);
    this.view = new View();
    this.post = new Post(gl, this.programs, !!gl.getExtension('EXT_color_buffer_float'));
    this.noise = noiseTexture(gl);
    this.characters = new CharacterSet(gl, models);
    this.particles = new Particles(gl);
    this.blobs = new Blobs(gl);
    this.beams = new Beams(gl);
    this.labels = new Labels(gl);
    this.skyVao = gl.createVertexArray();
    this.shadow = null;
    this.decks = this.props = null;
    this.mood = MOODS.title;
    this.dynScale = 1;
    this.relief = 0;
    this.flash = 0;
    this.stats = { triangles: 0 };
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    this.setPreset(preset);
  }

  setPreset(preset) {
    this.preset = preset;
    this.relief = 0;
    this.applyQuality();
  }

  // the governor's effect relief: false past the end
  setRelief(level) {
    if (level > RELIEF_LEVELS || level < 0) return false;
    this.relief = level;
    this.applyQuality();
    return true;
  }

  applyQuality() {
    const { gl } = this, q = this.q = effective(this.preset, this.relief);
    if (q.shadow && this.shadow?.size !== q.shadow) {
      this.shadow?.dispose();
      this.shadow = shadowTarget(gl, q.shadow);
    } else if (!q.shadow && this.shadow) {
      this.shadow.dispose();
      this.shadow = null;
    }
    this.particles.limit = q.particles;
    const hdr = q.hdr && this.post.hdrSupported;
    this.programs.setVariant({ LOW: q.simple, DIRECT: !hdr, SHADOWS: !!this.shadow });
    this.programs.warm({ hdr, shadows: !!this.shadow });
  }

  setScene(level, { mood = level.mood, scenery = buildScenery(level) } = {}) {
    this.decks?.dispose();
    this.props?.dispose();
    this.mood = MOODS[mood] || MOODS.title;
    this.decks = new DeckSet(this.gl, level);
    this.props = new PropSet(this.gl, this.models, [...level.props, ...scenery], level.solids);
    const lowest = level.solids.reduce((low, s) => Math.min(low, s.y), Infinity);
    this.seaY = lowest - 20;
    this.particles.clear();
    this.flash = 0;
  }

  resize() {
    const { q, canvas } = this, css = [canvas.clientWidth || innerWidth, canvas.clientHeight || innerHeight];
    const { dpr, scale } = presetDensity(q, this.device, q.simple ? { touchDpr: 1.25, touchScale: 0.75 } : undefined);
    const stepped = Math.round(this.dynScale / SCALE_STEP) * SCALE_STEP;
    const [w, h] = renderSize(Math.round(css[0] * dpr), Math.round(css[1] * dpr), scale * stepped, this.device);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    this.post.configure(w, h, q);
    if (q.hdr && !this.post.hdr && !this.programs.flags.DIRECT) this.applyQuality();
  }

  // frame: { camera, tick (level), time (s), dt, figures, speed (0..1) }
  render({ camera, tick, time, dt, figures, speed = 0 }) {
    if (!this.decks) return;
    this.resize();
    const { gl, q, view, canvas, mood } = this;
    view.update(camera, canvas.width, canvas.height);
    if (this.shadow) view.updateSun(mood.sun, q.shadowSpan, q.shadow);
    else view.focus = camera.at;
    this.decks.update(tick, view.planes, view.eye, q.drawFar);
    this.props.update(tick, time, view, q);
    this.characters.update(figures, view, q);
    this.particles.update(dt);
    this.blobs.batch.upload();
    this.beams.batch.upload();
    this.labels.batch.upload();

    if (this.shadow) this.drawShadows(time);
    this.post.begin();
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    this.stats.triangles = this.drawOpaque(time);
    this.drawSky(time);
    this.drawTransparent(time);
    this.post.end({
      sun: view.directionOnScreen(mood.sun), rays: q.rays, rayColor: mood.sunColor, time, speed: q.smear ? speed : 0,
    });

    this.blobs.batch.clear();
    this.beams.batch.clear();
    this.labels.batch.clear();
    this.flash *= Math.exp(-dt * 7);
  }

  frameUniforms(program, time, matrix = this.view.viewProj) {
    program.m4('uViewProj', matrix).v3('uEye', this.view.eye).f('uTime', time % 3600);
    return program;
  }

  atmosphere(program) {
    const m = this.mood;
    program.v3('uSunDir', m.sun).v3('uSunColor', m.sunColor).v3('uZenith', m.zenith).v3('uHorizon', m.horizon);
    program.v3('uBounce', m.bounce).v3('uSea', m.sea).f('uSeaY', this.seaY).f('uFogDensity', m.fog).f('uFlash', this.flash);
    return program;
  }

  lit(name, time) {
    const program = this.atmosphere(this.frameUniforms(this.programs.get(name).use(), time));
    if (this.shadow) {
      program.m4('uShadowMat', this.view.sunMatrix).f('uShadowTexel', 1 / this.shadow.size).i('uShadow', SHADOW_UNIT);
    }
    return program;
  }

  drawShadows(time) {
    const { gl, shadow, view, programs } = this;
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadow.fbo);
    gl.viewport(0, 0, shadow.size, shadow.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 3);
    this.frameUniforms(programs.get('deckDepth').use(), time, view.sunMatrix);
    this.decks.draw();
    this.frameUniforms(programs.get('propDepth').use(), time, view.sunMatrix);
    this.props.draw();
    this.frameUniforms(programs.get('kettleDepth').use(), time, view.sunMatrix);
    this.characters.drawShadow();
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.activeTexture(gl.TEXTURE0 + SHADOW_UNIT);
    gl.bindTexture(gl.TEXTURE_2D, shadow.texture);
  }

  drawOpaque(time) {
    this.lit('kettle', time);
    let triangles = this.characters.draw();
    this.lit('deck', time);
    triangles += this.decks.draw();
    this.lit('prop', time);
    return triangles + this.props.draw();
  }

  drawSky(time) {
    const { gl, view } = this;
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(false);
    const sky = this.atmosphere(this.programs.get('sky').use());
    sky.v3('uEye', view.eye).f('uTime', time % 3600).m4('uInvViewProj', view.inverse).i('uNoise', 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.noise);
    gl.bindVertexArray(this.skyVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthFunc(gl.LESS);
    gl.depthMask(true);
  }

  drawTransparent(time) {
    const { gl, programs, view, blobs, beams, particles, labels, canvas } = this;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    if (blobs.batch.n) {
      this.frameUniforms(programs.get('blob').use(), time);
      blobs.batch.draw();
    }
    if (beams.batch.n) {
      this.frameUniforms(programs.get('beam').use(), time);
      beams.batch.draw();
    }
    if (particles.batch.n) {
      this.frameUniforms(programs.get('particle').use(), time).v3('uRight', view.right).v3('uUp', view.up);
      particles.batch.draw();
    }
    if (labels.batch.n) {
      const program = this.frameUniforms(programs.get('label').use(), time);
      // clip units: a fixed share of the screen's height, never too small to read on a phone
      const cssHeight = canvas.clientHeight || innerHeight, high = (2 * Math.max(22, cssHeight * 0.036)) / cssHeight;
      program.v2('uLabelSize', (high * 4) / view.aspect, high).i('uAtlas', 0);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, labels.texture);
      gl.disable(gl.DEPTH_TEST);
      labels.batch.draw();
      gl.enable(gl.DEPTH_TEST);
    }
    gl.enable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}
