// Lines and labels drawn over the 3D view: collision shapes, routes, markers. Projected with the renderer's own
// matrices, clipped at the near plane. Also the ray a click makes, and which solid it hits.
import { SHAPE, surface, reach } from '../../shared/shapes.js';
import { toWorld } from '../../shared/motion.js';

const NEAR_W = 0.3;
const P = [0, 0, 0];

export class Overlay {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.m = null;
  }

  begin(viewProj) {
    const { canvas, ctx } = this, dpr = devicePixelRatio || 1;
    const w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.w = canvas.clientWidth;
    this.h = canvas.clientHeight;
    this.m = viewProj;
  }

  clip(x, y, z) {
    const m = this.m;
    return [
      m[0] * x + m[4] * y + m[8] * z + m[12],
      m[1] * x + m[5] * y + m[9] * z + m[13],
      m[3] * x + m[7] * y + m[11] * z + m[15],
    ];
  }

  screen([cx, cy, cw]) { return [(cx / cw * 0.5 + 0.5) * this.w, (0.5 - cy / cw * 0.5) * this.h]; }

  // a world point on screen, or null behind the camera
  project(x, y, z) {
    const c = this.clip(x, y, z);
    return c[2] > NEAR_W ? this.screen(c) : null;
  }

  // points: [[x, y, z]]; style: { color, width, dash, alpha }
  path(points, { color = '#fff', width = 1.5, dash = null, alpha = 1, closed = false } = {}) {
    const { ctx } = this;
    ctx.beginPath();
    const n = points.length, segs = closed ? n : n - 1;
    let pen = false;
    for (let i = 0; i < segs; i++) {
      let a = this.clip(...points[i]), b = this.clip(...points[(i + 1) % n]);
      if (a[2] <= NEAR_W && b[2] <= NEAR_W) { pen = false; continue; }
      const cut = (p, q) => {
        const t = (NEAR_W - p[2]) / (q[2] - p[2]);
        return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, NEAR_W];
      };
      let broken = false;
      if (a[2] <= NEAR_W) { a = cut(a, b); broken = true; }
      if (b[2] <= NEAR_W) b = cut(b, a);
      const sa = this.screen(a), sb = this.screen(b);
      if (!pen || broken) ctx.moveTo(sa[0], sa[1]);
      ctx.lineTo(sb[0], sb[1]);
      pen = b[2] > NEAR_W;
    }
    ctx.globalAlpha = alpha;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.setLineDash(dash || []);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  line(a, b, style) { this.path([a, b], style); }

  dot(x, y, z, { color = '#fff', r = 3, alpha = 1 } = {}) {
    const s = this.project(x, y, z);
    if (!s) return;
    const { ctx } = this;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(s[0], s[1], r, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  text(x, y, z, str, { color = '#fff', size = 11, align = 'center', dy = 0 } = {}) {
    const s = this.project(x, y, z);
    if (!s) return;
    const { ctx } = this;
    ctx.font = `600 ${size}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = align;
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.75)';
    ctx.setLineDash([]);
    ctx.strokeText(str, s[0], s[1] + dy);
    ctx.fillStyle = color;
    ctx.fillText(str, s[0], s[1] + dy);
  }

  circle(cx, y, cz, r, style, n = 40) {
    const pts = [];
    for (let i = 0; i < n; i++) pts.push([cx + Math.cos((i / n) * Math.PI * 2) * r, y, cz + Math.sin((i / n) * Math.PI * 2) * r]);
    this.path(pts, { ...style, closed: true });
  }

  // a line of text pinned to the view's top left
  badge(str) {
    const { ctx } = this;
    ctx.font = '600 12px ui-sans-serif, system-ui, sans-serif';
    const w = ctx.measureText(str).width + 16;
    ctx.globalAlpha = 0.85;
    ctx.fillStyle = '#12191c';
    ctx.fillRect(10, 10, w, 24);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f2b84b';
    ctx.textAlign = 'left';
    ctx.fillText(str, 18, 26);
  }

  // a solid's collision shape at pose p (see shared/motion.js)
  solid(s, p, style) {
    const w = (x, y, z) => toWorld(p, x, y, z, [0, 0, 0]);
    if (s.shape === SHAPE.BOX) {
      const { sx, sy, sz } = s, c = [];
      for (const y of [-sy, sy]) c.push([w(-sx, y, -sz), w(sx, y, -sz), w(sx, y, sz), w(-sx, y, sz)]);
      this.path(c[0], { ...style, closed: true });
      this.path(c[1], { ...style, closed: true });
      for (let i = 0; i < 4; i++) this.line(c[0][i], c[1][i], style);
    } else if (s.shape === SHAPE.CYL) {
      const ring = (y) => Array.from({ length: 32 }, (_, i) => w(Math.cos(i / 5.093) * s.sx, y, Math.sin(i / 5.093) * s.sx));
      const lo = ring(-s.sy), hi = ring(s.sy);
      this.path(lo, { ...style, closed: true });
      this.path(hi, { ...style, closed: true });
      for (let i = 0; i < 32; i += 8) this.line(lo[i], hi[i], style);
    } else if (s.shape === SHAPE.BALL) {
      const r = s.sx, n = 32, a = (i) => (i / n) * Math.PI * 2;
      this.path(Array.from({ length: n }, (_, i) => w(Math.cos(a(i)) * r, 0, Math.sin(a(i)) * r)), { ...style, closed: true });
      this.path(Array.from({ length: n }, (_, i) => w(Math.cos(a(i)) * r, Math.sin(a(i)) * r, 0)), { ...style, closed: true });
      this.path(Array.from({ length: n }, (_, i) => w(0, Math.cos(a(i)) * r, Math.sin(a(i)) * r)), { ...style, closed: true });
    } else {
      const { r0, r1, a0, a1, sy } = s, n = Math.max(4, Math.ceil((a1 - a0) / 0.12));
      const arc = (r, y) => Array.from({ length: n + 1 }, (_, i) => {
        const a = a0 + ((a1 - a0) * i) / n;
        return w(Math.cos(a) * r, y, Math.sin(a) * r);
      });
      for (const y of [-sy, sy]) {
        const inner = arc(r0, y), outer = arc(r1, y);
        this.path([...inner, ...outer.reverse()], { ...style, closed: true });
      }
      for (const a of [a0, a1]) for (const r of [r0, r1]) this.line(w(Math.cos(a) * r, -sy, Math.sin(a) * r), w(Math.cos(a) * r, sy, Math.sin(a) * r), style);
    }
  }

  // a 1 m grid on the ground round (cx, cz), each fifth line brighter
  grid(cx, y, cz, half = 10) {
    const x0 = Math.round(cx) - half, z0 = Math.round(cz) - half;
    for (let i = 0; i <= half * 2; i++) {
      const major = (x0 + i) % 5 === 0, style = { color: major ? '#9fd8bf' : '#ffffff', width: major ? 1 : 0.6, alpha: major ? 0.45 : 0.18 };
      this.line([x0 + i, y, z0], [x0 + i, y, z0 + half * 2], style);
    }
    for (let i = 0; i <= half * 2; i++) {
      const major = (z0 + i) % 5 === 0, style = { color: major ? '#9fd8bf' : '#ffffff', width: major ? 1 : 0.6, alpha: major ? 0.45 : 0.18 };
      this.line([x0, y, z0 + i], [x0 + half * 2, y, z0 + i], style);
    }
  }

  // the kettle's collision capsule: radius and height from PHYS, feet at y
  capsule(x, y, z, radius, height, style) {
    const lo = y + radius, hi = y + height - radius;
    this.circle(x, lo, z, radius, style, 28);
    this.circle(x, hi, z, radius, style, 28);
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const arc = (cy, from) => Array.from({ length: 9 }, (_, i) => {
        const a = from + (i / 8) * (Math.PI / 2);
        return [x + dx * Math.cos(a) * radius, cy + Math.sin(a) * radius, z + dz * Math.cos(a) * radius];
      });
      this.path(arc(hi, 0), style);
      this.path(arc(lo, -Math.PI / 2), style);
      this.line([x + dx * radius, lo, z + dz * radius], [x + dx * radius, hi, z + dz * radius], style);
    }
  }
}

// The world ray under a view point (-1..1, y up), from the inverse view-projection.
export function viewRay(inverse, nx, ny) {
  const un = (z) => {
    const m = inverse, w = m[3] * nx + m[7] * ny + m[11] * z + m[15];
    return [0, 1, 2].map((r) => (m[r] * nx + m[4 + r] * ny + m[8 + r] * z + m[12 + r]) / w);
  };
  const a = un(-1), b = un(1), d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
  return { o: a, d: d.map((v) => v / l) };
}

// The nearest solid the ray meets, sphere-traced through each shape's own distance; poseOf(s) gives its pose now.
export function pickSolid(solids, poseOf, ray, skip = () => false) {
  let best = null;
  const out = [0, 0, 0, 0, 0, 0];
  for (const s of solids) {
    if (skip(s)) continue;
    const p = poseOf(s);
    // the ray in the solid's frame
    const ox = ray.o[0] - p[9], oy = ray.o[1] - p[10], oz = ray.o[2] - p[11];
    const lo = [p[0] * ox + p[3] * oy + p[6] * oz, p[1] * ox + p[4] * oy + p[7] * oz, p[2] * ox + p[5] * oy + p[8] * oz];
    const [dx, dy, dz] = ray.d, ld = [p[0] * dx + p[3] * dy + p[6] * dz, p[1] * dx + p[4] * dy + p[7] * dz, p[2] * dx + p[5] * dy + p[8] * dz];
    const r = reach(s) + 0.05, b = lo[0] * ld[0] + lo[1] * ld[1] + lo[2] * ld[2];
    const c = lo[0] * lo[0] + lo[1] * lo[1] + lo[2] * lo[2] - r * r, disc = b * b - c;
    if (disc < 0) continue;
    let t = Math.max(0, -b - Math.sqrt(disc));
    const t1 = -b + Math.sqrt(disc);
    if (t1 < 0 || (best && t > best.t)) continue;
    for (let i = 0; i < 96 && t <= t1; i++) {
      const d = surface(s, lo[0] + ld[0] * t, lo[1] + ld[1] * t, lo[2] + ld[2] * t, out);
      if (d < 0.004) {
        if (!best || t < best.t) best = { s, t };
        break;
      }
      t += Math.max(d, 0.003);
    }
  }
  if (!best) return null;
  const t = best.t;
  P[0] = ray.o[0] + ray.d[0] * t; P[1] = ray.o[1] + ray.d[1] * t; P[2] = ray.o[2] + ray.d[2] * t;
  return { solid: best.s, point: [...P], t };
}
