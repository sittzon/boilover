// Particles, contact shadows, beams and name tags: the see-through pass.
import { Batch, linear } from './gl.js';

export const PUFF = 0, SPARK = 1, CONFETTI = 2, RING = 3;
const MAX = 2000;
const CONFETTI_COLORS = [0xe2553f, 0x1f8a8c, 0xf2c14e, 0x2c5bb0, 0x9fd8bf, 0xf4f8f2].map(linear);
const STEAM = [0.95, 0.96, 0.98];
const rand = (a, b) => a + (b - a) * Math.random();

export class Particles {
  constructor(gl) {
    // x y z vx vy vz age life size grow r g b a kind rot spin gravity drag
    this.p = Array.from({ length: MAX }, () => new Float32Array(19));
    this.alive = 0;
    this.limit = MAX;
    this.batch = new Batch(gl, null, 3, 256);
  }

  spawn(kind, x, y, z, vx, vy, vz, life, size, color, { alpha = 1, grow = 0, gravity = 0, drag = 0, spin = 0 } = {}) {
    if (this.alive >= this.limit) return;
    const p = this.p[this.alive++];
    p[0] = x; p[1] = y; p[2] = z; p[3] = vx; p[4] = vy; p[5] = vz; p[6] = 0; p[7] = life; p[8] = size; p[9] = grow;
    p[10] = color[0]; p[11] = color[1]; p[12] = color[2]; p[13] = alpha;
    p[14] = kind; p[15] = rand(0, 6.28); p[16] = spin; p[17] = gravity; p[18] = drag;
  }

  clear() { this.alive = 0; }

  steam(x, y, z, vx = 0, vy = 2, vz = 0, n = 3, size = 0.3) {
    for (let i = 0; i < n; i++) {
      this.spawn(PUFF, x + rand(-0.15, 0.15), y + rand(-0.1, 0.1), z + rand(-0.15, 0.15),
        vx + rand(-0.7, 0.7), vy + rand(-0.4, 0.8), vz + rand(-0.7, 0.7), rand(0.45, 0.95), size * rand(0.7, 1.2), STEAM,
        { alpha: 0.5, grow: size * 1.8, drag: 2.2, gravity: -1.2, spin: rand(-1, 1) });
    }
  }

  dust(x, y, z, n = 5) {
    for (let i = 0; i < n; i++) {
      const a = rand(0, 6.28), v = rand(1.2, 3);
      this.spawn(PUFF, x, y + 0.15, z, Math.cos(a) * v, rand(0.3, 1), Math.sin(a) * v, rand(0.3, 0.55), 0.16, [0.95, 0.88, 0.75],
        { alpha: 0.4, grow: 0.5, drag: 3 });
    }
  }

  sparks(x, y, z, n = 10, color = [3, 1.4, 0.4], speed = 6) {
    for (let i = 0; i < n; i++) {
      this.spawn(SPARK, x, y, z, rand(-speed, speed), rand(0.5, speed), rand(-speed, speed), rand(0.25, 0.6), rand(0.12, 0.28), color,
        { gravity: 9, drag: 1.5 });
    }
  }

  ring(x, y, z, color = [1.2, 1.2, 1.2], size = 0.4, grow = 4) {
    this.spawn(RING, x, y + 0.08, z, 0, 0, 0, 0.45, size, color, { grow });
  }

  confetti(x, y, z, n = 40, spread = 5) {
    for (let i = 0; i < n; i++) {
      this.spawn(CONFETTI, x, y, z, rand(-spread, spread), rand(3, 10), rand(-spread, spread), rand(1.6, 3.2), rand(0.1, 0.2),
        CONFETTI_COLORS[i % CONFETTI_COLORS.length], { gravity: 6, drag: 1.1, spin: rand(-8, 8) });
    }
  }

  update(dt) {
    const { batch } = this;
    batch.clear();
    for (let i = this.alive - 1; i >= 0; i--) {
      const p = this.p[i];
      p[6] += dt;
      if (p[6] >= p[7]) {
        const last = --this.alive;
        this.p[i] = this.p[last];
        this.p[last] = p;
        continue;
      }
      const keep = Math.max(0, 1 - p[18] * dt);
      p[3] *= keep; p[4] = p[4] * keep - p[17] * dt; p[5] *= keep;
      p[0] += p[3] * dt; p[1] += p[4] * dt; p[2] += p[5] * dt;
      p[8] += p[9] * dt; p[15] += p[16] * dt;
    }
    for (let i = 0; i < this.alive; i++) {
      const p = this.p[i], o = batch.next(), d = batch.data, age = p[6] / p[7];
      d[o] = p[0]; d[o + 1] = p[1]; d[o + 2] = p[2]; d[o + 3] = p[8];
      d[o + 4] = p[10]; d[o + 5] = p[11]; d[o + 6] = p[12]; d[o + 7] = p[13] * Math.min(1, (1 - age) * 2.5);
      d[o + 8] = p[14]; d[o + 9] = p[15]; d[o + 10] = age; d[o + 11] = 0;
    }
    batch.upload();
  }
}

export class Blobs {
  constructor(gl) { this.batch = new Batch(gl, null, 2, 64); }

  add(x, y, z, radius, nx, ny, nz, strength) {
    const o = this.batch.next(), d = this.batch.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = radius;
    d[o + 4] = nx; d[o + 5] = ny; d[o + 6] = nz; d[o + 7] = strength;
  }
}

export class Beams {
  constructor(gl) { this.batch = new Batch(gl, null, 3, 16); }

  add(x, y, z, radius, height, color, strength, bolt = false) {
    const o = this.batch.next(), d = this.batch.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = radius;
    d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = strength;
    d[o + 8] = height; d[o + 9] = bolt ? 1 : 0; d[o + 10] = 0; d[o + 11] = 0;
  }
}

const CELL_W = 256, CELL_H = 64;

export class Labels {
  constructor(gl) {
    this.gl = gl;
    this.batch = new Batch(gl, null, 2, 64);
    this.canvas = document.createElement('canvas');
    this.canvas.width = CELL_W * 4;
    this.canvas.height = CELL_H * 16;
    this.g = this.canvas.getContext('2d');
    this.texture = gl.createTexture();
    this.names = new Map();
  }

  // names: id -> text
  setNames(names) {
    let same = names.size === this.names.size;
    for (const [id, text] of names) if (this.names.get(id) !== text) same = false;
    if (same) return;
    this.names = new Map(names);
    const { g, gl } = this;
    g.clearRect(0, 0, this.canvas.width, this.canvas.height);
    g.font = "800 30px ui-rounded, 'Arial Rounded MT Bold', system-ui, sans-serif";
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 8;
    g.lineJoin = 'round';
    g.strokeStyle = '#000';
    g.fillStyle = '#fff';
    for (const [id, text] of names) {
      const x = (id % 4) * CELL_W + CELL_W / 2, y = Math.floor(id / 4) * CELL_H + CELL_H / 2;
      g.strokeText(text, x, y, CELL_W - 12);
      g.fillText(text, x, y, CELL_W - 12);
    }
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }

  add(id, x, y, z, color, alpha) {
    if (!this.names.has(id)) return;
    const o = this.batch.next(), d = this.batch.data;
    d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = id;
    d[o + 4] = color[0]; d[o + 5] = color[1]; d[o + 6] = color[2]; d[o + 7] = alpha;
  }
}
