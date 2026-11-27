// The inspector page (/inspector.html): the game's own renderer, animation and levels on a bench, for looking at
// kettles, their moves, the rounds and the model pack. Nothing here is part of the game; it imports from it.
import { glContext } from '../../engine/gfx/program.js';
import { loadModels } from '../render/models.js';
import { Renderer } from '../render/renderer.js';
import { Cues } from '../game/cues.js';
import { GameAudio } from '../audio/game-audio.js';
import { Orbit } from './orbit.js';
import { Overlay } from './overlay.js';
import { Panel } from './ui.js';
import { KettleView } from './kettle.js';
import { LevelsView } from './levels.js';
import { ModelsView } from './models.js';

const $ = (id) => document.getElementById(id);
// sounds are off until asked for: every call on this does nothing
const SILENT = new Proxy({}, { get: () => () => {} });

class Inspector {
  constructor(view, gl, models) {
    this.view = view;
    this.models = models;
    this.renderer = new Renderer(view, gl, models, $('preset').value);
    this.orbit = new Orbit(view);
    this.overlayDraw = new Overlay($('overlay'));
    this.panel = new Panel($('panel'));
    this.rig = { shake: 0 };
    this.cues = new Cues(this.renderer.particles, SILENT, this.rig, () => {});
    this.audio = null;
    this.playing = true;
    this.speed = 1;
    this.stepOnce = false;
    this.time = 0;
    this.real = 0;
    this.last = performance.now();
    this.frames = [];
    this.shoot = false;
    this.views = { kettle: new KettleView(this), levels: new LevelsView(this), models: new ModelsView(this) };
    this.saved = this.readHash();
    this.bindBar();
    this.orbit.onClick = (ndc) => this.current.click?.(ndc);
    this.orbit.onDoubleClick = (ndc) => this.current.doubleClick?.(ndc);
    this.open(this.saved.view in this.views ? this.saved.view : 'kettle', this.saved.state);
    requestAnimationFrame((now) => this.frame(now));
  }

  // #levels?round=3&seed=7: the view and its settings, so a reload (or a link) comes back to the same place
  readHash() {
    const [view, query = ''] = location.hash.slice(1).split('?');
    const state = {};
    for (const [k, v] of new URLSearchParams(query)) state[k] = v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v;
    return { view, state };
  }

  save() {
    clearTimeout(this.saving);
    this.saving = setTimeout(() => {
      const query = new URLSearchParams(Object.entries(this.current.state).map(([k, v]) => [k, String(v)]));
      history.replaceState(null, '', `#${this.name}?${query}`);
    }, 150);
  }

  open(name, saved = {}) {
    this.current?.leave?.();
    this.name = name;
    this.current = this.views[name];
    for (const b of document.querySelectorAll('#tabs button')) b.classList.toggle('on', b.dataset.view === name);
    this.renderer.particles.clear();
    this.orbit.release();
    this.current.enter(saved);
    this.save();
  }

  hint(text) { $('hint').textContent = text; }

  bindBar() {
    for (const b of document.querySelectorAll('#tabs button')) b.addEventListener('click', () => this.open(b.dataset.view));
    $('pause').addEventListener('click', () => this.togglePause());
    $('step').addEventListener('click', () => { this.playing = false; this.stepOnce = true; this.showPause(); });
    $('speed').addEventListener('change', (e) => { this.speed = Number(e.target.value); });
    $('preset').addEventListener('change', (e) => this.renderer.setPreset(e.target.value));
    $('shot').addEventListener('click', () => { this.shoot = true; });
    const sound = $('sound');
    sound?.addEventListener('change', () => this.setSound(sound.checked));
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
      if (e.code === 'KeyP') this.togglePause();
      else if (e.code === 'Period') { this.playing = false; this.stepOnce = true; this.showPause(); }
      else this.current.key?.(e.code);
      if (e.code === 'Space' && document.activeElement === this.view) e.preventDefault();
    });
  }

  setSound(on) {
    if (on && !this.audio) {
      this.audio = new GameAudio();
      this.audio.init();
    }
    this.audio?.wake();
    this.cues.audio = on ? this.audio : SILENT;
  }

  togglePause() {
    this.playing = !this.playing;
    this.showPause();
  }

  showPause() { $('pause').textContent = this.playing ? 'Pause' : 'Play'; }

  frame(now) {
    requestAnimationFrame((next) => this.frame(next));
    const real = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    let dt = this.playing ? real * this.speed : 0;
    if (this.stepOnce) { dt = 1 / 60; this.stepOnce = false; }
    // a step plays one frame; the views' cameras run on real time (this.real) whatever the clock does
    const wasPlaying = this.playing;
    if (!this.playing && dt) this.playing = true;
    this.time += dt;
    const { renderer } = this;
    this.real = real;
    const frame = this.current.update(dt);
    this.playing = wasPlaying;
    const restore = this.current.beforeRender?.(renderer.q);
    renderer.render({ camera: frame.camera, tick: frame.tick, time: this.time, dt, figures: frame.figures });
    restore?.();
    if (this.audio && this.cues.audio === this.audio) {
      const { eye } = frame.camera;
      this.audio.setListener(eye[0], eye[1], eye[2], this.orbit.yaw);
    }
    this.overlayDraw.begin(renderer.view.viewProj);
    this.current.overlay(this.overlayDraw);
    if (this.orbit.follow) this.overlayDraw.badge(`Following ${this.orbit.follow.label} · pan or fly (WASD/QE) to let go`);
    if (this.shoot) this.screenshot();
    this.meter(real);
  }

  // right after the frame is drawn: the drawing buffer is still there
  screenshot() {
    this.shoot = false;
    this.view.toBlob((blob) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `boilover-${this.name}-${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    }, 'image/png');
  }

  meter(dt) {
    const f = this.frames;
    f.push(dt);
    if (f.length > 60) f.shift();
    const mean = f.reduce((a, b) => a + b, 0) / f.length;
    if (Math.random() < 0.1) $('fps').textContent = `${Math.round(1 / Math.max(mean, 1e-3))} fps ${(mean * 1000).toFixed(1)} ms`;
  }
}

async function boot() {
  const view = $('view'), gl = glContext(view);
  if (!gl) { $('loading').textContent = 'This browser has no WebGL 2.'; return; }
  try {
    const app = new Inspector(view, gl, await loadModels(gl));
    window.INSPECTOR = app;   // for the console and the test harness
    $('loading').hidden = true;
  } catch (error) {
    console.error(error);
    $('loading').textContent = `Failed: ${error.message}`;
  }
}

boot();
