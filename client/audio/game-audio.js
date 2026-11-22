// Boilover's sound, all synthesised on fieldkit's AudioCore: nothing to download.
import { AudioCore } from '../../engine/audio/core.js';
import { Music } from './music.js';

const EFFECTS_GAIN = 2.4;   // the synths are quiet next to the band
const vary = (amount = 0.12) => 1 + (Math.random() - 0.5) * amount;

export class GameAudio extends AudioCore {
  constructor() {
    super({ maxVoices: { placed: 16, flat: 28 }, voiceHold: 700 });
    this.music = new Music(this);
    this.levels = { music: 0.6, effects: 0.8 };
  }

  ready() {
    this.musicBus = this.ctx.createGain();
    this.musicBus.connect(this.master);
    this.revGain.gain.value = 0.14;
    this.setLevels(this.levels);
    this.music.start(this.musicBus);
  }

  // not just 'suspended': a call or an app switch leaves WebKit 'interrupted'
  wake() {
    if (this.ctx && this.ctx.state !== 'running' && this.ctx.state !== 'closed') this.ctx.resume().catch(() => {});
  }

  setLevels(levels) {
    Object.assign(this.levels, levels);
    if (this.musicBus) this.musicBus.gain.value = this.levels.music * 0.55;
  }

  // one sound: fn(out, when)
  play(at, gain, fn, range = 45) {
    if (!this.levels.effects) return;
    const chain = this._chain(at, gain * EFFECTS_GAIN * this.levels.effects, range);
    if (chain) fn(chain.out, chain.when);
  }

  jump(at) {
    this.play(at, at ? 0.3 : 0.35, (out, t) => this._tone(out, t, 0.14, 300 * vary(), 720 * vary(), 0.35, 'triangle'), 25);
  }

  land(at) {
    this.play(at, at ? 0.3 : 0.4, (out, t) => {
      this._tone(out, t, 0.1, 190 * vary(), 70, 0.5);
      this._noise(out, t, 0.07, { freq: 900, gain: 0.2 });
    }, 25);
  }

  blast(at) {
    this.play(at, 0.55, (out, t) => {
      this._noise(out, t, 0.42, { type: 'bandpass', freq: 700, sweepTo: 4200, q: 1.1, gain: 0.8 });
      this._tone(out, t, 0.25, 1300 * vary(), 1900, 0.12);
    }, 35);
  }

  bonk(at) {
    this.play(at, 0.6, (out, t) => {
      this._metal(out, t, [410 * vary(), 690, 1130, 1670], 0.4, 0.4);
      this._tone(out, t, 0.12, 160, 60, 0.5);
    }, 35);
  }

  bash() {
    this.play(null, 0.6, (out, t) => {
      this._metal(out, t, [620, 980, 1510], 0.3, 0.4);
      this._noise(out, t, 0.12, { freq: 1400, gain: 0.5 });
    });
  }

  vent(at) {
    this.play(at, 0.6, (out, t) => this._noise(out, t, 0.8, { type: 'highpass', freq: 1200, sweepTo: 5000, gain: 0.6 }));
  }

  whistle(at) {
    this.play(at, 0.5, (out, t) => {
      this._tone(out, t, 0.6, 1180, 1560, 0.22);
      this._tone(out, t, 0.6, 1480, 1960, 0.14);
      this._noise(out, t, 0.6, { type: 'highpass', freq: 3000, gain: 0.12 });
    });
  }

  pip(at, n) {
    this.play(at, 0.4, (out, t) => this._tone(out, t, 0.16, 420 + n * 130, 620 + n * 170, 0.3, 'triangle'), 25);
  }

  ding(at) {
    this.play(at, 0.3, (out, t) => this._metal(out, t, [1320, 1980], 0.35, 0.3));
  }

  count(n) {
    if (n) this.play(null, 0.5, (out, t) => this._metal(out, t, [660, 990], 0.3, 0.45));
    else this.whistle(null);
  }

  qualified() {
    this.play(null, 0.6, (out, t) => [0, 4, 7, 12, 16].forEach((i, k) => this._tone(out, t + k * 0.08, 0.4, 523 * 2 ** (i / 12), 523 * 2 ** (i / 12), 0.3, 'triangle')));
  }

  eliminated() {
    this.play(null, 0.6, (out, t) => {
      [7, 3, -2].forEach((i, k) => this._tone(out, t + k * 0.22, 0.36, 330 * 2 ** (i / 12), 310 * 2 ** (i / 12), 0.3, 'triangle'));
      this._noise(out, t + 0.6, 0.9, { freq: 2200, sweepTo: 300, gain: 0.25 });
    });
  }

  thunder(at) {
    this.play(at, 1, (out, t) => {
      this._noise(out, t, 0.14, { type: 'highpass', freq: 1800, gain: 0.8 });
      this._noise(out, t + 0.04, 1.3, { type: 'lowpass', freq: 500, sweepTo: 80, gain: 1.2, buffer: this.brown });
    }, 200);
  }

  crumble(at) {
    this.play(at, 0.8, (out, t) => this._noise(out, t, 0.7, { type: 'lowpass', freq: 700, sweepTo: 120, gain: 0.8, buffer: this.brown }), 80);
  }

  click() {
    this.play(null, 0.3, (out, t) => this._tone(out, t, 0.06, 760, 980, 0.25, 'triangle'));
  }
}
