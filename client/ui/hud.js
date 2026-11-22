// The in-round overlay.
import { PHASE, STATUS, TICK_RATE, PHYS, COUNTDOWN_TICKS, ROOM, E } from '../../shared/config.js';
import { KIND } from '../../shared/levels/builder.js';
import { HOB } from '../../shared/levels/hot-plates.js';
import { ROUND_INFO, isFinal } from '../../shared/levels/index.js';
import { $, element, setText, setHidden } from './dom.js';
import { t, roundText, playerName } from '../i18n/index.js';
import { say, plain } from './text.js';

const FEED_MAX = 4;
const FEED_MS = 3500;
const heatPercent = (score) => Math.min(100, Math.floor((score / HOB.target) * 100));

export class Hud {
  constructor(isTouch) {
    this.root = $('hud');
    this.isTouch = isTouch;
    this.part = {};
    for (const node of this.root.querySelectorAll('[data-hud]')) this.part[node.dataset.hud] = node;
    this.bannerUntil = 0;
    this.pressure = -1;
    this.lastHeat = -1;
  }

  show(on) { setHidden(this.root, !on); }

  setRound(round, kind) {
    const p = this.part, { level, index, target } = round;
    say(p.name, `round.${level.id}.name`);
    say(p.goal, `round.${level.id}.goal`);
    if (kind === ROOM.PRACTICE) say(p['card-no'], 'hud.practice');
    else say(p['card-no'], 'hud.round', { n: index + 1, total: ROUND_INFO.length });
    say(p['card-name'], `round.${level.id}.name`);
    const goal = () => roundText(level.id, 'goal');
    this.final = isFinal(index);
    const alone = round.ids.length === 1;
    if (alone) say(p['card-goal'], 'hud.card-alone', { goal });
    else if (this.final) say(p['card-goal'], 'hud.card-final', { goal });
    else if (target >= round.ids.length) say(p['card-goal'], 'hud.card-open', { goal });
    else say(p['card-goal'], 'hud.card-goal', { goal, target, total: round.ids.length });
    say(p['card-tip'], `round.${level.id}.tip`);
    setHidden(p['card-skip'], kind !== ROOM.SOLO && kind !== ROOM.PRACTICE);
    p.feed.replaceChildren();
    this.bannerUntil = 0;
    this.level = level;
  }

  banner(key, tone, seconds = 3) {
    const { banner } = this.part;
    say(banner, key);
    banner.className = `banner ${tone}`;
    this.bannerUntil = performance.now() + seconds * 1000;
  }

  event(event, session) {
    const { players } = session.roster;
    const mine = event.a === session.id, person = players.get(event.a);
    const name = () => (person ? playerName(person) : t('name.someone'));
    if (event.type === E.QUALIFY) {
      if (mine) this.banner(this.final ? 'banner.won' : 'banner.through', 'good');
      if (mine) this.push('feed.you-through', true);
      else if ((person && !person.bot) || event.b <= 3) this.push('feed.through', false, { name });
    } else if (event.type === E.OUT) {
      if (mine) this.banner('banner.out', 'bad');
      const survival = this.level?.kind === KIND.SURVIVAL;
      if (mine) this.push('feed.you-out', true);
      else if (survival) this.push('feed.out', false, { name });
    } else if (event.type === E.BASH && mine) {
      const hit = players.get(event.b);
      this.push('feed.blasted', true, { name: () => (hit ? playerName(hit) : t('name.someone-object')) });
    }
  }

  push(key, mine, values) {
    const { feed } = this.part, item = element('li', { className: mine ? 'mine' : '' });
    say(item, key, values);
    feed.append(item);
    while (feed.children.length > FEED_MAX) feed.firstElementChild.remove();
    setTimeout(() => item.remove(), FEED_MS);
  }

  update(session, tick, { locked, watching, menuUp }) {
    const p = this.part, { latest: snap, round } = session;
    if (!snap || !round) return;
    const inRound = session.phase === PHASE.ROUND;
    const intro = inRound && tick < -COUNTDOWN_TICKS;
    const playing = session.playing;

    setHidden(p.card, !intro || menuUp);
    const counting = inRound && !menuUp && tick >= -COUNTDOWN_TICKS && tick < TICK_RATE * 0.8;
    setHidden(p.countdown, !counting);
    if (counting) {
      if (tick < 0) plain(p.countdown, Math.min(3, Math.ceil(-tick / TICK_RATE)));
      else say(p.countdown, 'hud.go');
    }
    setHidden(p.banner, menuUp || !inRound || performance.now() > this.bannerUntil);

    const left = inRound ? Math.ceil(snap.timer / TICK_RATE) : 0;
    setText(p.time, `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`);
    p.time.parentElement.classList.toggle('late', inRound && left <= 10);

    if (this.final && round.level.kind === KIND.SCORE) {
      // "0 / 1 through" says nothing: show the score to beat
      let lead = 0;
      for (const player of snap.players.values()) lead = Math.max(lead, player.score);
      setText(p.count, `${heatPercent(lead)}%`);
      say(p['count-label'], 'hud.leader');
    } else {
      const standing = round.level.kind === KIND.SURVIVAL;
      setText(p.count, `${standing ? snap.playing : snap.qualified} / ${standing ? round.ids.length : snap.target}`);
      say(p['count-label'], standing ? 'hud.standing' : 'hud.through');
    }

    const scoring = round.level.kind === KIND.SCORE && playing && !intro;
    setHidden(p.heat, !scoring);
    if (scoring) {
      const score = snap.players.get(session.id)?.score ?? 0;
      if (score !== this.lastHeat) {
        this.lastHeat = score;
        p['heat-fill'].style.transform = `scaleX(${Math.min(1, score / HOB.target)})`;
        say(p['heat-text'], 'hud.heat', { percent: heatPercent(score) });
      }
    }

    setHidden(p.pressure, !playing || intro);
    if (playing) this.showPressure(session.me.body.charge / PHYS.chargeTicks);
    setHidden(p['lock-hint'], this.isTouch || locked || !playing || menuUp || intro);

    const watch = inRound && !intro && !playing && !menuUp;
    setHidden(p.watch, !watch);
    if (watch) {
      const watched = session.roster.players.get(watching);
      if (watched) plain(p['watch-name'], playerName(watched));
      else say(p['watch-name'], 'hud.watching');
      setHidden(p['watch-skip'], !session.local);
      setHidden(p['watch-retry'], !session.local || session.status !== STATUS.OUT);
    }
  }

  showPressure(value) {
    const rounded = Math.round(value * 50) / 50;
    if (rounded === this.pressure) return;
    this.pressure = rounded;
    const p = this.part;
    p.pressure.classList.toggle('ready', rounded >= 1);
    p['pressure-fill'].style.strokeDashoffset = String(100 - rounded * 100);
    p['pressure-needle'].style.transform = `rotate(${-130 + rounded * 260}deg)`;
  }

  showPerf(text) {
    setHidden(this.part.perf, !text);
    if (text) setText(this.part.perf, text);
  }
}
