// One visit to a room: the session, what is drawn for each phase, and the screen over it.
import { PHASE, STATUS, ROOM } from '../../shared/config.js';
import { DEFAULT_NAME } from '../../shared/looks.js';
import { KIND } from '../../shared/levels/builder.js';
import { isFinal, botsBeside } from '../../shared/levels/index.js';
import { Session } from '../game/session.js';
import { World } from '../game/world.js';
import { STAGE } from '../game/stages.js';

// the reasons a server turns someone away that have words of their own (kick.* in client/i18n)
const KICKS = new Set(['no-room', 'elsewhere', 'ended', 'full', 'started', 'busy', 'mode', 'error']);
const RECONNECT_NOTICE = 2;   // failed attempts before it says so

export class Show {
  constructor(app, join) {
    Object.assign(this, { app, join });
    this.paused = false;
    this.notice = false;
    this.wasPlaying = false;
    this.lobbyDirty = true;
    this.resultFor = null;
    this.resultAt = 0;
    this.tick = 0;
    const { renderer, audio, input, settings } = app;
    this.world = new World({
      renderer, audio, input, settings,
      haptic: (pattern) => app.haptic(pattern),
      on: { event: (event) => app.hud.event(event, this.session) },
    });
    this.session = new Session({
      name: settings.name || DEFAULT_NAME, join,
      on: {
        welcome: (w) => this.onWelcome(w),
        roster: (r) => this.onRoster(r),
        round: (round, fresh) => this.onRound(round, fresh),
        phase: (phase, snap) => this.onPhase(phase, snap),
        kicked: (reason) => this.onKicked(reason),
        status: (state, attempt) => this.onStatus(state, attempt),
      },
    });
  }

  // what is drawn or built rather than said follows a language change here
  onLanguage() {
    this.world.setRoster(this.session.roster);
    this.lobbyDirty = true;
    if (this.resultFor) this.app.screens.nameLids(this.session);
  }

  connect() {
    this.session.connect();
  }

  onWelcome(welcome) {
    this.notice = false;
    if (!this.session.local) this.app.platform.rememberSeat(welcome);
    this.app.platform.clearInvite();
    this.refreshScreen();
  }

  onRoster(roster) {
    this.world.setRoster(roster);
    this.lobbyDirty = true;
    const { phase, latest } = this.session;
    // latest is empty between a new round's message and its first snapshot
    if (latest && (phase === PHASE.PODIUM || phase === PHASE.OVER)) this.app.screens.fillPodium(this.session);
  }

  onRound(round, fresh) {
    if (fresh) {
      this.app.stage.clear();
      this.world.setRound(round);
      this.world.setRoster(this.session.roster);
      this.app.hud.setRound(round, this.session.kind);
      this.resultFor = null;
      this.app.input.releaseAll();
    }
    if (this.paused) this.closeMenu();
  }

  onPhase(phase, snap) {
    const { app, session } = this;
    if (phase !== PHASE.ROUND) this.setPaused(false);
    if (phase === PHASE.LOBBY) {
      app.audio.music.play('menu');
      app.stage.show(STAGE.LOBBY, { look: app.settings.look });
      this.lobbyDirty = true;
      app.releasePointer();
    } else if (phase === PHASE.ROUND) {
      const { round } = session;
      app.audio.music.play(round && isFinal(round.index) ? 'final' : round?.level.kind === KIND.RACE ? 'race' : 'arena');
    } else if (phase === PHASE.RESULT || (phase === PHASE.OVER && session.kind === ROOM.PRACTICE)) {
      this.showResult(snap);
    } else {
      this.showPodium(snap);
    }
    // a lobby can be a long wait, and a sleeping phone would drop out of it
    app.platform.stayAwake(phase === PHASE.LOBBY || phase === PHASE.ROUND || phase === PHASE.RESULT);
    if (phase === PHASE.ROUND && session.local && document.hidden) this.openMenu();   // nobody is watching
    this.refreshScreen();
  }

  showResult(snap) {
    const { app, session } = this;
    if (!session.round || this.resultFor === session.round) return;
    this.resultFor = session.round;
    this.resultAt = performance.now();
    app.screens.fillResult(session);
    app.input.releaseAll();
    const out = snap.players.get(session.id)?.status !== STATUS.QUALIFIED;
    if (session.local || out) app.releasePointer();
  }

  showPodium(snap) {
    const { app, session } = this;
    const look = (id) => session.roster.players.get(id)?.look;
    // the winner, then the last two out: second and third
    const ids = [snap.winner, ...session.runnersUp(snap.winner)].filter((id) => look(id));
    app.stage.show(STAGE.PODIUM, { people: ids.map(look) });
    app.screens.fillPodium(session);
    app.audio.music.play('podium');
    app.releasePointer();
  }

  onKicked(reason) {
    if (reason === 'version') { this.app.updateGame(); return; }
    this.app.platform.clearInvite();
    if (reason === 'gone') {       // a seat remembered over a reload that has since closed
      this.app.toTitle();
      return;
    }
    this.notice = true;
    this.app.overlay = null;
    const key = `kick.${KICKS.has(reason) ? reason : 'error'}`;
    this.app.screens.notice({ title: key, detail: `${key}.detail`, solo: reason === 'busy' });
    this.app.releasePointer();
  }

  onStatus(state, attempt) {
    if (state !== 'reconnecting' || attempt < RECONNECT_NOTICE || this.session.local) return;
    this.notice = true;
    this.app.overlay = null;
    const known = this.session.id >= 0;
    this.app.screens.notice({
      title: known ? 'notice.lost' : 'notice.unreachable',
      detail: known ? 'notice.lost-detail' : 'notice.unreachable-detail',
      solo: !known,
    });
    this.app.releasePointer();
  }

  setPaused(paused) {
    if (paused === this.paused) return;
    this.paused = paused;
    this.session.setPaused(paused);
    this.app.input.releaseAll();
  }

  openMenu() {
    if (this.notice || this.session.phase !== PHASE.ROUND) return;
    this.app.screens.fillPause(this.session);
    this.setPaused(true);
    this.app.releasePointer();
    this.refreshScreen();
  }

  closeMenu() {
    this.setPaused(false);
    this.refreshScreen();
  }

  // whether this visit's own screen is the stage (lobby and podium) rather than the world
  get onStage() {
    const { phase, kind, round, latest } = this.session;
    if (!round) return true;
    if (!latest) return false;   // a new round is on its way: the phase is still the last one's
    return phase === PHASE.LOBBY || phase === PHASE.PODIUM || (phase === PHASE.OVER && kind !== ROOM.PRACTICE);
  }

  refreshScreen() {
    const { app, session } = this;
    if (this.notice || app.overlay) return;
    const { phase, kind } = session;
    let screen = null;
    if (this.paused) screen = 'pause';
    else if (phase < 0) screen = this.session.local ? 'loading' : 'lobby';
    else if (phase === PHASE.LOBBY) screen = 'lobby';
    else if (phase === PHASE.RESULT || (phase === PHASE.OVER && kind === ROOM.PRACTICE)) screen = 'result';
    else if (phase === PHASE.PODIUM || phase === PHASE.OVER) screen = 'podium';
    app.screens.show(screen);
  }

  get controllable() {
    return !this.paused && !this.notice && !this.app.overlay && this.session.phase === PHASE.ROUND;
  }

  update(dt, time) {
    const { app, session, world } = this;
    // a paused solo show holds still
    if (this.paused && session.local && session.round) {
      return world.lastFrame || { camera: world.rig.overview(session.round.level, time), figures: [], tick: this.tick };
    }
    this.tick = session.update(dt, () => app.input.sample());
    // no longer playing: the mouse is for the buttons now (clicking the view takes it back, to look round)
    if (session.latest) {
      const playing = session.playing;
      const watching = !playing && session.phase === PHASE.ROUND;
      if (watching && (this.wasPlaying || this.watchingRound !== session.round)) {
        this.watchingRound = session.round;
        app.releasePointer();
      }
      this.wasPlaying = playing;
    }

    if (this.onStage) {
      if (session.phase === PHASE.LOBBY || session.phase < 0) {
        if (this.lobbyDirty) {
          this.lobbyDirty = false;
          app.screens.fillLobby(session);
          const people = [...session.roster.players.values()].filter((p) => !p.bot);
          app.stage.people = people.filter((p) => p.id !== session.id).map((p) => p.look);
          app.stage.house = botsBeside(session.roster.bots, people.length);
        }
        app.screens.updateLobby(session);
      }
      while (session.nextEvent());   // nothing to play them on
      return null;
    }
    const frame = world.update(session, this.tick, dt, time);
    if (!app.settings.shake) world.rig.shake = 0;
    if (frame) world.lastFrame = { ...frame, tick: this.tick };
    // between a round's message and its first snapshot there is the course, and nobody on it
    return world.lastFrame || { camera: world.rig.overview(session.round.level, time), figures: [], tick: this.tick };
  }

  leave() {
    this.session.leave();
    if (!this.session.local) {
      this.app.platform.forgetSeat();
    }
    this.app.platform.stayAwake(false);
  }
}
