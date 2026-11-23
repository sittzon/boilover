// Quality over time: the preset for the device, fieldkit's quality governor (frame-rate tier, and a GPU step of
// render scale and effect relief), and the read-out.
//
// The governor's GPU steps are [scale, relief]: relief is our ladder of effects switched off on top of the preset
// (render/quality.js), so its default step lists for phones, tablets and desktops fit as they are. Boilover has no
// CPU levels. A step that changes the relief rebuilds shadow maps or shader variants, a long frame: climbing into one
// waits for a moment the player is not steering (a menu, between rounds, watching).
import { QualityGovernor, deviceProfile, gpuName, policyFor } from '../../engine/quality/index.js';
import { detectPreset, PRESETS, RELIEF_LEVELS } from '../render/quality.js';
import { t } from '../i18n/index.js';

export class PerformanceManager {
  // safe(): a long frame now goes unnoticed; storage: where the settled state per device is kept
  constructor({ renderer, settings, gl, safe = () => true, storage = globalThis.localStorage, now }) {
    Object.assign(this, { renderer, settings, safe, storage, clock: now });
    this.detected = detectPreset(gl, renderer.device);
    this.gpu = gl ? gpuName(gl) : '';
    this.frames = 0;
    this.since = performance.now();
    this.fps = 0;
    this.work = 0;
    this.applyPreset();
  }

  get preset() { return PRESETS[this.settings.quality] ? this.settings.quality : this.detected; }

  // the frame rate asked for: a number pins it; Automatic lets the governor choose up to the cap
  get cap() {
    const { fps } = this.settings;
    if (fps === 'auto') return this.detected === 'ultra' ? 120 : 60;
    return Number(fps) || 1000;   // 0: no limit but the display's
  }

  policy(preset) {
    const P = policyFor(this.renderer.device), steps = P.steps.map((s) => [s[0], Math.min(RELIEF_LEVELS, s[1])]);
    // the preset's own floor, past the policy's last step, before giving up on the frame rate
    const floor = PRESETS[preset].scaleFloor, [lastScale, lastRelief] = steps[steps.length - 1];
    if (floor < lastScale) steps.push([floor, lastRelief]);
    // going up to step i rebuilds when its relief differs from the step below it
    return { ...P, steps, alloc: steps.map((s, i) => i + 1 < steps.length && s[1] !== steps[i + 1][1]) };
  }

  // a new preset or frame-rate setting: a governor of its own, which picks up where this device last settled for it
  applyPreset() {
    const preset = this.preset, auto = this.settings.quality === 'auto', fixedRate = this.settings.fps !== 'auto';
    this.renderer.setPreset(preset);
    this.quality = new QualityGovernor({
      device: this.renderer.device,
      policy: this.policy(preset),
      maxFps: this.cap,
      pins: () => ({ fps: fixedRate && Number(this.settings.fps) ? this.cap : 0, gpu: auto ? null : 0 }),
      profile: auto ? deviceProfile({ storage: this.storage, key: 'boilover.quality', id: `${this.renderer.device}|${preset}|${this.gpu}` }) : null,
      safe: this.safe,
      apply: ({ gpu: [scale, relief] }) => {
        this.renderer.dynScale = scale;
        if (relief !== this.renderer.relief) this.renderer.setRelief(relief);
      },
      ...(this.clock ? { now: this.clock } : {}),
    });
  }

  // false: skip this display refresh
  shouldRender(now) {
    this.quality.tick(now);
    return this.quality.shouldDraw(now);
  }

  // dt: seconds since the last frame drawn; steady: the frames say something about frames to come
  frameDone(dt, workMs, steady) {
    this.quality.frame(dt * 1000, workMs, { hold: !steady });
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
