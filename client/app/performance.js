// Quality over time: the preset for the device, fieldkit's adaptive resolution and effects, the frame cap, the read-out.
import { AdaptiveQuality } from '../../engine/gfx/adaptive.js';
import { detectPreset, PRESETS, RELIEF_LEVELS } from '../render/quality.js';
import { t } from '../i18n/index.js';

export class PerformanceManager {
  constructor({ renderer, settings, gl, isTouch }) {
    Object.assign(this, { renderer, settings });
    this.detected = detectPreset(gl, renderer.device);
    this.quality = new AdaptiveQuality({
      target: () => renderer,
      auto: () => settings.quality === 'auto',
      fixedScale: () => 1,
      capSetting: () => this.capSetting(),
      touch: isTouch,
      floorFor: (relief, q) => {
        if (q.simple || relief >= RELIEF_LEVELS) return q.scaleFloor;
        return relief >= 3 ? 0.55 : 0.68;
      },
      fallback: { when: () => settings.fps === 'auto', cap: 30, after: 15000 },
    });
    this.due = 0;
    this.frames = 0;
    this.since = performance.now();
    this.fps = 0;
    this.work = 0;
    this.applyPreset();
    this.quality.probe();
  }

  capSetting() {
    if (this.settings.fps !== 'auto') return Number(this.settings.fps);
    return this.detected === 'ultra' ? 120 : 60;
  }

  applyPreset() {
    const choice = this.settings.quality;
    this.renderer.setPreset(PRESETS[choice] ? choice : this.detected);
    this.quality.fps30 = false;
    this.quality.slowSince = 0;
    this.quality.reset();
  }

  // false: skip this display refresh
  shouldRender(now) {
    this.quality.tick(now);
    const cap = this.quality.cap();
    if (!(cap > 0)) return true;
    // against a running deadline, so 60 on a 90 Hz screen is two frames of every three, not one of every two
    if (now < this.due - 1) return false;
    const interval = 1000 / cap;
    this.due = (this.due < now - interval ? now : this.due) + interval;
    return true;
  }

  // steady: the frames say something about frames to come
  frameDone(dt, workMs, steady) {
    if (steady) this.quality.update(dt, workMs);
    else this.quality.hold(dt);
    this.frames++;
    this.work += (workMs - this.work) * 0.05;
    const now = performance.now();
    if (now - this.since >= 1000) {
      this.fps = (this.frames * 1000) / (now - this.since);
      this.frames = 0;
      this.since = now;
    }
  }

  report(rtt) {
    const { renderer: r } = this;
    return t('perf.report', {
      fps: this.fps.toFixed(0), ms: this.work, size: `${r.canvas.width}x${r.canvas.height}`,
      preset: t(`preset.${r.preset}`), relief: r.relief,
      triangles: (r.stats.triangles / 1000).toFixed(0), ping: rtt.toFixed(0),
    });
  }
}
