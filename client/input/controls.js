// Boilover's bindings on fieldkit's InputDevices.
import { InputDevices } from '../../engine/input/devices.js';
import { BTN } from '../../shared/config.js';
import { quantizeInput } from '../../shared/physics.js';

const JUMP_KEYS = ['Space', 'KeyJ'];
const BLAST_KEYS = ['ShiftLeft', 'ShiftRight', 'KeyE', 'KeyK'];
const EMOTE_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4'];
const SKIP_KEYS = ['Enter', 'NumpadEnter'];
const PAD = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, RT: 7, LT: 6, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };

export class Controls extends InputDevices {
  constructor(canvas, touchRoot) {
    super(canvas, {
      sensKey: 'boilover.sens', invertKey: 'boilover.invert', preventKeys: ['Space', 'ArrowUp', 'ArrowDown'],
      pitchLimit: 1.2, touchLook: 0.005, touchMoveFrac: 0.45,
    });
    // touch controls for touch-first screens only: fieldkit also counts laptops that merely have a touchscreen
    this.isTouch = matchMedia('(pointer: coarse)').matches;
    this.latched = 0;       // a tap shorter than a tick still counts
    this.padHeld = 0;
    this.padIgnored = 0;    // buttons that were down when the menu let go
    this.padSwallow = false;
    this.touchHeld = 0;
    this.playing = false;
    this.polling = false;
    this.lockBlocked = () => !this.playing;
    this.onEmote = null;
    this.onWatch = null;
    this.onSkip = null;
    if (this.isTouch) {
      this.setupTouch(touchRoot);
      this.bindTouchButton(touchRoot.querySelector('.touch-jump'), BTN.JUMP);
      this.bindTouchButton(touchRoot.querySelector('.touch-blast'), BTN.BLAST);
    }
  }

  bindTouchButton(element, bit) {
    const set = (down) => {
      if (down) { this.touchHeld |= bit; this.latched |= bit; } else this.touchHeld &= ~bit;
      element.classList.toggle('held', down);
    };
    element.addEventListener('touchstart', (e) => {
      e.preventDefault();
      set(true);
      this.startTouchLook(e);   // the same thumb can turn the view
    }, { passive: false });
    for (const type of ['touchend', 'touchcancel']) element.addEventListener(type, () => set(false));
  }

  keyDown(e) {
    if (!this.playing || e.repeat) return;
    if (JUMP_KEYS.includes(e.code)) this.latched |= BTN.JUMP;
    else if (BLAST_KEYS.includes(e.code)) this.latched |= BTN.BLAST;
    else if (EMOTE_KEYS.includes(e.code)) this.onEmote?.(EMOTE_KEYS.indexOf(e.code));
    else if (SKIP_KEYS.includes(e.code)) this.onSkip?.();
    else if (e.code === 'ArrowLeft' || e.code === 'KeyQ') this.onWatch?.(-1);
    else if (e.code === 'ArrowRight' || e.code === 'KeyR') this.onWatch?.(1);
  }

  buttonDown() {
    if (this.playing && this.locked) this.latched |= BTN.BLAST;
  }

  padGame(gamepad, held, edge) {
    let bits = 0;
    if (held(PAD.A)) bits |= BTN.JUMP;
    if (held(PAD.B) || held(PAD.X) || held(PAD.RT) || held(PAD.LT)) bits |= BTN.BLAST;
    if (this.padSwallow || !this.playing) {
      this.padIgnored = bits;
      this.padSwallow = false;
    }
    this.padIgnored &= bits;
    bits &= ~this.padIgnored;
    if (!this.playing) { this.padHeld = 0; return; }
    this.latched |= bits & ~this.padHeld;
    this.padHeld = bits;
    [PAD.UP, PAD.RIGHT, PAD.DOWN, PAD.LEFT].forEach((button, i) => { if (edge(button)) this.onEmote?.(i); });
    if (edge(PAD.LB)) this.onWatch?.(-1);
    if (edge(PAD.RB)) this.onWatch?.(1);
    if (edge(PAD.Y)) this.onSkip?.();
  }

  padGone() { this.padHeld = 0; }

  // fieldkit's pad look applies invert-Y twice, which cancels it: flip it once more while polling
  pollGamepad(dt, options) {
    this.polling = true;
    super.pollGamepad(dt, options);
    this.polling = false;
  }

  addLook(dx, dy) {
    super.addLook(dx, this.polling && this.invertY ? -dy : dy);
  }

  releaseAll() {
    this.padSwallow = true;
    this.keys.clear();
    this.mouse.l = this.mouse.r = false;
    this.latched = this.padHeld = this.touchHeld = 0;
  }

  // this tick's input, in world axes
  sample() {
    if (!this.playing || this.blockGame) {
      this.latched = 0;
      return quantizeInput(0, 0, 0);
    }
    const k = this.keys;
    const on = (code) => (k.has(code) ? 1 : 0);
    let right = on('KeyD') + on('ArrowRight') - on('KeyA') - on('ArrowLeft');
    let ahead = on('KeyW') + on('ArrowUp') - on('KeyS') - on('ArrowDown');
    if (this.touch.move) { right = this.touch.mx; ahead = this.touch.mz; }
    if (this.gp.mx || this.gp.mz) { right = this.gp.mx; ahead = this.gp.mz; }

    let buttons = this.latched | this.padHeld | this.touchHeld;
    for (const code of JUMP_KEYS) if (k.has(code)) buttons |= BTN.JUMP;
    for (const code of BLAST_KEYS) if (k.has(code)) buttons |= BTN.BLAST;
    if (this.locked && (this.mouse.l || this.mouse.r)) buttons |= BTN.BLAST;
    this.latched = 0;
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return quantizeInput(right * c - ahead * s, -right * s - ahead * c, buttons);
  }
}
