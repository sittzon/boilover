// The band: original tunes composed from chord tones by seed, played on synthesised tuba, organ, brush and bell.
import { mulberry32 } from '../../engine/core/math.js';

const hz = (note) => 440 * 2 ** ((note - 69) / 12);
const MAJOR = [0, 4, 7], MINOR = [0, 3, 7], DOMINANT = [0, 4, 7, 10];
const LOOKAHEAD = 0.25;

// chords: [semitones above the root, quality], two bars to a chord
const TUNES = {
  menu: { seed: 4103, bpm: 100, root: 53, swing: 0.16, busy: 0.5, chords: [[0, MAJOR], [2, MINOR], [5, MAJOR], [-1, DOMINANT]] },
  race: { seed: 8821, bpm: 138, root: 50, swing: 0.08, busy: 0.72, chords: [[0, MAJOR], [5, MAJOR], [9, MINOR], [7, DOMINANT]] },
  arena: { seed: 2267, bpm: 126, root: 55, swing: 0.13, busy: 0.62, chords: [[0, MINOR], [3, MAJOR], [8, MAJOR], [7, DOMINANT]] },
  final: { seed: 5519, bpm: 146, root: 49, swing: 0, busy: 0.8, chords: [[0, MINOR], [8, MAJOR], [1, MAJOR], [7, DOMINANT]] },
  podium: { seed: 901, bpm: 116, root: 57, swing: 0.1, busy: 0.6, chords: [[0, MAJOR], [4, MINOR], [5, MAJOR], [7, DOMINANT]] },
};

// AABA in eighths, so it has a hook to come back to
function compose(tune) {
  const rng = mulberry32(tune.seed);
  const phrase = () => {
    const notes = [];
    let degree = 2;
    for (let i = 0; i < 32; i++) {
      const onBeat = i % 2 === 0;
      if (rng() > (onBeat ? tune.busy + 0.15 : tune.busy - 0.25) || i % 16 >= 14) { notes.push(null); continue; }
      degree = Math.max(0, Math.min(7, degree + [-2, -1, -1, 0, 1, 1, 2][Math.floor(rng() * 7)]));
      notes.push(degree);
    }
    return notes;
  };
  const a = phrase(), b = phrase();
  return [...a, ...a, ...b, ...a];
}

export class Music {
  constructor(audio) {
    this.audio = audio;
    this.name = null;
    this.timer = null;
    this.bus = null;
  }

  play(name) {
    if (name === this.name) return;
    this.name = name;
    this.tune = TUNES[name] || null;
    if (this.tune) this.melody = compose(this.tune);
    this.step = 0;
    this.next = 0;
  }

  start(bus) {
    this.bus = bus;
    if (!this.timer) this.timer = setInterval(() => this.schedule(), 70);
  }

  schedule() {
    const { ctx } = this.audio;
    if (!this.tune || !ctx || ctx.state !== 'running' || document.hidden) return;
    const eighth = 30 / this.tune.bpm;
    if (this.next < ctx.currentTime) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.next + (this.step % 2 ? eighth * this.tune.swing : 0), eighth);
      this.next += eighth;
      this.step++;
    }
  }

  playStep(when, eighth) {
    const { audio, bus, tune, step } = this, bar = Math.floor(step / 8), beat = step % 8;
    const [offset, quality] = tune.chords[Math.floor(bar / 2) % tune.chords.length], root = tune.root + offset;
    if (beat === 0 || beat === 4) {
      const low = hz(root - 12 + (beat ? -5 : 0));
      audio._tone(bus, when, eighth * 1.7, low, low * 0.99, 0.2, 'triangle');
      audio._tone(bus, when, 0.12, 120, 45, 0.22);   // drum
    }
    if (beat === 2 || beat === 6) {
      for (const i of quality.slice(0, 3)) audio._tone(bus, when, eighth * 0.7, hz(root + 12 + i), hz(root + 12 + i), 0.035, 'square');
      audio._noise(bus, when, 0.11, { type: 'bandpass', freq: 2100, q: 0.9, gain: 0.12 });
    }
    audio._noise(bus, when, 0.035, { type: 'highpass', freq: 7500, gain: beat % 2 ? 0.035 : 0.055 });

    // two bars of introduction, then the tune
    if (bar < 2) return;
    const degree = this.melody[(step - 16) % this.melody.length];
    if (degree === null) return;
    const note = root + 12 + quality[degree % quality.length] + 12 * Math.floor(degree / quality.length);
    audio._tone(bus, when, eighth * 1.15, hz(note), hz(note), 0.075, 'triangle');
    audio._tone(bus, when, eighth * 0.5, hz(note + 12), hz(note + 12), 0.025);
  }
}
