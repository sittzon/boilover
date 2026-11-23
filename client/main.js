// Boilover's page: builds the engine parts, runs the frame, and answers the interface.
import { glContext } from '../engine/gfx/program.js';
import { reloadForUpdate } from '../engine/client/pwa.js';
import { PadMenu } from '../engine/input/menu.js';
import { ROOM, PHASE, STATUS, BOTS_FILL, MAX_PLAYERS, COUNTDOWN_TICKS } from '../shared/config.js';
import { cleanLook } from '../shared/looks.js';
import { loadModels } from './render/models.js';
import { Renderer } from './render/renderer.js';
import { Controls } from './input/controls.js';
import { GameAudio } from './audio/game-audio.js';
import { Stage, STAGE } from './game/stages.js';
import { Screens } from './ui/screens.js';
import { Hud } from './ui/hud.js';
import { $, setHidden } from './ui/dom.js';
import { say, localize } from './ui/text.js';
import { t, useLanguage, resolveLanguage, AUTO } from './i18n/index.js';
import { loadSettings, saveSettings, randomLook } from './app/settings.js';
import { PerformanceManager } from './app/performance.js';
import { Platform } from './app/platform.js';
import { Show } from './app/show.js';

class App {
  constructor(canvas, gl, models, settings, platform) {
    this.canvas = canvas;
    this.settings = settings;
    this.audio = new GameAudio();
    this.audio.setLevels({ music: this.settings.music, effects: this.settings.effects });
    this.audio.music.play('menu');
    this.renderer = new Renderer(canvas, gl, models, 'low');
    this.input = new Controls(canvas, $('touch'));
    const { isTouch } = this.input;
    document.body.classList.toggle('touch', isTouch);
    this.perf = new PerformanceManager({
      renderer: this.renderer, settings: this.settings, gl,
      safe: () => !!this.screens?.current || !this.show?.session.playing,   // nobody steering: a long frame goes unseen
    });
    this.stage = new Stage(this.renderer);
    this.hud = new Hud(isTouch);
    this.platform = platform;
    if (platform.install) setHidden($('install-button'), false);
    this.screens = new Screens({
      actions: this.actions(),
      onLook: (change) => this.changeLook(change),
      onSetting: (key, value) => this.changeSetting(key, value),
      onJoin: (code) => this.joinParty(code),
      onBots: (bots) => this.chooseBots(bots),
      onClick: () => this.audio.click(),
    });
    this.pad = new PadMenu(this.input, { onBack: () => this.back() });
    this.show = null;
    this.overlay = null;   // a menu screen over whatever is running
    this.wasLocked = false;
    this.lastTime = performance.now();
    this.time = 0;
    this.bindInput();
    this.bindPage();
    this.prepareControls();
    this.toTitle();
    requestAnimationFrame((now) => this.frame(now));
  }

  prepareControls() {
    const { settings, screens, input } = this, name = $('player-name');
    screens.fillSettings(settings);
    screens.fillLook(settings.look);
    name.value = settings.name;
    name.addEventListener('input', () => {
      settings.name = name.value.trim();
      saveSettings(settings);
    });
    input.sens = settings.sensitivity;
    input.invertY = settings.invert;
    say($('graphics-note'), 'settings.note', { preset: () => t(`preset.${this.perf.detected}`) });
    setHidden($('fullscreen-button'), !this.platform.canFullscreen);
  }

  actions() {
    return {
      play: () => this.begin({ kind: ROOM.PUBLIC }),
      solo: () => this.begin({ kind: ROOM.SOLO }),
      host: () => this.begin({ kind: ROOM.PRIVATE, fresh: true }),
      'practice-round': ({ round }) => this.begin({ kind: ROOM.PRACTICE, round: Number(round) }),
      'notice-solo': () => this.begin({ kind: ROOM.SOLO }),
      party: () => this.open('party'),
      practice: () => this.open('practice'),
      locker: () => this.open('locker'),
      settings: () => this.open('settings'),
      help: () => this.open('help'),
      back: () => this.back(),
      shuffle: () => this.changeLook(randomLook()),
      ready: () => this.toggleReady(),
      'bots-none': () => this.chooseBots(0),
      'bots-some': () => this.chooseBots(this.settings.someBots),
      'bots-fill': () => this.chooseBots(BOTS_FILL),
      'bots-fewer': () => this.stepBots(-1),
      'bots-more': () => this.stepBots(1),
      difficulty: ({ level }) => this.chooseRules({ difficulty: Number(level) }),
      'no-fall': () => this.chooseRules({ noFall: !this.show?.session.roster.rules.noFall }),
      leave: () => this.toTitle(),
      rounds: () => { this.toTitle(); this.open('practice'); },
      share: () => this.shareInvite(),
      again: () => this.playAgain(),
      pause: () => this.show?.openMenu(),
      resume: () => { this.show?.closeMenu(); this.capturePointer(); },
      retry: () => {
        this.show?.closeMenu();
        this.show?.session.retry();
        this.capturePointer();
      },
      skip: () => {
        const session = this.show?.session;
        if (!session) return;
        session.skip();
        // on to a round you are in; watching keeps the mouse for the buttons
        if (session.phase === PHASE.RESULT && session.status === STATUS.QUALIFIED) this.capturePointer();
      },
      emote: ({ emote }) => {
        this.show?.session.emote(Number(emote));
        this.show?.closeMenu();
        this.capturePointer();
      },
      'watch-prev': () => this.watch(-1),
      'watch-next': () => this.watch(1),
      fullscreen: () => this.platform.toggleFullscreen(),
      install: () => this.platform.promptInstall(),
    };
  }

  bindInput() {
    const { input } = this;
    input.onEmote = (n) => this.show?.session.emote(n);
    input.onWatch = (direction) => this.watch(direction);
    input.onSkip = () => this.show?.session.skip();
    input.onLockChange = (locked) => {
      // Esc gives the mouse back: that is the menu
      if (!locked && this.wasLocked && this.show?.controllable && this.show.session.playing && !this.releasing) this.show.openMenu();
      this.wasLocked = locked;
      this.releasing = false;
    };
  }

  bindPage() {
    const unlockAudio = () => {
      this.audio.init();
      this.audio.wake();
    };
    for (const type of ['pointerdown', 'keydown', 'touchend']) addEventListener(type, unlockAudio, { passive: true });
    addEventListener('languagechange', () => {
      if (this.settings.language === AUTO) this.applyLanguage();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.input.releaseAll();
        if (this.show?.session.local) this.show.openMenu();
      } else {
        this.audio.wake();
        if (this.show) this.platform.stayAwake(true);
      }
    });
    addEventListener('keydown', (event) => {
      if (event.code === 'Escape' && !event.repeat) this.escape();
    });
    this.canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.screens.toast('toast.graphics-reset');
      setTimeout(() => location.reload(), 1500);
    });
  }

  escape() {
    if (this.overlay) this.back();
    else if (this.show?.paused) this.show.closeMenu();
    else if (this.show && !this.input.locked) this.show.openMenu();
  }

  open(screen) {
    this.overlay = screen;
    this.screens.show(screen);
    if (screen === 'locker' && !this.show) this.stage.show(STAGE.LOCKER, { look: this.settings.look });
  }

  back() {
    if (!this.overlay) {
      if (this.show?.paused) { this.show.closeMenu(); return true; }
      return false;
    }
    this.overlay = null;
    if (this.show) {
      this.show.refreshScreen();
    } else {
      this.stage.show(STAGE.TITLE, { look: this.settings.look });
      this.screens.show('title');
    }
    return true;
  }

  begin({ kind, code = '', round = 0, fresh = false, resume = false }) {
    this.show?.leave();
    this.overlay = null;
    this.audio.init();
    if (this.input.isTouch) this.platform.enterFullscreen();
    if (kind === ROOM.PRACTICE) this.capturePointer();   // straight into play
    this.stage.show(STAGE.LOBBY, { look: this.settings.look });
    this.show = new Show(this, { kind, code, round, fresh, resume, look: this.settings.look, bots: this.settings.bots, rules: this.rules });
    this.show.connect();
    this.show.refreshScreen();
  }

  joinParty(code) {
    if (!/^[A-Z0-9]{5}$/.test(code)) {
      this.screens.toast('party.bad-code');
      return;
    }
    // rejoining the party this tab already has a seat in takes that seat back
    this.begin({ kind: ROOM.PRIVATE, code, fresh: this.platform.seat()?.code !== code });
  }

  playAgain() {
    const { session } = this.show;
    if (session.kind === ROOM.PUBLIC) this.begin({ kind: ROOM.PUBLIC, fresh: true });
    else {
      session.again();
      if (session.kind === ROOM.PRACTICE) this.capturePointer();
    }
  }

  toggleReady() {
    const session = this.show?.session;
    if (!session) return;
    const ready = !session.ready;
    session.setReady(ready);
    if (ready && session.local) this.capturePointer();     // it starts at once, and the mouse needs this click
  }

  chooseBots(bots) {
    const session = this.show?.session;
    if (!session?.isHost) return;
    session.setBots(bots);
    this.settings.bots = bots;
    if (bots && bots !== BOTS_FILL) this.settings.someBots = bots;
    saveSettings(this.settings);
  }

  // the host's difficulty and falling off, kept for the next lobby they open
  get rules() { return { difficulty: this.settings.difficulty, noFall: this.settings.noFall }; }

  chooseRules(change) {
    const session = this.show?.session;
    if (!session?.isHost) return;
    const rules = { ...session.roster.rules, ...change };
    session.setRules(rules);
    Object.assign(this.settings, rules);
    saveSettings(this.settings);
  }

  // from the slider, which is ahead of the roster while clicking
  stepBots(by) {
    const slider = $('lobby-bots-count');
    slider.value = Math.min(MAX_PLAYERS - 1, Math.max(1, Number(slider.value) + by));
    this.screens.showBotCount();
    this.chooseBots(Number(slider.value));
  }

  async shareInvite() {
    const url = this.platform.inviteUrl(this.show.session.code);
    try {
      await navigator.clipboard.writeText(url);
      this.screens.toast('party.copied');
    } catch {
      this.screens.toast('party.code-is', { code: this.show.session.code });
    }
  }

  toTitle() {
    this.show?.leave();
    this.show = null;
    this.overlay = null;
    this.releasePointer();
    this.stage.show(STAGE.TITLE, { look: this.settings.look });
    this.screens.show('title');
    this.audio.music.play('menu');
    this.refreshOnline();
    this.platform.applyPendingUpdate();
  }

  async refreshOnline() {
    const status = await this.platform.onlineStatus();
    say($('play-status'), status ? 'title.online' : 'title.offline');
    const detail = $('play-detail');
    if (!status) say(detail, 'title.offline-detail');
    else if (status.players) say(detail, 'title.playing', { n: status.players });
    else say(detail, 'title.seats');
  }

  applyLanguage() {
    useLanguage(resolveLanguage(this.settings.language));
    localize();
    this.show?.onLanguage();
  }

  updateGame() {
    reloadForUpdate({
      key: 'boilover.update',
      onStart: () => this.screens.toast('toast.updated'),
      onLimit: () => this.screens.toast('toast.updating'),
    });
  }

  changeLook(change) {
    this.settings.look = cleanLook({ ...this.settings.look, ...change });
    saveSettings(this.settings);
    this.screens.fillLook(this.settings.look);
    this.stage.hero.figure.look = this.settings.look;
  }

  changeSetting(key, value) {
    this.settings[key] = value;
    saveSettings(this.settings);
    if (key === 'language') this.applyLanguage();
    else if (key === 'quality' || key === 'fps') this.perf.applyPreset();
    else if (key === 'music' || key === 'effects') this.audio.setLevels({ [key]: value });
    else if (key === 'sensitivity') this.input.sens = value;
    else if (key === 'invert') this.input.invertY = value;
  }

  capturePointer() {
    if (!this.input.isTouch && this.input.device !== 'pad') this.input.requestLock();
  }

  releasePointer() {
    if (!document.pointerLockElement) return;
    this.releasing = true;
    document.exitPointerLock();
  }

  watch(direction) {
    if (this.show && !this.show.session.playing) this.show.world.watchNext(this.show.session, direction);
  }

  haptic(pattern) {
    if (this.settings.haptics && this.input.isTouch) navigator.vibrate?.(pattern);
  }

  handleMenus() {
    const { input, screens, show } = this;
    if (input.consume('KeyP') && show && !this.overlay) {
      if (show.paused) show.closeMenu();
      else show.openMenu();
    }
    input.blockGame = !!screens.current;
    if (screens.current) input.padSwallow = true;
    if (screens.current && input.device === 'pad') this.pad.update(screens.root, screens.defaultControl);
    else this.pad.update(null);
  }

  frame(now) {
    requestAnimationFrame((next) => this.frame(next));
    if (!this.perf.shouldRender(now)) return;
    const started = performance.now();
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.time += dt;
    const { input, show, renderer, hud, settings } = this;

    input.pollGamepad(dt);
    this.handleMenus();
    input.playing = !!show?.controllable;
    input.enabled = input.playing;

    const world = show ? show.update(dt, this.time) : null;
    if (world) {
      renderer.render({ ...world, time: this.time, dt });
      hud.update(show.session, world.tick, {
        locked: input.locked || input.device === 'pad', watching: show.world.watched, menuUp: !!this.screens.current,
      });
    } else {
      const aspect = this.canvas.clientWidth / Math.max(1, this.canvas.clientHeight);
      const camera = this.stage.update(this.time, dt, aspect);
      renderer.render({ camera, figures: this.stage.figures, tick: this.time * 60, time: this.time, dt });
    }

    hud.show(!!world && (!this.screens.current || this.screens.current === 'pause'));
    const inHand = show?.controllable && show.session.playing && show.tick >= -COUNTDOWN_TICKS;   // not over the round card
    setHidden($('touch'), !(input.isTouch && inHand));
    hud.showPerf(settings.perf && world ? this.perf.report(show.session.net.rtt) : '');
    input.endFrame();
    this.perf.frameDone(dt, performance.now() - started, !document.hidden && this.time > 2);
  }
}

async function boot() {
  // before anything else is shown, the loading screen included
  const settings = loadSettings();
  useLanguage(resolveLanguage(settings.language));
  localize();
  const canvas = $('view'), gl = glContext(canvas);
  if (!gl) {
    say($('loading-text'), 'loading.no-webgl');
    return;
  }
  try {
    let app = null;
    // before the download: an update that takes over while it runs must still be noticed
    const platform = new Platform({
      canReload: () => !app?.show,
      onInstallable: () => setHidden($('install-button'), false),
    });
    app = new App(canvas, gl, await loadModels(gl), settings, platform);
    window.BOILOVER = app;   // for the test harness and the console
    const invite = app.platform.readInvite(), seat = app.platform.seat();
    if (invite) app.joinParty(invite);
    else if (seat) app.begin({ kind: seat.kind, code: seat.code, resume: true });
  } catch (error) {
    console.error(error);
    say($('loading-text'), 'loading.failed');
  }
}

boot();
