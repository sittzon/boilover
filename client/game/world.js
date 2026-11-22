// A room on screen: figures from the session, their effects, shadows and name tags, and which camera has the view.
import { MODE, STATUS, PHASE, E } from '../../shared/config.js';
import { playerName } from '../i18n/index.js';
import { createFigure, animate, startEmote } from '../anim/figure.js';
import { CameraRig, DEFAULT_PITCH } from './camera.js';
import { Cues } from './cues.js';
import { Hazards } from './hazards.js';

const SHADOW_RANGE = 45;
const SIGHT_WIDTH = 1.05;   // how near the line of sight counts as in the way
const SEE_THROUGH = 0.8;
const TAG_RANGE = 12;
const TAG_BOTS = 5;     // house kettles tagged at once; people always are
const TAG_MINE = [1, 0.78, 0.3], TAG_PERSON = [0.62, 0.93, 0.8], TAG_BOT = [1, 1, 1];

export class World {
  // on: { event(event) } for the interface
  constructor({ renderer, audio, input, settings, haptic, on }) {
    Object.assign(this, { renderer, audio, input, settings, on });
    this.rig = new CameraRig();
    this.cues = new Cues(renderer.particles, audio, this.rig, haptic);
    this.hazards = new Hazards(renderer, this.cues);
    this.figures = new Map();
    this.drawList = [];
    this.mine = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, mode: 0, grounded: false, slip: false, charge: 0 };
    this.watched = -1;
    this.lastFrame = null;
    this.tagged = [];
    this.countdown = 4;
  }

  setRound(round) {
    this.renderer.setScene(round.level);
    this.hazards.reset(round.level);
    this.figures.clear();
    this.rig.reset();
    this.watched = -1;
    this.lastFrame = null;
    this.countdown = 4;
    this.aimed = false;
    this.input.pitch = DEFAULT_PITCH;
  }

  setRoster(roster) {
    const names = new Map();
    for (const p of roster.players.values()) names.set(p.id, playerName(p));
    this.renderer.labels.setNames(names);
    for (const f of this.figures.values()) f.look = roster.players.get(f.id)?.look || f.look;
  }

  figure(id, roster) {
    let f = this.figures.get(id);
    if (!f) {
      f = createFigure(id, roster.players.get(id)?.look || { body: id % 16, trim: 2, hat: 0 });
      this.figures.set(id, f);
    }
    return f;
  }

  // the camera follows the next (or previous) kettle still playing
  watchNext(session, direction = 1) {
    const ids = [];
    for (const p of session.latest?.players.values() || []) {
      if (p.status === STATUS.PLAYING && p.id !== session.id) ids.push(p.id);
    }
    if (!ids.length) { this.watched = -1; return; }
    ids.sort((a, b) => a - b);
    const at = ids.indexOf(this.watched);
    this.watched = at < 0 ? this.leader(session, ids) : ids[(at + direction + ids.length) % ids.length];
  }

  leader(session, ids) {
    const players = session.latest.players;
    // people first, then whoever is furthest down the course
    const score = (id) => (session.roster.players.get(id)?.bot === false ? 1e4 : 0) - players.get(id).z;
    return ids.reduce((best, id) => (score(id) > score(best) ? id : best));
  }

  update(session, tick, dt, time) {
    const { round, me, latest } = session;
    if (!round || !latest) return null;
    for (const f of this.figures.values()) f.shown = false;

    const drawn = session.others(tick, dt);
    for (const d of drawn.values()) {
      if (!d.shown) continue;
      const f = this.figure(d.id, session.roster), event = animate(f, d, dt);
      f.shown = true;
      if (event && (f.x - this.rig.camera.at[0]) ** 2 + (f.z - this.rig.camera.at[2]) ** 2 < 900) this.cues.move(event, f, false);
    }

    const body = me.body, active = me.active && body.mode !== MODE.GONE;
    const alive = active && body.mode !== MODE.RESPAWN;
    const mine = this.mine;
    if (active) {
      const p = me.position();
      mine.x = p.x; mine.y = p.y; mine.z = p.z; mine.yaw = p.yaw;
      mine.vx = body.vx; mine.vy = body.vy; mine.vz = body.vz;
      mine.mode = body.mode; mine.grounded = !!body.grounded; mine.slip = !!body.slip; mine.charge = body.charge;
      if (!this.aimed) {   // start facing the way the kettle does
        this.input.yaw = body.yaw;
        this.aimed = true;
      }
      if (alive) {
        const f = this.figure(session.id, session.roster), event = animate(f, mine, dt);
        f.shown = true;
        if (event) this.cues.move(event, f, true);
        this.cues.running(f, dt, true);
      }
    }

    this.playEvents(session);
    this.playCountdown(tick, session.phase);
    const camera = this.chooseCamera(session, tick, dt, time, active, alive);
    this.hazards.update(tick, dt, camera.eye);
    this.decorate(session, tick, dt, camera);
    this.clearSight(session, dt, camera);
    this.audio.setListener(camera.at[0], camera.at[1], camera.at[2], this.input.yaw);

    this.drawList.length = 0;
    for (const f of this.figures.values()) if (f.shown) this.drawList.push(f);
    return { camera, figures: this.drawList, speed: this.rig.kick };
  }

  playEvents(session) {
    let event;
    while ((event = session.nextEvent())) {
      const f = this.figures.get(event.a), mine = event.a === session.id;
      if (event.type === E.QUALIFY && f) this.cues.qualified(f, mine);
      else if (event.type === E.OUT && f) this.cues.eliminated(f, mine);
      else if (event.type === E.BASH) {
        const hit = this.figures.get(event.b);
        if (hit) this.renderer.particles.ring(hit.x, hit.y + 0.6, hit.z, [2.2, 1.2, 0.4], 0.3, 4);
        if (mine) { this.rig.shake = 0.8; this.audio.bash(); }
      } else if (event.type === E.EMOTE && f) {
        startEmote(f, event.b);
        this.cues.emote(f, event.b, mine);
      }
      this.on.event?.(event);
    }
  }

  playCountdown(tick, phase) {
    if (phase !== PHASE.ROUND || tick < -190) return;
    const n = tick < 0 ? Math.ceil(-tick / 60) : 0;
    if (n >= this.countdown) return;
    this.countdown = n;
    if (n > 0 || tick < 90) this.audio.count(n);
  }

  chooseCamera(session, tick, dt, time, active, alive) {
    const { rig, input, settings, mine } = this, { round, phase } = session;
    const assist = settings.cameraAssist === 'on'
      || (settings.cameraAssist === 'auto' && (input.isTouch || input.device === 'pad' || !input.locked));
    let camera;
    if (active && phase === PHASE.ROUND) {
      this.watched = -1;
      // while respawning the view waits where the fall began
      camera = alive ? rig.chase(mine, input, round.field, tick, dt, { assist, blast: mine.mode === MODE.BLAST }) : rig.camera;
    } else {
      let f = this.figures.get(this.watched);
      if (phase === PHASE.ROUND && (!f?.shown || session.latest.players.get(this.watched)?.status !== STATUS.PLAYING)) {
        this.watchNext(session);
        f = this.figures.get(this.watched);
      }
      if (f?.shown && phase === PHASE.ROUND) {
        const d = session.remotes.drawn.get(f.id) || mine;
        camera = rig.chase(d, input, round.field, tick, dt, { assist: true });
      } else {
        camera = rig.overview(round.level, time);
      }
    }
    return phase === PHASE.ROUND ? rig.intro(round.level, tick, camera) : camera;
  }

  // whoever stands between the camera and the kettle it follows turns see-through
  clearSight(session, dt, camera) {
    const subjectId = session.me.active ? session.id : this.watched, subject = this.figures.get(subjectId);
    const [ex, ey, ez] = camera.eye, ease = 1 - Math.exp(-dt * 12);
    const sx = subject ? subject.x - ex : 0, sy = subject ? subject.y + 0.7 - ey : 0, sz = subject ? subject.z - ez : 0;
    const length2 = sx * sx + sy * sy + sz * sz;
    for (const f of this.figures.values()) {
      let want = 0;
      if (subject?.shown && f.id !== subjectId && length2 > 1) {
        const fx = f.x - ex, fy = f.y + 0.75 - ey, fz = f.z - ez;
        const t = (fx * sx + fy * sy + fz * sz) / length2;
        if (t > -0.1 && t < 0.93) {
          const dx = fx - sx * t, dy = fy - sy * t, dz = fz - sz * t;
          if (dx * dx + dy * dy * 0.7 + dz * dz < SIGHT_WIDTH * SIGHT_WIDTH) want = SEE_THROUGH;
        }
      }
      f.fade += (want - f.fade) * ease;
      if (f.fade < 0.01) f.fade = 0;
    }
  }

  decorate(session, tick, dt, camera) {
    const { renderer, tagged } = this, { field } = session.round, [ex, , ez] = camera.eye, at = Math.round(tick);
    tagged.length = 0;
    for (const f of this.figures.values()) {
      if (!f.shown) continue;
      const dx = f.x - ex, dz = f.z - ez, d2 = dx * dx + dz * dz;
      if (d2 > SHADOW_RANGE * SHADOW_RANGE) continue;
      const floor = field.floor(f.x, f.z, f.y + 0.6, f.y - 14, at);
      if (floor) {
        const p = field.pose(floor.solid, at), height = Math.max(0, f.y - floor.y);
        const strength = (renderer.shadow ? 0.38 : 0.6) / (1 + height * 0.18);
        renderer.blobs.add(f.x, floor.y, f.z, 0.72 / (1 + height * 0.05), p[1], p[4], p[7], strength);
      }
      if (f.id !== session.id) {
        this.cues.running(f, dt * Math.max(0, 1 - d2 / 900), false);
        const person = session.roster.players.get(f.id)?.bot === false;
        if (d2 < TAG_RANGE * TAG_RANGE || person || f.id === this.watched) tagged.push({ f, d2, person });
      }
    }
    if (!this.settings.names) return;
    tagged.sort((a, b) => b.person - a.person || a.d2 - b.d2);
    const people = tagged.reduce((count, t) => count + (t.person ? 1 : 0), 0);
    const n = Math.min(tagged.length, people + TAG_BOTS, renderer.q.labels);
    for (let i = n - 1; i >= 0; i--) {
      const { f, d2, person } = tagged[i];
      const alpha = person || f.id === this.watched ? 1 : Math.min(1, (TAG_RANGE - Math.sqrt(d2)) / 5) * 0.85;
      const color = f.id === this.watched ? TAG_MINE : person ? TAG_PERSON : TAG_BOT;
      renderer.labels.add(f.id, f.x, f.y + (f.look.hat ? 1.85 : 1.55), f.z, color, alpha);
    }
  }
}
