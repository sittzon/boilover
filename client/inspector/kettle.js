// The kettle on a bench: looks, hats, detail levels, and every move it makes. The moves are fed through the game's
// own animate() (client/anim/figure.js) from made-up movement, so what you see is what a round shows; Manual hands
// the shader's inputs to sliders instead.
import { LevelBuilder, COL } from '../../shared/levels/builder.js';
import { MODE, PHYS } from '../../shared/config.js';
import { ENAMELS, HATS, botIdentity } from '../../shared/looks.js';
import { mulberry32 } from '../../engine/core/math.js';
import { createFigure, animate, startEmote, EMOTE } from '../anim/figure.js';
import { buildScenery } from '../render/scenery.js';
import { MOODS } from '../render/moods.js';
import { t } from '../i18n/index.js';
import { viewRay } from './overlay.js';

const TOP = 0.02;   // the bench's top
const EMOTE_SECONDS = [1.1, 1.0, 1.0, 1.4];

// name: [label, period (s), drive(src, u, figure, first)] where u is seconds into the loop
const MOVES = {
  idle: ['Idle (giggles now and then)', 0, () => {}],
  walk: ['Walk', 0, (src, u, f, o) => run(src, PHYS.run * 0.35 * o.speed)],
  run: ['Run', 0, (src, u, f, o) => run(src, PHYS.run * o.speed)],
  jump: ['Jump', 1.5, (src, u) => hop(src, u, PHYS.jump)],
  'run-jump': ['Running jump', 1.5, (src, u, f, o) => { run(src, PHYS.run * o.speed); hop(src, u, PHYS.jump); }],
  fall: ['Long fall, flailing, landing', 2.6, (src, u) => {
    if (u < 1.7) { src.grounded = false; src.vy = Math.max(-PHYS.maxFall, -PHYS.gravity * u); src.y = 1.2; }
  }],
  land: ['Drop and land', 1.4, (src, u) => {
    const h = 2.4, tFall = Math.sqrt((2 * h) / PHYS.gravity);
    if (u < tFall) { src.grounded = false; src.vy = -PHYS.gravity * u; src.y = h - 0.5 * PHYS.gravity * u * u; }
  }],
  blast: ['Steam blast, then recharge', 2.6, (src, u) => {
    const blast = PHYS.blastTicks / 60;
    if (u < blast) { src.mode = MODE.BLAST; src.grounded = false; src.vy = PHYS.blastUp - PHYS.gravity * PHYS.blastGravity * u; src.y = 0.4; }
    src.charge = u < blast ? 0 : Math.min(PHYS.chargeTicks, (u - blast) * 60 * 1.4);
  }],
  stun: ['Knocked over (stunned)', 2.2, (src, u) => {
    if (u < PHYS.stunTicks / 60 + 0.4) src.mode = MODE.STUN;
  }],
  launch: ['Launched (jelly, bumpers)', 2.2, (src, u) => {
    const up = 13, air = (2 * up) / PHYS.gravity;
    if (u < air) { src.mode = MODE.LAUNCH; hop(src, u, up); }
  }],
  slide: ['Sliding on glaze', 0, (src, u, f, o) => { run(src, 11 * o.speed); src.slip = true; }],
  cheer: ['Cheering', 0, (src) => { src.cheer = true; }],
  whistle: ['Emote: whistle', EMOTE_SECONDS[0] + 0.9, (src, u, f, o, first) => first && startEmote(f, EMOTE.WHISTLE)],
  hop: ['Emote: hop', EMOTE_SECONDS[1] + 0.9, (src, u, f, o, first) => first && startEmote(f, EMOTE.HOP)],
  twirl: ['Emote: twirl', EMOTE_SECONDS[2] + 0.9, (src, u, f, o, first) => first && startEmote(f, EMOTE.TWIRL)],
  wave: ['Emote: wave', EMOTE_SECONDS[3] + 0.9, (src, u, f, o, first) => first && startEmote(f, EMOTE.WAVE)],
  manual: ['Manual (shader inputs)', 0, null],
};

function run(src, speed) {
  src.vx = -Math.sin(src.yaw) * speed;
  src.vz = -Math.cos(src.yaw) * speed;
}

function hop(src, u, up) {
  const air = (2 * up) / PHYS.gravity;
  if (u >= air) return;
  src.grounded = false;
  src.vy = up - PHYS.gravity * u;
  src.y = up * u - 0.5 * PHYS.gravity * u * u;
}

// what the shader reads per kettle (see client/render/characters.js), with ranges for Manual
const CHANNELS = [
  ['phase', 0, Math.PI * 2, 'stride phase'], ['run', 0, 1], ['air', 0, 1], ['squash', 0.62, 1.35],
  ['pitch', -1, 1], ['roll', -0.8, 0.8], ['blink', 0, 1], ['flail', 0, 1], ['pressure', 0, 1],
  ['rattle', 0, 1], ['wave', 0, 1], ['joy', 0, 1], ['fade', 0, 1, 'see-through'],
];

const LINEUPS = { one: 'One', hats: 'Every hat', enamels: 'Every enamel', crowd: 'Crowd of 64' };
const LODS = { auto: 'By distance', 0: 'Near (L0)', 1: 'Mid (L1)', 2: 'Far (L2)' };
const VIEWS = [['front', 'Front'], ['back', 'Back'], ['left', 'Left'], ['right', 'Right'], ['top', 'Top'], ['face', 'Face']];

const idleSrc = () => ({ x: 0, y: 0, z: 0, yaw: Math.PI, vx: 0, vy: 0, vz: 0, mode: MODE.NORMAL, grounded: true, slip: false, cheer: false });

function benchLevel() {
  const L = new LevelBuilder({ id: 'bench', name: '', kind: 'stage', mood: 'title' }, 3);
  L.disc(0, 0, 0, 14, { h: 1.6, col: COL.teal, col2: COL.brass });
  L.disc(0, 0.02, 0, 3.2, { h: 0.6, col: COL.deep, col2: COL.copper });
  return L.build();
}

export class KettleView {
  constructor(app) {
    this.app = app;
    this.state = {
      body: 0, trim: 3, hat: 0, move: 'idle', speed: 1, path: 'spot', lineup: 'one', lod: 'auto', scale: 1, facing: 180,
      mood: 'title', scenery: 1, capsule: 0, grid: 0, readout: 1,
    };
    this.level = benchLevel();
    this.manual = Object.fromEntries(CHANNELS.map(([k]) => [k, 0]));
    Object.assign(this.manual, { squash: 1, pressure: 1, phase: 0 });
    this.events = [];
    this.loopT = 0;
    this.lastLoop = -1;
    this.cast = [];
  }

  enter(saved) {
    Object.assign(this.state, saved);
    this.app.renderer.setScene(this.level, { mood: this.state.mood, scenery: this.state.scenery ? buildScenery(this.level) : [] });
    this.recast();
    this.view('front', true);
    this.buildPanel();
    this.app.hint('Drag to turn · right-drag to pan · wheel to zoom · WASD/QE move · click a kettle, F follows it · T turntable');
  }

  leave() { this.app.orbit.spin = 0; }

  recast() {
    const s = this.state, rng = mulberry32(7);
    const look = { body: s.body, trim: s.trim, hat: s.hat };
    let looks = [look];
    if (s.lineup === 'hats') looks = HATS.map((_, hat) => ({ ...look, hat }));
    else if (s.lineup === 'enamels') looks = ENAMELS.map((_, body) => ({ body, trim: body === s.trim ? (s.trim + 3) % ENAMELS.length : s.trim, hat: s.hat }));
    else if (s.lineup === 'crowd') looks = Array.from({ length: 64 }, (_, i) => (i ? botIdentity(i, rng).look : look));
    const n = looks.length, cols = s.lineup === 'crowd' ? 8 : n, gap = s.lineup === 'crowd' ? 2.2 : 1.9;
    this.cast = looks.map((l, i) => {
      const c = i % cols, r = Math.floor(i / cols);
      const ox = (c - (cols - 1) / 2) * gap * s.scale, oz = s.lineup === 'crowd' ? -r * gap * 1.2 * s.scale : 0;
      return { figure: createFigure(i, l), src: idleSrc(), ox, oz };
    });
    this.loopT = 0;
    this.lastLoop = -1;
    this.events.length = 0;
  }

  get hero() { return this.cast[0].figure; }

  view(name, now = false) {
    this.app.orbit.release();
    const { orbit } = this.app, s = this.state.scale, spread = this.cast.length > 1 ? Math.abs(this.cast[this.cast.length - 1].ox) : 0;
    const crowd = this.state.lineup === 'crowd';
    // wide enough for the whole row in this window's shape
    const aspect = this.app.view.clientWidth / Math.max(1, this.app.view.clientHeight);
    const fit = (spread + 1.2 * s) / (Math.tan(orbit.fov / 2) * Math.min(aspect, 1.6));
    const at = [0, 0.85 * s, crowd ? -6 * s : 0], dist = Math.max(4.2 * s, fit, crowd ? fit * 1.2 : 0);
    const v = {
      front: [0, 0.18], back: [Math.PI, 0.18], left: [-Math.PI / 2, 0.12], right: [Math.PI / 2, 0.12], top: [0, 1.5],
      face: [0, 0.08],
    }[name];
    if (name === 'face') { at[1] = 0.95 * s; orbit.frame(at, 2.1 * s, { yaw: v[0], pitch: v[1], now }); return; }
    orbit.frame(at, dist, { yaw: v[0], pitch: crowd && name !== 'top' ? v[1] + 0.3 : v[1], now });
  }

  buildPanel() {
    const { panel } = this.app, s = this.state;
    panel.clear();

    panel.section('Look');
    panel.row('Body', document.createTextNode(''));
    panel.swatches(ENAMELS, s.body, (i) => { s.body = i; this.recast(); this.app.save(); });
    panel.row('Trim', document.createTextNode(''));
    panel.swatches(ENAMELS, s.trim, (i) => { s.trim = i; this.recast(); this.app.save(); });
    panel.select('Hat', HATS.map((h, i) => [i, t(`hat.${h.mesh || 'none'}`)]), s.hat, (v) => { s.hat = Number(v); this.recast(); this.app.save(); });
    panel.select('Lineup', Object.entries(LINEUPS), s.lineup, (v) => { s.lineup = v; this.recast(); this.view('front'); this.app.save(); });
    panel.select('Detail', Object.entries(LODS), s.lod, (v) => { s.lod = v; this.app.save(); });
    panel.range('Scale', { min: 0.5, max: 2, step: 0.05, value: s.scale }, (v) => { s.scale = v; this.recast(); this.app.save(); });

    panel.section('Animation');
    panel.select('Move', Object.entries(MOVES).map(([k, [label]]) => [k, label]), s.move, (v) => {
      if (v === 'manual') this.freeze();
      s.move = v;
      this.recast();
      this.buildPanel();
      this.app.save();
    });
    if (s.move === 'manual') {
      this.sliders = {};
      for (const [k, min, max, label] of CHANNELS) {
        this.sliders[k] = panel.range(label || k, { min, max, step: 0.01, value: this.manual[k] }, (v) => { this.manual[k] = v; });
      }
      panel.checks([['stride', 'Advance stride', this.stride]], (k, v) => { this.stride = v; });
      panel.note('Every value the kettle shader takes per kettle. Pick a move first, then Manual: it starts from that pose.');
    } else {
      panel.range('Speed', { min: 0, max: 1.6, step: 0.05, value: s.speed }, (v) => { s.speed = v; this.app.save(); });
      panel.select('Path', [['spot', 'On the spot'], ['circle', 'Round in a circle']], s.path, (v) => { s.path = v; this.recast(); this.app.save(); });
    }
    panel.range('Facing', { min: 0, max: 360, step: 1, value: s.facing, digits: 0 }, (v) => { s.facing = v; this.app.save(); });

    panel.section('Camera');
    panel.buttons(VIEWS, (k) => this.view(k));
    panel.buttons([['spin', 'Turntable (T)']], () => this.toggleSpin());

    panel.section('Scene');
    panel.select('Light', Object.keys(MOODS).map((k) => [k, k]), s.mood, (v) => { s.mood = v; this.enterScene(); this.app.save(); });
    panel.checks([
      ['scenery', 'Scenery', s.scenery], ['capsule', 'Collision capsule', s.capsule], ['grid', '1 m grid', s.grid], ['readout', 'Live values', s.readout],
    ], (k, v) => {
      s[k] = v ? 1 : 0;
      if (k === 'scenery') this.enterScene();
      this.app.save();
    });

    panel.section('Live');
    this.readout = panel.readout();
  }

  enterScene() {
    this.app.renderer.setScene(this.level, { mood: this.state.mood, scenery: this.state.scenery ? buildScenery(this.level) : [] });
  }

  toggleSpin() { this.app.orbit.spin = this.app.orbit.spin ? 0 : 0.6; }

  key(code) {
    if (code === 'KeyT') this.toggleSpin();
    else if (code === 'KeyF') this.follow();
  }

  // a click picks the kettle under it, for F
  click(ndc) {
    const ray = viewRay(this.app.renderer.view.inverse, ndc[0], ndc[1]);
    let best = null, bestT = Infinity;
    for (const c of this.cast) {
      const f = c.figure, r = 0.7 * f.scale;
      const ox = ray.o[0] - f.x, oy = ray.o[1] - (f.y + 0.7 * f.scale), oz = ray.o[2] - f.z;
      const b = ox * ray.d[0] + oy * ray.d[1] + oz * ray.d[2], disc = b * b - (ox * ox + oy * oy + oz * oz - r * r);
      const t = disc < 0 ? Infinity : -b - Math.sqrt(disc);
      if (t > 0 && t < bestT) { bestT = t; best = c; }
    }
    this.picked = best;
  }

  // F: keep the picked kettle (else the first) in the middle as it runs and jumps
  follow() {
    const c = this.picked && this.cast.includes(this.picked) ? this.picked : this.cast[0], f = c.figure;
    this.app.orbit.focus({
      label: `kettle ${this.cast.indexOf(c)}`,
      at: () => (this.cast.includes(c) ? [f.x, f.y + 0.85 * f.scale, f.z] : null),
    }, 4.2 * f.scale);
  }

  // Manual starts from whatever the kettle is doing now
  freeze() {
    for (const [k] of CHANNELS) this.manual[k] = this.hero[k];
    this.manual.phase = ((this.hero.phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  }

  update(dt) {
    const s = this.state, [label, period, drive] = MOVES[s.move];
    this.loopT += dt;
    const loop = period ? Math.floor(this.loopT / period) : 0, u = period ? this.loopT - loop * period : this.loopT;
    const first = loop !== this.lastLoop;
    this.lastLoop = loop;
    const facing = (s.facing * Math.PI) / 180, figures = [];
    for (const c of this.cast) {
      const { figure: f, src } = c;
      Object.assign(src, idleSrc());
      src.yaw = facing;
      if (s.move === 'manual') {
        Object.assign(f, this.manual);
        if (this.stride) this.manual.phase = (this.manual.phase + dt * 6) % (Math.PI * 2);
        f.x = c.ox; f.y = 0; f.z = c.oz; f.yaw = facing;
      } else {
        drive(src, u, f, s, first);
        const speed = Math.hypot(src.vx, src.vz);
        if (s.path === 'circle' && this.cast.length === 1 && speed > 0) {
          // round a circle at the speed the move runs, facing along it: shows the lean into turns
          const r = 2.6;
          this.lap = (this.lap || 0) + (dt * speed) / r;
          const a = this.lap;
          src.x = Math.cos(a) * r; src.z = Math.sin(a) * r;
          src.yaw = Math.atan2(Math.sin(a), -Math.cos(a));
          src.vx = -Math.sin(a) * speed; src.vz = Math.cos(a) * speed;
        }
        src.x += c.ox; src.z += c.oz;
        src.y += TOP;
        const event = animate(f, src, dt);
        if (event) {
          this.app.cues.move(event, f, c === this.cast[0]);
          if (c === this.cast[0]) this.events.unshift(`${this.loopT.toFixed(2)}s ${event}`);
          this.events.length = Math.min(this.events.length, 6);
        }
      }
      if (s.move === 'manual') f.y = TOP;
      f.scale = s.scale;
      f.shown = true;
      figures.push(f);
    }
    this.app.cues.running(this.hero, dt, true);
    this.writeReadout(label);
    return { camera: this.app.orbit.update(this.app.real), figures, tick: this.loopT * 60 };
  }

  writeReadout(label) {
    if (!this.readout || !this.state.readout) { if (this.readout) this.readout.textContent = ''; return; }
    const f = this.hero, lod = this.state.lod;
    const lines = CHANNELS.map(([k]) => `${k.padEnd(9)}${f[k].toFixed(3).padStart(8)}`);
    lines.push(`${'yaw'.padEnd(9)}${f.yaw.toFixed(3).padStart(8)}`, `${'y'.padEnd(9)}${f.y.toFixed(3).padStart(8)}`);
    const draw = this.app.renderer.stats.triangles;
    this.readout.textContent = `${label}\n\n${lines.join('\n')}\n\nkettles ${this.cast.length}  detail ${lod}  triangles ${draw}\n`
      + `events  ${this.events.join('\n        ') || '-'}`;
  }

  // the detail level, forced for this frame
  beforeRender(q) {
    const lod = this.state.lod;
    if (lod === 'auto') return null;
    const saved = q.lod;
    q.lod = lod === '0' ? [1e9, 1e9] : lod === '1' ? [-1, 1e9] : [-1, -1];
    return () => { q.lod = saved; };
  }

  overlay(o) {
    const s = this.state, picked = this.picked && this.cast.includes(this.picked) && this.cast.length > 1 ? this.picked.figure : null;
    if (picked) o.capsule(picked.x, picked.y, picked.z, PHYS.radius * picked.scale, PHYS.height * picked.scale, { color: '#ffffff', width: 1.6 });
    if (s.grid) o.grid(0, TOP + 0.01, 0, 6);
    if (s.capsule) {
      for (const { figure: f } of this.cast) {
        o.capsule(f.x, f.y, f.z, PHYS.radius * f.scale, PHYS.height * f.scale, { color: '#ffd84a', width: 1.2, alpha: 0.9 });
      }
      const f = this.hero;
      o.text(f.x, f.y + PHYS.height * f.scale + 0.25, f.z, `capsule r ${PHYS.radius} h ${PHYS.height}`, { color: '#ffd84a' });
    }
  }
}

