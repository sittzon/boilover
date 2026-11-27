// Every prop in the Blender pack (public/models), one at a time: both detail levels, tints, size. The kettle and its
// hats are drawn by the kettle shader, so they live in the Kettle view.
import { LevelBuilder, COL } from '../../shared/levels/builder.js';
import { MOODS } from '../render/moods.js';
import { PropSet } from '../render/props.js';
import { hex } from './ui.js';

const TINTS = Object.entries(COL);

export class ModelsView {
  constructor(app) {
    this.app = app;
    this.state = { mesh: 'whisk', tint: 'red', tint2: 'straw', lod: 'auto', spin: 0, floor: 1, grid: 1, mood: 'noon', bounds: 1 };
    this.names = Object.keys(app.models.info).filter((n) => !/_l\d$/.test(n) && !/^(kettle|hat_)/.test(n)).sort();
    this.counts = null;
    fetch('/models/models.json').then((r) => r.json()).then((j) => { this.counts = j.meshes; this.describe(); }).catch(() => {});
  }

  enter(saved) {
    Object.assign(this.state, saved);
    if (!this.names.includes(this.state.mesh)) this.state.mesh = this.names[0];
    this.build(true);
    this.buildPanel();
    this.app.hint('Drag to turn · right-drag to pan · wheel to zoom · F frames and follows it · T turntable');
  }

  leave() { this.app.orbit.spin = 0; }

  get info() { return this.app.models.info[this.state.mesh]; }

  build(reframe) {
    const s = this.state, { min, max } = this.info, size = Math.max(...[0, 1, 2].map((k) => max[k] - min[k]));
    const L = new LevelBuilder({ id: 'models', name: '', kind: 'stage', mood: s.mood }, 1);
    if (s.floor) L.disc(0, min[1] - 0.01, 0, Math.max(2, size * 0.85), { h: 0.8, col: COL.porcelain, col2: COL.mint });
    else L.box(0, min[1] - 40, 0, 1, 1, { hidden: true });   // something for the sea to sit under
    this.level = L.build();
    const r = this.app.renderer;
    r.setScene(this.level, { mood: s.mood, scenery: [] });
    r.props.dispose();
    r.props = new PropSet(r.gl, this.app.models, [{
      mesh: s.mesh, x: 0, y: 0, z: 0, yaw: 0, scale: 1, follow: -1, tint: COL[s.tint], tint2: COL[s.tint2], spin: s.spin ? 0.3 : 0,
    }], this.level.solids);
    if (reframe) {
      const at = [0, (min[1] + max[1]) / 2, 0];
      const { orbit, view } = this.app, aspect = view.clientWidth / Math.max(1, view.clientHeight);
      const fit = (size * 0.85) / (Math.tan(orbit.fov / 2) * Math.min(1, aspect));
      orbit.frame(at, Math.max(2.5, fit), { yaw: 0.6, pitch: 0.3, now: true });
    }
    this.describe();
  }

  buildPanel() {
    const { panel } = this.app, s = this.state;
    panel.clear();
    panel.section(`Models (${this.names.length})`);
    const list = panel.list(this.names.map((n) => [n, n]), s.mesh, (n) => { s.mesh = n; this.build(true); this.app.save(); });
    list.querySelector('.on')?.scrollIntoView({ block: 'center' });

    panel.section('Show');
    const tints = TINTS.map(([k, v]) => [k, `${k} ${hex(v)}`]);
    panel.select('Tint', tints, s.tint, (v) => { s.tint = v; this.build(); this.app.save(); });
    panel.select('Tint 2', tints, s.tint2, (v) => { s.tint2 = v; this.build(); this.app.save(); });
    panel.select('Detail', [['auto', 'By distance'], ['0', 'Near'], ['1', 'Far (_l1)']], s.lod, (v) => { s.lod = v; this.app.save(); });
    panel.select('Light', Object.keys(MOODS).map((k) => [k, k]), s.mood, (v) => { s.mood = v; this.build(); this.app.save(); });
    panel.checks([['spin', 'Spins (as props do)', s.spin], ['floor', 'Floor', s.floor], ['grid', '1 m grid', s.grid], ['bounds', 'Bounds', s.bounds]], (k, v) => {
      s[k] = v ? 1 : 0;
      if (k !== 'grid' && k !== 'bounds') this.build();
      this.app.save();
    });
    panel.buttons([['spin', 'Turntable (T)'], ['frame', 'Frame it']], (k) => (k === 'spin' ? this.toggleSpin() : this.build(true)));

    panel.section('Mesh');
    this.out = panel.readout();
    this.describe();
  }

  toggleSpin() { this.app.orbit.spin = this.app.orbit.spin ? 0 : 0.6; }

  key(code) {
    if (code === 'KeyT') this.toggleSpin();
    else if (code === 'KeyF') this.follow();
  }

  // F: the model in the middle again, from far enough to see all of it
  follow() {
    const { min, max } = this.info, mesh = this.state.mesh, size = Math.max(...[0, 1, 2].map((k) => max[k] - min[k]));
    const { orbit, view } = this.app, aspect = view.clientWidth / Math.max(1, view.clientHeight);
    orbit.focus({ label: mesh, at: () => (this.state.mesh === mesh ? [0, (min[1] + max[1]) / 2, 0] : null) },
      Math.max(2.5, (size * 0.85) / (Math.tan(orbit.fov / 2) * Math.min(1, aspect))));
  }

  describe() {
    if (!this.out) return;
    const { mesh } = this.state, { min, max } = this.info, c = this.counts, f = (v) => v.toFixed(2);
    const line = (name) => {
      const m = c?.[name];
      return m ? `${name.padEnd(18)}${String(m.vc).padStart(6)} v${String(m.ic / 3).padStart(6)} tris` : `${name}: -`;
    };
    this.out.textContent = [
      `size  ${f(max[0] - min[0])} x ${f(max[1] - min[1])} x ${f(max[2] - min[2])} m`,
      `min   ${min.map(f).join(' ')}`, `max   ${max.map(f).join(' ')}`, '',
      line(mesh), line(`${mesh}_l1`), '', `drawn ${this.app.renderer.stats.triangles.toLocaleString()} tris this frame`,
      '', 'Used by levels with L.prop(\'' + mesh + '\', ...)',
    ].join('\n');
  }

  update(dt) {
    const camera = this.app.orbit.update(this.app.real);
    if (this.out && Math.random() < dt * 4) this.describe();
    return { camera, figures: [], tick: 0 };
  }

  beforeRender(q) {
    const lod = this.state.lod;
    if (lod === 'auto') return null;
    const saved = q.lod;
    q.lod = lod === '0' ? [1e9, 1e9] : [-14, -14];
    return () => { q.lod = saved; };
  }

  overlay(o) {
    const s = this.state, { min, max } = this.info;
    if (s.grid) o.grid(0, min[1], 0, Math.ceil(Math.max(3, (max[0] - min[0]), (max[2] - min[2]))));
    if (s.bounds) {
      const c = [];
      for (const y of [min[1], max[1]]) c.push([[min[0], y, min[2]], [max[0], y, min[2]], [max[0], y, max[2]], [min[0], y, max[2]]]);
      const style = { color: '#ffd84a', width: 1, alpha: 0.8, dash: [4, 3] };
      o.path(c[0], { ...style, closed: true });
      o.path(c[1], { ...style, closed: true });
      for (let i = 0; i < 4; i++) o.line(c[0][i], c[1][i], style);
      o.text(max[0], max[1], max[2], `${(max[0] - min[0]).toFixed(2)} x ${(max[1] - min[1]).toFixed(2)} x ${(max[2] - min[2]).toFixed(2)} m`, { color: '#ffd84a', align: 'left' });
    }
  }
}

