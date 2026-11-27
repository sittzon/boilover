// Every round, built as a show builds it (seed, difficulty, falling off), at any moment of its clock. Overlays draw
// what the simulation sees: collision shapes, the bots' route, checkpoints, spawns, the kill plane. A click picks a
// solid, a prop or a kettle, and F follows it; Drive drops a kettle on the real physics (shared/physics.js) to try a
// jump.
import { ROUND_INFO, buildLevel } from '../../shared/levels/index.js';
import { STYLE, KIND } from '../../shared/levels/builder.js';
import { DIFFICULTY } from '../../shared/levels/difficulty.js';
import { SHAPE, reach } from '../../shared/shapes.js';
import { Field } from '../../shared/field.js';
import { poseAt, DROP_DEPTH } from '../../shared/motion.js';
import { createBody, resetBody } from '../../shared/body.js';
import { step, quantizeInput } from '../../shared/physics.js';
import { MODE, BTN, PHYS, DT, TICK_RATE } from '../../shared/config.js';
import { ENAMELS } from '../../shared/looks.js';
import { createFigure, animate } from '../anim/figure.js';
import { buildScenery, courseBounds } from '../render/scenery.js';
import { MOODS } from '../render/moods.js';
import { Hazards } from '../game/hazards.js';
import { roundText } from '../i18n/index.js';
import { viewRay, pickSolid } from './overlay.js';
import { el, hex } from './ui.js';

const SHAPES = ['box', 'cylinder', 'ball', 'ring'];
const STYLES = Object.fromEntries(Object.entries(STYLE).map(([k, v]) => [v, k.toLowerCase()]));
const OVERLAYS = [
  ['solids', 'Collision shapes'], ['route', 'Bot route'], ['checkpoints', 'Checkpoints'], ['spawns', 'Spawns'],
  ['kill', 'Kill plane'], ['ids', 'Solid numbers'], ['perches', 'Perches'], ['grid', '1 m grid at target'],
];
// what a collision outline's colour says, first match wins
const KINDS = [
  ['#ff4d4d', 'knocks (hit)', (s) => s.hit && !s.bumper],
  ['#ff9ad5', 'bumper', (s) => s.bumper],
  ['#c58bff', 'launches', (s) => s.launch],
  ['#4dc3ff', 'slippery', (s) => s.slip],
  ['#7dff8a', 'conveyor belt', (s) => s.belt],
  ['#ffd84a', 'falls (drop)', (s) => s.move?.drop !== undefined],
  ['#ffa64d', 'moves', (s) => s.move],
  ['#9aa5a8', 'cannot stand', (s) => s.noStand],
  ['#e8f4ee', 'still', () => true],
];
const kindOf = (s) => KINDS.find(([, , test]) => test(s));

export class LevelsView {
  constructor(app) {
    this.app = app;
    this.state = {
      round: 0, seed: 1, difficulty: DIFFICULTY.EASY, noFall: 0, scenery: 1, mood: '', fog: 0,
      solids: 1, route: 1, checkpoints: 1, spawns: 0, kill: 0, ids: 0, perches: 1, grid: 0, crowd: 0,
    };
    this.tick = 0;
    this.pose = new Float64Array(12);
    this.selected = null;   // the picked solid, outlined
    this.picked = null;     // { kind: 'solid' | 'prop' | 'kettle', solid | prop | figure }
    this.driving = null;
    this.hazards = new Hazards(app.renderer, app.cues);
  }

  enter(saved) {
    Object.assign(this.state, saved);
    this.build(true);
    this.app.hint('Click a solid, prop or kettle to inspect it · F follows it · double-click aims there · drag / right-drag / wheel · WASD/QE fly');
  }

  leave() {
    this.stopDriving();
  }

  build(reframe = false) {
    const s = this.state, rules = { difficulty: s.difficulty, noFall: !!s.noFall };
    this.level = buildLevel(s.round, s.seed, rules);
    this.field = new Field(this.level);
    this.scenery = s.scenery ? buildScenery(this.level) : [];
    this.app.renderer.setScene(this.level, { mood: s.mood || this.level.mood, scenery: this.scenery });
    this.applyFog();
    this.hazards.reset(this.level);
    this.selected = this.picked = null;
    this.app.orbit.release();
    this.limit = (this.level.limit || 120) * TICK_RATE;
    this.tick = Math.min(this.tick, this.limit);
    if (this.driving) this.placeKettle(this.middleSpawn());
    this.makeCrowd();
    if (reframe) this.frameAll(true);
    this.buildPanel();
  }

  // the round's haze, or none: a whole course seen from afar is mostly fog
  applyFog() {
    const r = this.app.renderer, mood = MOODS[this.state.mood || this.level.mood] || r.mood;
    r.mood = this.state.fog ? mood : { ...mood, fog: 0.0004 };
  }

  // the whole round in view
  frameAll(now = false) {
    const b = courseBounds(this.level), race = this.level.kind === KIND.RACE;
    const at = [(b.minX + b.maxX) / 2, (b.minY + b.maxY) / 2, (b.minZ + b.maxZ) / 2];
    const span = Math.max(b.maxX - b.minX, b.maxZ - b.minZ);
    this.app.orbit.frame(at, span * (race ? 0.75 : 1.1), { yaw: race ? 0.9 : 0.5, pitch: race ? 0.55 : 0.75, now });
  }

  focusOn(x, y, z, dist = 18) { this.app.orbit.frame([x, y, z], dist); }

  buildPanel() {
    const { panel } = this.app, s = this.state, level = this.level;
    panel.clear();

    panel.section('Round');
    panel.select('Round', ROUND_INFO.map((info, i) => [i, `${i}  ${roundText(info.id, 'name')}`]), s.round, (v) => {
      s.round = Number(v); this.tick = 0; this.build(true); this.app.save();
    });
    const reseed = el('button', { text: 'Random', onclick: () => { s.seed = Math.floor(Math.random() * 1e6); this.build(); this.app.save(); } });
    panel.number('Seed', s.seed, (v) => { s.seed = v >>> 0; this.build(); this.app.save(); }, [reseed]);
    panel.select('Difficulty', [[0, 'Easy'], [1, 'Medium'], [2, 'Hard']], s.difficulty, (v) => { s.difficulty = Number(v); this.build(); this.app.save(); });
    panel.select('Light', [['', `as the round (${level.mood})`], ...Object.keys(MOODS).map((k) => [k, k])], s.mood, (v) => {
      s.mood = v; this.build(); this.app.save();
    });
    panel.checks([['noFall', 'Nobody falls off', s.noFall], ['scenery', 'Scenery', s.scenery], ['fog', 'Fog', s.fog]], (k, v) => {
      s[k] = v ? 1 : 0;
      if (k === 'fog') this.applyFog(); else this.build();
      this.app.save();
    });

    panel.section('Clock');
    this.clock = panel.range('Time (s)', { min: 0, max: this.limit / TICK_RATE, step: 0.05, value: this.tick / TICK_RATE }, (v) => {
      this.tick = v * TICK_RATE;
    });
    panel.buttons([['0', '⏮ Start'], ['-5', '−5 s'], ['5', '+5 s'], ['end', 'End ⏭']], (k) => {
      this.tick = k === 'end' ? this.limit : k === '0' ? 0 : Math.max(0, Math.min(this.limit, this.tick + Number(k) * TICK_RATE));
    });
    panel.note(`Moving parts are pure functions of the clock: scrub to any moment. Time limit ${level.limit || '-'} s at this difficulty.`);

    panel.section('Overlays');
    panel.checks(OVERLAYS.map(([k, text]) => [k, text, s[k]]), (k, v) => { s[k] = v ? 1 : 0; this.app.save(); });
    panel.legend(KINDS.map(([c, text]) => [c, text]));

    panel.section('Camera');
    const jumps = [['all', 'Whole round'], ['start', 'Start']];
    level.checkpoints.forEach((c, i) => { if (i && Number.isFinite(c.z)) jumps.push([`cp${i}`, `Checkpoint ${i}`]); });
    if (Number.isFinite(level.finishZ)) jumps.push(['finish', 'Finish']);
    panel.buttons(jumps, (k) => this.jump(k));

    panel.section('Kettles');
    panel.buttons([
      ['drive', this.driving ? 'Stop driving' : 'Drive a kettle'], ['here', 'Put it at the target'],
    ], (k) => {
      if (k === 'drive') { if (this.driving) this.stopDriving(); else this.startDriving(); this.buildPanel(); } else this.placeAtTarget();
    });
    panel.note('Driving: WASD as the camera faces, Space jumps, F blasts, R back to the last checkpoint. The clock runs while you drive.');
    panel.checks([['crowd', 'Kettles on every spawn', s.crowd]], (k, v) => { s.crowd = v ? 1 : 0; this.makeCrowd(); this.app.save(); });
    this.driveOut = panel.readout();

    panel.section('Selected');
    this.info = panel.readout();
    this.info.textContent = 'Click a solid, prop or kettle. F follows it.';

    panel.section('Round facts');
    const solids = level.solids, moving = solids.filter((x) => x.move).length;
    const facts = [
      `id        ${level.id}`, `kind      ${level.kind}${level.gentle ? ' (gentle)' : ''}`, `mood      ${level.mood}`,
      `solids    ${solids.length} (${moving} move, ${solids.filter((x) => x.hidden).length} hidden)`,
      `props     ${level.props.length} + ${this.scenery.length} scenery`,
      `spawns    ${level.spawns.length}`, `checkpts  ${level.checkpoints.length}`, `route     ${level.route.length} nodes`,
      `finish z  ${Number.isFinite(level.finishZ) ? level.finishZ.toFixed(1) : '-'}`,
      `burners   ${level.burners.length}`, `noFall    ${level.noFall}`,
    ];
    panel.readout().textContent = facts.join('\n');
    this.stats = panel.readout();
  }

  jump(k) {
    const level = this.level;
    this.app.orbit.release();
    if (k === 'all') return this.frameAll();
    if (k === 'start') {
      const [x, y, z] = level.spawns[0] || [0, 0, 0], last = level.spawns[level.spawns.length - 1] || [x, y, z];
      return this.focusOn((x + last[0]) / 2, y, (z + last[2]) / 2, 30);
    }
    if (k === 'finish') return this.focusOn(0, level.killY(level.finishZ) + 8, level.finishZ, 26);
    const cp = level.checkpoints[Number(k.slice(2))], spot = cp.spots[0], end = cp.spots[Math.min(7, cp.spots.length - 1)];
    this.focusOn((spot[0] + end[0]) / 2, spot[1], spot[2], 22);
  }

  makeCrowd() {
    this.crowd = [];
    if (!this.state.crowd) return;
    this.level.spawns.slice(0, 64).forEach(([x, y, z, yaw], i) => {
      const f = createFigure(i + 1, { body: i % ENAMELS.length, trim: (i + 5) % ENAMELS.length, hat: i % 8 });
      this.crowd.push({ f, src: { x, y, z, yaw: yaw || 0, vx: 0, vy: 0, vz: 0, mode: MODE.NORMAL, grounded: true } });
    });
  }

  startDriving() {
    this.app.orbit.release();
    this.driving = { body: createBody(), figure: createFigure(0, { body: 0, trim: 3, hat: 2 }), acc: 0, buttons: 0 };
    this.app.orbit.keysMove = false;
    this.placeKettle(this.middleSpawn());
    this.app.view.focus();
  }

  // the front row's middle
  middleSpawn() {
    const spawns = this.level.spawns, front = Math.max(...spawns.map((p) => p[2]));
    return spawns.filter((p) => p[2] > front - 0.5).reduce((a, b) => (Math.abs(b[0]) < Math.abs(a[0]) ? b : a), spawns[0]);
  }

  stopDriving() {
    this.driving = null;
    this.app.orbit.keysMove = true;
  }

  placeKettle(spot = [0, 0, 0, 0]) {
    const d = this.driving;
    if (!d) return;
    resetBody(d.body, spot[0], spot[1] + 0.05, spot[2], spot[3] || 0, 0);
    // the checkpoint you are past, as a round would have it
    const cps = this.level.checkpoints;
    for (let i = cps.length - 1; i >= 0; i--) if (spot[2] <= cps[i].z) { d.body.cp = i; break; }
    this.app.orbit.frame([spot[0], spot[1] + 1.4, spot[2]], 9);
  }

  placeAtTarget() {
    if (!this.driving) this.startDriving();
    const t = this.app.orbit.target, floor = this.field.floor(t[0], t[2], t[1] + 6, t[1] - 30, Math.round(this.tick));
    this.placeKettle([t[0], floor ? floor.y : t[1], t[2], this.app.orbit.yaw]);
    this.buildPanel();
  }

  key(code) {
    if (code === 'KeyF' && !this.driving) return this.follow();
    if (!this.driving) return;
    if (code === 'KeyR') {
      const b = this.driving.body, cp = this.level.checkpoints[b.cp];
      const spot = cp.spots[0];
      this.placeKettle([spot[0], spot[1], spot[2], cp.yaw]);
    }
  }

  // one physics tick of the driven kettle
  drive(tick) {
    const d = this.driving, keys = this.app.orbit.keys, o = this.app.orbit;
    const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const [fx, fz] = o.forward, [rx, rz] = o.right;
    const buttons = (keys.has('Space') ? BTN.JUMP : 0) | (keys.has('KeyF') ? BTN.BLAST : 0);
    const input = quantizeInput(fx * f + rx * r, fz * f + rz * r, buttons);
    step(d.body, input, Math.round(tick), this.field, 0);
  }

  update(dt) {
    const { app } = this, figures = [];
    if (app.playing) {
      if (this.driving) {
        // fixed physics steps, at the chosen speed
        const d = this.driving;
        d.acc += dt;
        while (d.acc >= DT) { d.acc -= DT; this.tick += 1; this.drive(this.tick); }
      } else {
        this.tick += dt * TICK_RATE;
      }
      if (this.tick > this.limit) this.tick = this.driving ? this.tick : 0;
    }
    this.clock?.set((Math.min(this.tick, this.limit) / TICK_RATE).toFixed(2));

    if (this.driving) {
      const { body: b, figure: f } = this.driving;
      const shown = b.mode !== MODE.RESPAWN && b.mode !== MODE.GONE;
      if (shown) {
        const event = animate(f, { ...b, grounded: !!b.grounded, slip: !!b.slip }, dt);
        if (event) app.cues.move(event, f, true);
        f.shown = true;
        figures.push(f);
        // the camera keeps the kettle in its sights
        const t = app.orbit.target, k = 1 - Math.exp(-dt * 8);
        t[0] += (b.x - t[0]) * k; t[1] += (b.y + 1.4 - t[1]) * k; t[2] += (b.z - t[2]) * k;
        this.shadow(f);
      }
      const modes = Object.fromEntries(Object.entries(MODE).map(([k, v]) => [v, k.toLowerCase()]));
      this.driveOut.textContent = `at     ${b.x.toFixed(2)} ${b.y.toFixed(2)} ${b.z.toFixed(2)}\nspeed  ${Math.hypot(b.vx, b.vz).toFixed(2)} m/s  vy ${b.vy.toFixed(2)}\n`
        + `mode   ${modes[b.mode]}${b.grounded ? ', grounded' : ''}${b.slip ? ', slipping' : ''}\nunder  ${b.support >= 0 ? `solid ${b.support}` : '-'}\n`
        + `charge ${b.charge}/${PHYS.chargeTicks}   checkpoint ${b.cp}`;
    } else if (this.driveOut) this.driveOut.textContent = 'Not driving.';

    for (const { f, src } of this.crowd) {
      animate(f, src, dt);
      f.shown = true;
      figures.push(f);
      this.shadow(f);
    }

    const camera = app.orbit.update(this.app.real);
    this.hazards.update(this.tick, dt, camera.eye);
    if (this.picked) this.describe(this.picked);
    if (this.stats) this.stats.textContent = `tick ${Math.round(this.tick)}   triangles ${app.renderer.stats.triangles.toLocaleString()}`;
    return { camera, figures, tick: this.tick };
  }

  shadow(f) {
    const floor = this.field.floor(f.x, f.z, f.y + 0.6, f.y - 14, Math.round(this.tick));
    if (!floor) return;
    const p = this.field.pose(floor.solid, Math.round(this.tick)), height = Math.max(0, f.y - floor.y);
    const strength = (this.app.renderer.shadow ? 0.38 : 0.6) / (1 + height * 0.18);
    this.app.renderer.blobs.add(f.x, floor.y, f.z, 0.72 / (1 + height * 0.05), p[1], p[4], p[7], strength);
  }

  poseOf(s) { return poseAt(s, this.tick, this.pose); }

  gone(s) {
    const drop = s.move?.drop;
    if (drop === undefined) return false;
    const fallen = this.tick * DT - drop;
    return fallen > 0 && 9 * fallen * fallen >= DROP_DEPTH;
  }

  // where a prop is now (riding its solid, if it has one) and how big: null while its solid has fallen away
  propAt(p) {
    const info = this.app.models.info[p.mesh], scale = p.scale ?? 1;
    let x = p.x, y = p.y, z = p.z;
    if (p.follow >= 0) {
      const host = this.level.solids[p.follow];
      if (this.gone(host)) return null;
      const h = poseAt(host, this.tick, new Float64Array(12));
      x = h[9] + h[0] * p.x + h[1] * p.y + h[2] * p.z;
      y = h[10] + h[3] * p.x + h[4] * p.y + h[5] * p.z;
      z = h[11] + h[6] * p.x + h[7] * p.y + h[8] * p.z;
    }
    const radius = 0.5 * Math.hypot(...[0, 1, 2].map((k) => info.max[k] - info.min[k])) * scale;
    return { at: [x, y + ((info.min[1] + info.max[1]) / 2) * scale, z], base: [x, y, z], radius };
  }

  get kettles() {
    const out = this.crowd.map(({ f }) => f);
    if (this.driving && this.driving.figure.shown) out.push(this.driving.figure);
    return out;
  }

  // the nearest solid, prop or kettle under a view point
  pick(ndc) {
    const ray = viewRay(this.app.renderer.view.inverse, ndc[0], ndc[1]);
    const solid = pickSolid(this.level.solids, (s) => poseAt(s, this.tick, new Float64Array(12)), ray, (s) => this.gone(s));
    let best = solid && { kind: 'solid', solid: solid.solid, t: solid.t, point: solid.point };
    // props and kettles by a sphere round each: a prop's a little tighter than its corners, so it doesn't steal
    // clicks meant for the deck it stands on
    const sphere = (c, r) => {
      const ox = ray.o[0] - c[0], oy = ray.o[1] - c[1], oz = ray.o[2] - c[2];
      const b = ox * ray.d[0] + oy * ray.d[1] + oz * ray.d[2], disc = b * b - (ox * ox + oy * oy + oz * oz - r * r);
      if (disc < 0) return Infinity;
      const t = -b - Math.sqrt(disc);
      return t > 0 ? t : Infinity;
    };
    for (const prop of this.level.props) {
      const p = this.propAt(prop);
      if (!p) continue;
      const t = sphere(p.at, p.radius * 0.6);
      if (t < (best?.t ?? Infinity)) best = { kind: 'prop', prop, t, point: p.at };
    }
    for (const figure of this.kettles) {
      const c = [figure.x, figure.y + 0.7 * figure.scale, figure.z], t = sphere(c, 0.65 * figure.scale);
      if (t < (best?.t ?? Infinity)) best = { kind: 'kettle', figure, t, point: c };
    }
    return best;
  }

  click(ndc) {
    const hit = this.pick(ndc);
    this.picked = hit;
    this.selected = hit?.kind === 'solid' ? hit.solid : null;
    if (!hit) this.info.textContent = 'Nothing there. Click a solid, prop or kettle.';
  }

  doubleClick(ndc) {
    const hit = this.pick(ndc);
    if (hit) this.app.orbit.frame(hit.point, Math.min(this.app.orbit.dist, 16));
  }

  // F: keep the picked thing in the middle of the view as it moves
  follow() {
    const hit = this.picked, orbit = this.app.orbit;
    if (!hit) { this.info.textContent = 'Click something first, then F follows it.'; return; }
    if (hit.kind === 'solid') {
      const s = hit.solid, p = new Float64Array(12);
      orbit.focus({ label: `solid ${s.i}`, at: () => (this.gone(s) ? null : [...poseAt(s, this.tick, p).subarray(9, 12)]) },
        Math.max(6, reach(s) * 2.6));
    } else if (hit.kind === 'prop') {
      const prop = hit.prop, size = this.propAt(prop)?.radius ?? 2;
      orbit.focus({ label: `prop ${prop.mesh}`, at: () => this.propAt(prop)?.at ?? null }, Math.max(4, size * 3));
    } else {
      const f = hit.figure;
      orbit.focus({ label: 'kettle', at: () => (this.kettles.includes(f) ? [f.x, f.y + 0.8 * f.scale, f.z] : null) }, 5 * f.scale);
    }
  }

  describe(hit) {
    if (hit.kind === 'solid') return this.describeSolid(hit.solid);
    const r = (v) => +v.toFixed(2);
    if (hit.kind === 'kettle') {
      const f = hit.figure;
      this.info.textContent = `kettle ${f.id}${this.driving?.figure === f ? ' (driven)' : ''}\nat     ${r(f.x)} ${r(f.y)} ${r(f.z)}\n`
        + `look   body ${f.look.body} trim ${f.look.trim} hat ${f.look.hat}`;
      return;
    }
    const p = hit.prop, now = this.propAt(p);
    const lines = [
      `prop ${p.mesh}  (L.prop)`,
      now ? `now at ${now.base.map(r).join(' ')}` : 'gone with its solid',
      `built  ${r(p.x)} ${r(p.y)} ${r(p.z)}  yaw ${r(p.yaw)}  scale ${r(p.scale ?? 1)}`,
      `tints  ${hex(p.tint ?? 0)} ${hex(p.tint2 ?? 0)}`,
      p.follow >= 0 ? `rides  solid ${p.follow} (its offsets are in that solid's frame)` : null,
      p.spin ? `spins  ${r(p.spin)}` : null,
      p.steam ? 'steam  vents' : null,
    ];
    this.info.textContent = lines.filter(Boolean).join('\n');
  }

  describeSolid(s) {
    const p = this.poseOf(s), r = (v) => (Math.abs(v) < 1e-9 ? 0 : +v.toFixed(3));
    const size = s.shape === SHAPE.BOX ? `${r(s.sx * 2)} x ${r(s.sy * 2)} x ${r(s.sz * 2)} (w h d)`
      : s.shape === SHAPE.CYL ? `radius ${r(s.sx)}, height ${r(s.sy * 2)}`
        : s.shape === SHAPE.BALL ? `radius ${r(s.sx)}`
          : `radius ${r(s.r0)}..${r(s.r1)}, angle ${r(s.a0)}..${r(s.a1)}, height ${r(s.sy * 2)}`;
    const flags = ['bumper', 'noStand', 'slip', 'hidden'].filter((k) => s[k]);
    if (s.belt) flags.push(`belt ${r(s.belt)}`);
    if (s.hit) flags.push(`hit ${r(s.hit)} up ${r(s.up)}`);
    if (s.launch) flags.push(`launch ${JSON.stringify(s.launch)}`);
    const riders = this.level.props.filter((x) => x.follow === s.i).map((x) => x.mesh);
    const top = p[4] > 0.5 ? r(p[10] + s.sy * p[4]) : '-';
    const lines = [
      `solid ${s.i}  ${SHAPES[s.shape]}  ${kindOf(s)[1]}`,
      `size   ${size}`,
      `now at ${r(p[9])} ${r(p[10])} ${r(p[11])}   top ${top}`,
      `built  ${r(s.x)} ${r(s.y)} ${r(s.z)}  yaw ${r(s.yaw)} pitch ${r(s.pitch)} roll ${r(s.roll)}`,
      s.off.some((v) => v) ? `offset ${s.off.map(r).join(' ')}` : null,
      `style  ${STYLES[s.style]}  colours ${hex(s.col)} ${hex(s.col2)}`,
      flags.length ? `flags  ${flags.join(', ')}` : null,
      s.move ? `move   ${JSON.stringify(s.move, (k, v) => (typeof v === 'number' ? r(v) : v))}` : null,
      s.perches ? `perch  ${JSON.stringify(s.perches)}` : null,
      riders.length ? `props  ${riders.join(', ')}` : null,
    ];
    this.info.textContent = lines.filter(Boolean).join('\n');
  }

  overlay(o) {
    const s = this.state, level = this.level, tick = this.tick;
    if (s.grid) { const t = this.app.orbit.target; o.grid(t[0], t[1], t[2], 10); }
    if (s.solids || s.ids || s.perches) {
      for (const solid of level.solids) {
        if (this.gone(solid)) continue;
        const p = this.poseOf(solid), chosen = solid === this.selected;
        if (s.solids || chosen) {
          o.solid(solid, p, {
            color: chosen ? '#ffffff' : kindOf(solid)[0], width: chosen ? 2.6 : 1, alpha: chosen ? 1 : 0.7, dash: solid.hidden ? [4, 3] : null,
          });
        }
        if (s.ids) o.text(p[9], p[10] + (solid.sy || solid.sx) + 0.3, p[11], String(solid.i), { color: kindOf(solid)[0], size: 10 });
        if (s.perches && solid.perches) {
          for (const [px, pz] of solid.perches) {
            const top = solid.sy;
            const w = [p[0] * px + p[1] * top + p[2] * pz + p[9], p[3] * px + p[4] * top + p[5] * pz + p[10], p[6] * px + p[7] * top + p[8] * pz + p[11]];
            o.dot(w[0], w[1] + 0.05, w[2], { color: '#ff9ad5', r: 4 });
          }
        }
      }
    }
    if (s.route && level.route.length) {
      const nodes = level.route;
      // each layer: its centres and how far either side the bots may run
      nodes.forEach((n, i) => {
        for (const x of n.xs) {
          o.line([x - n.w, n.y + 0.1, n.z], [x + n.w, n.y + 0.1, n.z], { color: '#4dffd2', width: 2.5, alpha: 0.9 });
          o.dot(x, n.y + 0.1, n.z, { color: '#4dffd2', r: 3.5 });
        }
        if (i) {
          const a = nodes[i - 1];
          o.line([a.xs[0], a.y + 0.1, a.z], [n.xs[0], n.y + 0.1, n.z], { color: '#4dffd2', width: 1, alpha: 0.6, dash: [5, 4] });
        }
      });
    }
    if (s.checkpoints) {
      level.checkpoints.forEach((c, i) => {
        for (const [x, y, z] of c.spots) o.dot(x, y, z, { color: '#ffd84a', r: 2.5 });
        const [x0, y0, z0] = c.spots[0], [x1] = c.spots[Math.min(7, c.spots.length - 1)];
        o.text((x0 + x1) / 2, y0 + 1.2, z0, i ? `checkpoint ${i}` : 'start', { color: '#ffd84a' });
        if (Number.isFinite(c.z)) {
          o.line([x0 - 4, y0 + 0.05, c.z], [x1 + 4, y0 + 0.05, c.z], { color: '#ffd84a', width: 1.5, dash: [8, 5] });
          o.text(x1 + 4, y0 + 0.4, c.z, `past z ${c.z.toFixed(1)}`, { color: '#ffd84a', size: 10, align: 'left' });
        }
      });
      if (Number.isFinite(level.finishZ)) o.text(0, level.killY(level.finishZ) + 8 + 4.5, level.finishZ, 'FINISH', { color: '#ffffff', size: 13 });
    }
    if (s.spawns) {
      for (const [x, y, z, yaw = 0] of level.spawns) {
        o.dot(x, y, z, { color: '#c58bff', r: 2.5 });
        o.line([x, y, z], [x - Math.sin(yaw) * 0.8, y, z - Math.cos(yaw) * 0.8], { color: '#c58bff', width: 1.2 });
      }
    }
    if (s.kill) {
      const b = courseBounds(level), xs = [b.minX - 4, b.maxX + 4];
      if (level.route.length) {
        const zs = [];
        for (let z = b.maxZ + 10; z >= b.minZ - 10; z -= 2) zs.push(z);
        for (const x of xs) o.path(zs.map((z) => [x, level.killY(z), z]), { color: '#ff4d4d', width: 1.5, dash: [3, 4] });
        o.text(xs[1], level.killY(b.maxZ), b.maxZ, 'kill plane', { color: '#ff4d4d', align: 'left' });
      } else {
        o.path([[xs[0], -9, b.minZ], [xs[1], -9, b.minZ], [xs[1], -9, b.maxZ], [xs[0], -9, b.maxZ]], { color: '#ff4d4d', width: 1.5, dash: [3, 4], closed: true });
        o.text(xs[1], -9, b.maxZ, 'kill plane y -9', { color: '#ff4d4d', align: 'left' });
      }
    }
    if (this.picked?.kind === 'prop') {
      const p = this.propAt(this.picked.prop);
      if (p) {
        o.circle(p.at[0], p.base[1], p.at[2], p.radius * 0.6, { color: '#ffffff', width: 2 });
        o.text(p.at[0], p.at[1] + p.radius * 0.6, p.at[2], this.picked.prop.mesh, { color: '#ffffff' });
      }
    } else if (this.picked?.kind === 'kettle') {
      const f = this.picked.figure;
      o.capsule(f.x, f.y, f.z, PHYS.radius * f.scale, PHYS.height * f.scale, { color: '#ffffff', width: 2 });
    }
    if (this.driving) {
      const b = this.driving.body;
      if (b.mode !== MODE.RESPAWN) o.capsule(b.x, b.y, b.z, PHYS.radius, PHYS.height, { color: '#ffffff', width: 1, alpha: 0.5 });
    }
  }
}

