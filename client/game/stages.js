// The scenes outside play: the title and locker stage, the lobby crowd and the podium. Pure decoration.
import { LevelBuilder, STYLE, COL, around } from '../../shared/levels/builder.js';
import { MODE } from '../../shared/config.js';
import { botIdentity } from '../../shared/looks.js';
import { mulberry32, smoothstep, TAU } from '../../engine/core/math.js';
import { createFigure, animate, startEmote, EMOTE } from '../anim/figure.js';

export const STAGE = { TITLE: 'title', LOCKER: 'locker', LOBBY: 'lobby', PODIUM: 'podium' };
const STEPS = [[0, 2.2], [-3, 1.3], [3, 0.8]];
// a small lobby stands beside you, first on the side away from the panel
const BESIDE = [[1.75, -0.9], [-1.75, -0.9], [2.7, -1.9], [-2.7, -1.9], [0.95, -2.6], [-0.95, -2.6]];

function buildStage(podium) {
  const L = new LevelBuilder({ id: 'stage', name: '', kind: 'stage', mood: 'title' }, podium ? 11 : 7);
  L.disc(0, 0, 0, 12, { h: 1.6, col: COL.teal, col2: COL.brass });
  L.disc(0, 0.22, -3, 7, { h: 0.5, col: COL.deep, col2: COL.copper });
  L.prop('island_b', 0, -2, 0, { scale: 1.6 });
  for (const [x, z, a] of around(10, 11.1, 0.31)) {
    if (z > 5) continue;   // out of the camera's way
    L.prop(x * z > 0 ? 'lamp' : 'topiary', x, 0, z, { yaw: -a + Math.PI / 2, scale: 1.15 });
  }
  if (podium) {
    STEPS.forEach(([x, h], i) => {
      L.box(x, h, -1.5, 2.8, 2.8, { h, style: i ? STYLE.ENAMEL : STYLE.BRASS, col: [COL.brass, COL.porcelain, COL.copper][i] });
    });
    L.prop('whistle', 0, 0.22, -5.4, { scale: 1.5, spin: 0.25 });
  } else {
    L.disc(0, 0.5, 0, 1.45, { h: 0.6, col: COL.brass, col2: COL.copper });
    L.prop('kettle_house', -10.5, -0.6, -11.5, { scale: 0.62, yaw: -0.7 });
    L.prop('cup_tower', 8.5, -0.6, -11, { scale: 0.45 });
    L.prop('mug', -1, -0.6, -15, { scale: 0.6, yaw: 1 });
    for (const [x, z] of [[-10.5, -11.5], [8.5, -11], [-1, -15]]) L.prop('island', x, -1, z, { scale: 0.45, yaw: x });
  }
  return L.build();
}

const idle = (x, y, z, yaw) => ({ x, y, z, yaw, vx: 0, vy: 0, vz: 0, mode: MODE.NORMAL, grounded: true, cheer: false });

export class Stage {
  constructor(renderer) {
    this.renderer = renderer;
    this.kind = null;
    this.rng = mulberry32(21);
    this.extras = Array.from({ length: 22 }, (_, i) => {
      const { look } = botIdentity(i + 5, this.rng);
      return { figure: createFigure(i + 1, look), src: idle(0, 0, 0, 0) };
    });
    this.hero = { figure: createFigure(0, { body: 0, trim: 3, hat: 0 }), src: idle(0, 0.5, 0, Math.PI) };
    this.winners = [];
    this.house = 0;       // bots in the lobby's show
    this.figures = [];
    this.camera = { eye: [0, 3, 8], at: [0, 1, 0], fov: 0.72 };
  }

  // people: [look] for a lobby or podium; look: the player's own
  show(kind, { look = null, people = [] } = {}) {
    if (look) this.hero.figure.look = look;
    const podium = kind === STAGE.PODIUM;
    if (this.kind === null || podium !== (this.kind === STAGE.PODIUM)) this.renderer.setScene(buildStage(podium));
    if (this.kind !== kind && !podium) startEmote(this.hero.figure, EMOTE.WAVE);   // says hello
    this.kind = kind;
    this.people = people;
    this.house = 0;
    if (podium) {
      this.winners = STEPS.slice(0, Math.min(3, people.length)).map(([x, h], i) => ({
        figure: createFigure(40 + i, people[i]), src: idle(x, h, -1.5, Math.PI),
      }));
    }
  }

  clear() { this.kind = null; }

  update(time, dt, aspect) {
    const { kind, figures } = this;
    figures.length = 0;
    const podium = kind === STAGE.PODIUM, lobby = kind === STAGE.LOBBY;
    if (podium) this.updatePodium(time, dt);
    else {
      const { figure, src } = this.hero;
      src.yaw = Math.PI + Math.sin(time * 0.5) * (kind === STAGE.LOCKER ? 0.9 : 0.3);
      if (figure.emote < 0 && Math.sin(time * 0.9) > 0.998) startEmote(figure, Math.floor(this.rng() * 4));
      animate(figure, src, dt);
      figure.shown = true;
      figure.scale = 1.45;
      figures.push(figure);
    }
    if (kind !== STAGE.LOCKER) this.updateCrowd(time, dt, podium, lobby);
    return this.frameCamera(time, aspect);
  }

  updatePodium(time, dt) {
    this.winners.forEach(({ figure, src }, i) => {
      const hop = Math.max(0, Math.sin(time * (i ? 3.1 : 4.6) + i));
      src.y = STEPS[i][1] + hop * (i ? 0.35 : 0.85);
      src.grounded = hop === 0;
      src.cheer = true;
      if (i === 0 && figure.emote < 0 && this.rng() < dt * 0.7) startEmote(figure, this.rng() < 0.5 ? 3 : 2);
      animate(figure, src, dt);
      figure.shown = true;
      figure.scale = 1.3;
      this.figures.push(figure);
    });
    const { particles } = this.renderer;
    if (this.rng() < dt * 7) particles.confetti((this.rng() - 0.5) * 10, 6, -2 + (this.rng() - 0.5) * 5, 16, 3);
    if (this.rng() < dt * 5) particles.steam(0, 6, -5.4, 0, 3, 0, 2, 0.35);
  }

  updateCrowd(time, dt, podium, lobby) {
    // a lobby shows who will be in the show, as far as they fit
    const n = lobby ? Math.min(this.extras.length, this.people.length + this.house) : this.extras.length;
    for (let i = 0; i < n; i++) {
      const { figure, src } = this.extras[i];
      if (lobby && this.people[i]) figure.look = this.people[i];
      src.cheer = podium && i % 3 !== 0;
      if (podium || lobby) {
        // a back row of onlookers
        const a = Math.PI * (1.08 + (0.84 * i) / Math.max(1, n - 1)), r = podium ? 8.2 + (i % 2) : 4.4 + (i % 3) * 1.4;
        src.x = Math.cos(a) * r; src.z = Math.sin(a) * r;
        if (lobby && n <= BESIDE.length) [src.x, src.z] = BESIDE[i];
        const hop = Math.max(0, Math.sin(time * (podium ? 6 : 2.4) + i * 2.1) - (podium ? 0 : 0.8));
        src.y = 0.22 + hop * 0.5; src.grounded = hop === 0; src.vx = src.vz = 0;
        src.yaw = Math.atan2(src.x, src.z - 2);
      } else {
        // a lap of the island, strung out
        const speed = 3.6, r = 8.7 + (i % 3) * 0.75, a = (time * speed) / r + (i / n) * TAU * 1.0 + (i % 3);
        src.x = Math.cos(a) * r; src.z = Math.sin(a) * r - 1.2;
        src.vx = -Math.sin(a) * speed; src.vz = Math.cos(a) * speed;
        src.y = src.z > -8.5 && Math.abs(src.x) < 6.9 && src.x * src.x + (src.z + 3) ** 2 < 49 ? 0.22 : 0;
        src.grounded = true;
        src.yaw = Math.atan2(-src.vx, -src.vz);
      }
      animate(figure, src, dt);
      // keep the space between the camera and the hero clear
      figure.shown = podium || lobby || !(src.z > 4 && Math.abs(src.x) < 8);
      figure.scale = 1;
      this.figures.push(figure);
    }
  }

  frameCamera(time, aspect) {
    const { camera, kind } = this, { eye, at } = camera, wide = smoothstep(0.9, 1.5, aspect), sway = Math.sin(time * 0.2);
    camera.fov = 0.72;
    if (kind === STAGE.PODIUM) {
      eye.splice(0, 3, sway * 2.5, 4.6, 12);
      at.splice(0, 3, 0, 2.1, -1.8);
    } else if (kind === STAGE.LOCKER) {
      eye.splice(0, 3, sway * 0.3, 2.3, 6.4);
      at.splice(0, 3, -1.45 * wide, 1.45 - 0.9 * (1 - wide), 0);
    } else {
      // the hero sits right of the menu when there is room, above it when there is not
      eye.splice(0, 3, sway * 0.6 - 0.4 * wide, 2.9, 8.4);
      at.splice(0, 3, -1.9 * wide, 1.5 - 1.1 * (1 - wide), 0);
    }
    return camera;
  }
}
