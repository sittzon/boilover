// An orbit camera worked by the mouse: drag turns, right-drag or shift-drag pans, the wheel zooms, WASD / QE moves
// the point it turns round. A click (a press that hardly moved) is passed on for picking. focus() follows something
// that moves: turning and zooming keep following it, panning or flying lets it go.
import { clamp, lerp } from '../../engine/core/math.js';

const CLICK_PX = 4;

export class Orbit {
  constructor(canvas) {
    this.canvas = canvas;
    this.yaw = 0;
    this.pitch = 0.3;
    this.dist = 6;
    this.target = [0, 1, 0];
    this.fov = 0.8;
    this.goal = null;     // eased to when framing something
    this.spin = 0;        // radians a second, for a turntable
    this.keys = new Set();
    this.keysMove = true;  // off while WASD steers a kettle
    this.onClick = null;
    this.onDoubleClick = null;
    this.follow = null;   // { at() -> [x, y, z] or null once it is gone, label }
    this.camera = { eye: [0, 0, 0], at: [0, 0, 0], fov: this.fov };
    this.bind();
  }

  bind() {
    const { canvas } = this;
    let drag = null;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    canvas.addEventListener('pointerdown', (e) => {
      canvas.focus();
      canvas.setPointerCapture(e.pointerId);
      drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, pan: e.button === 2 || e.button === 1 || e.shiftKey };
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY;
      this.goal = null;
      if (drag.pan) this.pan(dx, dy);
      else {
        this.yaw -= dx * 0.008;
        this.pitch = clamp(this.pitch + dy * 0.008, -1.5, 1.55);
      }
    });
    canvas.addEventListener('pointerup', (e) => {
      if (drag && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < CLICK_PX) this.onClick?.(this.toView(e));
      drag = null;
    });
    canvas.addEventListener('dblclick', (e) => { this.release(); this.onDoubleClick?.(this.toView(e)); });
    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      this.goal = null;
      this.dist = clamp(this.dist * Math.exp(e.deltaY * 0.0012), 0.6, 900);
    }, { passive: false });
    canvas.addEventListener('keydown', (e) => this.keys.add(e.code));
    canvas.addEventListener('keyup', (e) => this.keys.delete(e.code));
    canvas.addEventListener('blur', () => this.keys.clear());
  }

  // a pointer event as -1..1 across the canvas, y up
  toView(e) {
    const r = this.canvas.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2];
  }

  // across the screen, in metres that keep up with the pointer
  pan(dx, dy) {
    this.release();
    const k = (this.dist * 2 * Math.tan(this.fov / 2)) / Math.max(1, this.canvas.clientHeight);
    const [rx, rz] = [Math.cos(this.yaw), -Math.sin(this.yaw)];
    const sp = Math.sin(this.pitch), cp = Math.cos(this.pitch);
    // the screen's up: tilted back with the pitch
    const ux = -Math.sin(this.yaw) * sp, uy = cp, uz = -Math.cos(this.yaw) * sp;
    const t = this.target;
    t[0] += (-dx * rx + dy * ux) * k;
    t[1] += dy * uy * k;
    t[2] += (-dx * rz + dy * uz) * k;
  }

  // forward and right along the ground, as the camera faces
  get forward() { return [-Math.sin(this.yaw), -Math.cos(this.yaw)]; }
  get right() { return [Math.cos(this.yaw), -Math.sin(this.yaw)]; }

  // keep `at()` in the middle of the view, from `dist` away
  focus(follow, dist) {
    const p = follow.at();
    if (!p) return;
    this.follow = follow;
    this.frame(p, dist ?? this.dist);
  }

  release() { this.follow = null; }

  // ease to a view of `target` from `dist` (yaw / pitch kept unless given)
  frame(target, dist, { yaw = this.yaw, pitch = this.pitch, now = false } = {}) {
    this.goal = { target: [...target], dist, yaw, pitch };
    if (now) this.update(1);
  }

  update(dt) {
    const g = this.goal, p = this.follow?.at();
    if (this.follow && !p) this.follow = null;
    if (p) {
      if (g) g.target = p;
      else {
        const k = 1 - Math.exp(-dt * 14);
        for (let i = 0; i < 3; i++) this.target[i] = lerp(this.target[i], p[i], k);
      }
    }
    if (g) {
      const k = 1 - Math.exp(-dt * 9);
      for (let i = 0; i < 3; i++) this.target[i] = lerp(this.target[i], g.target[i], k);
      this.dist = lerp(this.dist, g.dist, k);
      let dyaw = g.yaw - this.yaw;
      dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
      this.yaw += dyaw * k;
      this.pitch = lerp(this.pitch, g.pitch, k);
      if (Math.abs(this.dist - g.dist) < 0.01 * g.dist && Math.abs(dyaw) < 0.002 && Math.abs(g.pitch - this.pitch) < 0.002) this.goal = null;
    }
    this.yaw += this.spin * dt;
    if (this.keysMove && this.keys.size) {
      const speed = Math.max(3, this.dist * 0.9) * dt * (this.keys.has('ShiftLeft') ? 3 : 1);
      const [fx, fz] = this.forward, [rx, rz] = this.right, k = this.keys, t = this.target;
      const f = (k.has('KeyW') ? 1 : 0) - (k.has('KeyS') ? 1 : 0), r = (k.has('KeyD') ? 1 : 0) - (k.has('KeyA') ? 1 : 0);
      const u = (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
      if (f || r || u) { this.goal = null; this.release(); }
      t[0] += (fx * f + rx * r) * speed;
      t[1] += u * speed;
      t[2] += (fz * f + rz * r) * speed;
    }
    const cp = Math.cos(this.pitch), { eye, at } = this.camera, t = this.target;
    eye[0] = t[0] + Math.sin(this.yaw) * cp * this.dist;
    eye[1] = t[1] + Math.sin(this.pitch) * this.dist;
    eye[2] = t[2] + Math.cos(this.yaw) * cp * this.dist;
    at[0] = t[0]; at[1] = t[1]; at[2] = t[2];
    this.camera.fov = this.fov;
    return this.camera;
  }
}
