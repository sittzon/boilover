// The HTML screens: one on top at a time, and what each shows. The app decides when.
import { ROOM, STATUS, BOTS_FILL, TICK_RATE } from '../../shared/config.js';
import { ENAMELS, HATS, EMOTE_COUNT } from '../../shared/looks.js';
import { ROUND_INFO, isFinal, botsBeside } from '../../shared/levels/index.js';
import { DIFFICULTY_NAMES } from '../../shared/levels/difficulty.js';
import { $, element, cssColor, setHidden } from './dom.js';
import { roundText, playerName } from '../i18n/index.js';
import { say, sayAttribute, plain } from './text.js';

// by difficulty: with falling off, and without
const RULES_TEXT = [
  ['lobby.rules-easy', 'lobby.rules-easy-safe'],
  ['lobby.rules-medium', 'lobby.rules-medium-safe'],
  ['lobby.rules-hard', 'lobby.rules-hard-safe'],
];

export class Screens {
  // actions: name -> handler(dataset); onLook(look); onSetting(key, value)
  constructor({ actions, onLook, onSetting, onJoin, onBots, onClick }) {
    this.all = [...document.querySelectorAll('.screen')];
    this.lobby = { joined: false };
    this.current = null;
    this.onLook = onLook;
    document.addEventListener('click', (event) => {
      const button = event.target.closest('button');
      if (!button) return;
      onClick();
      const { action } = button.dataset;
      if (action) actions[action]?.(button.dataset);
      // or Space would press it again in play
      if (event.detail) button.blur();
    });
    $('join-form').addEventListener('submit', (event) => {
      event.preventDefault();
      onJoin($('party-code').value.trim().toUpperCase());
    });
    this.settingInputs = [...document.querySelectorAll('[data-setting]')];
    for (const input of this.settingInputs) {
      const read = () => (input.type === 'checkbox' ? input.checked : input.type === 'range' ? Number(input.value) : input.value);
      input.addEventListener(input.type === 'range' ? 'input' : 'change', () => onSetting(input.dataset.setting, read()));
      input.addEventListener('change', () => input.blur());
    }
    const count = $('lobby-bots-count');
    count.addEventListener('input', () => this.showBotCount());
    count.addEventListener('change', () => {       // once, at the end of a drag
      onBots(Number(count.value));
      count.blur();
    });
    this.buildLocker();
    this.buildRounds();
    this.buildEmotes();
  }

  buildLocker() {
    this.choices = {};
    for (const key of ['body', 'trim', 'hat']) {
      const list = key === 'hat' ? HATS : ENAMELS;
      const holder = document.querySelector(`[data-pick="${key}"]`);
      this.choices[key] = list.map((value, i) => {
        const button = element('button', { type: 'button' });
        if (key === 'hat') {
          say(button, `hat.${value.mesh ?? 'none'}`);
        } else {
          button.style.background = cssColor(value);
          sayAttribute(button, 'aria-label', `locker.${key}-colour`, { n: i + 1 });
        }
        button.addEventListener('click', () => this.onLook({ [key]: i }));
        holder.append(button);
        return button;
      });
    }
  }

  buildRounds() {
    ROUND_INFO.forEach((info, i) => {
      const name = element('strong'), goal = element('small');
      say(name, `round.${info.id}.name`);
      say(goal, `round.${info.id}.goal`);
      const button = element('button', {}, element('b', { textContent: i + 1 }), name, goal);
      button.dataset.action = 'practice-round';
      button.dataset.round = i;
      $('round-list').append(element('li', {}, button));
    });
  }

  buildEmotes() {
    for (let i = 0; i < EMOTE_COUNT; i++) {
      const button = element('button');
      say(button, `emote.${i}`);
      button.dataset.action = 'emote';
      button.dataset.emote = i;
      $('emote-list').append(button);
    }
  }

  show(id) {
    if (this.current === id) return;
    this.current = id;
    for (const screen of this.all) setHidden(screen, screen.id !== id);
    if (!id) document.activeElement?.blur?.();
  }

  get root() { return this.current ? $(this.current) : null; }

  get defaultControl() {
    const root = this.root;
    if (!root) return null;
    return [...root.querySelectorAll('[data-default], .primary')].find((el) => !el.hidden) || null;
  }

  fillSettings(settings) {
    for (const input of this.settingInputs) {
      const value = settings[input.dataset.setting];
      if (input.type === 'checkbox') input.checked = !!value;
      else input.value = value;
    }
  }

  fillLook(look) {
    for (const [key, buttons] of Object.entries(this.choices)) {
      buttons.forEach((button, i) => {
        button.classList.toggle('on', i === look[key]);
        button.setAttribute('aria-pressed', String(i === look[key]));
      });
    }
  }

  fillLobby(session) {
    const { roster, kind, code, id } = session, people = [...roster.players.values()].filter((p) => !p.bot);
    const isPrivate = kind === ROOM.PRIVATE, solo = kind === ROOM.SOLO, joined = roster.players.has(id);
    const { bots } = roster, house = botsBeside(bots, people.length), mine = session.ready;
    say($('lobby-title'), isPrivate ? 'party.title' : solo ? 'title.solo' : 'lobby.waiting');
    setHidden($('lobby-code'), !isPrivate);
    plain($('lobby-code-text'), code);

    setHidden($('lobby-field'), !joined);
    say($('lobby-summary'), 'lobby.summary', { people: people.length, bots: house, total: people.length + house });
    setHidden($('lobby-bots'), !session.isHost);
    setHidden($('lobby-chooser'), session.isHost || !roster.players.has(roster.host));
    say($('lobby-chooser'), 'lobby.chooser');
    const mode = bots === 0 ? 'none' : bots === BOTS_FILL ? 'fill' : 'some';
    for (const each of ['none', 'some', 'fill']) {
      const button = $(`lobby-bots-${each}`);
      button.classList.toggle('on', each === mode);
      button.setAttribute('aria-pressed', String(each === mode));
    }
    setHidden($('lobby-some'), mode !== 'some');
    const count = $('lobby-bots-count');
    if (mode === 'some' && document.activeElement !== count) {
      count.value = bots;
      this.showBotCount();
    }

    const { difficulty, noFall } = roster.rules;
    setHidden($('lobby-rules'), !session.isHost);
    for (let level = 0; level < DIFFICULTY_NAMES.length; level++) {
      const button = $(`lobby-level-${level}`);
      button.classList.toggle('on', level === difficulty);
      button.setAttribute('aria-pressed', String(level === difficulty));
    }
    $('lobby-no-fall').setAttribute('aria-checked', String(noFall));
    say($('lobby-rules-summary'), RULES_TEXT[difficulty][noFall ? 1 : 0]);

    const ok = $('lobby-ready');
    setHidden(ok, !joined);
    say(ok, mine ? 'lobby.unready' : 'lobby.ready');
    ok.classList.toggle('primary', !mine);
    this.lobby = {
      short: !session.local && people.length + house < 2,
      waiting: people.filter((p) => !p.ready || !p.online).length,
      mine, solo, joined,
    };
    $('lobby-people').replaceChildren(...people.map((p) => {
      const dot = element('i');
      dot.style.background = cssColor(ENAMELS[p.look.body]);
      const label = element('span');
      const tag = p.id === id ? (p.id === roster.host ? 'lobby.you-host' : 'lobby.you') : p.id === roster.host ? 'lobby.host-tag' : '';
      if (tag && people.length > 1) say(label, tag, { name: () => playerName(p) });
      else if (p.id === id) say(label, 'lobby.you', { name: () => playerName(p) });
      else plain(label, playerName(p));
      const state = element('em');
      say(state, !p.online ? 'lobby.away' : p.ready ? 'lobby.is-ready' : 'lobby.not-ready');
      return element('li', { className: p.ready && p.online ? 'ready' : '' }, dot, label, state);
    }));
  }

  showBotCount() {
    plain($('lobby-bots-number'), $('lobby-bots-count').value);
  }

  updateLobby(session) {
    const { short, waiting, mine, solo, joined } = this.lobby, node = $('lobby-detail');
    const timer = session.latest?.timer ?? 0;
    if (!joined) say(node, 'lobby.joining');
    else if (short) say(node, 'lobby.short');
    else if (solo) say(node, 'lobby.solo');
    else if (!waiting) say(node, 'lobby.starting', { seconds: Math.max(1, Math.ceil(timer / TICK_RATE)) });
    else if (mine) say(node, 'lobby.waiting-for', { n: waiting });
    else say(node, 'lobby.press');
  }

  fillResult(session) {
    const { round, latest, id, kind } = session, me = latest.players.get(id);
    const practice = kind === ROOM.PRACTICE, solo = kind === ROOM.SOLO;
    const through = me?.status === STATUS.QUALIFIED, out = !!me && !through;
    const last = isFinal(round.index);
    const name = () => roundText(round.level.id, 'name');
    if (through) say($('result-title'), last ? 'banner.won' : 'banner.through');
    else if (out) say($('result-title'), 'banner.out');
    else say($('result-title'), 'result.over', { round: name });
    say($('result-detail'), 'result.detail', { n: latest.qualified, total: round.ids.length, round: name });
    const panel = $('result').firstElementChild;
    panel.classList.toggle('good', !!through);
    panel.classList.toggle('bad', out);

    setHidden($('result-next'), !solo || out);
    say($('result-next'), last ? 'result.podium' : 'result.next');
    setHidden($('result-retry'), !((solo && out) || practice));
    say($('result-retry'), practice && through ? 'common.play-again' : 'common.retry-round');
    setHidden($('result-watch'), !(solo && out));
    setHidden($('result-rounds'), !practice);
    setHidden($('result-leave'), !(out || practice || !me));

    const lids = round.ids.map((pid) => {
      const lid = element('li', { className: pid === id ? 'me' : '', title: playerName(session.roster.players.get(pid)) });
      lid.style.background = cssColor(ENAMELS[session.roster.players.get(pid)?.look.body ?? 0]);
      return lid;
    });
    $('result-lids').replaceChildren(...lids);
    // off they come, one after another
    let k = 0;
    round.ids.forEach((pid, i) => {
      if (latest.players.get(pid)?.status === STATUS.QUALIFIED) return;
      lids[i].style.transitionDelay = `${0.25 + k++ * 0.025}s`;
      setTimeout(() => lids[i].classList.add('gone'), 30);
    });
  }

  nameLids(session) {
    const { children } = $('result-lids');
    session.round?.ids.forEach((pid, i) => {
      if (children[i]) children[i].title = playerName(session.roster.players.get(pid));
    });
  }

  fillPodium(session) {
    const winner = session.latest.winner, won = winner === session.id;
    const player = session.roster.players.get(winner), title = $('podium-title');
    if (won) say(title, 'podium.won');
    else if (player) say(title, 'podium.wins', { name: () => playerName(player) });
    else say(title, 'podium.nobody');
    const n = session.roster.players.size;       // everyone who started, house kettles too
    if (!won) say($('podium-detail'), 'podium.detail');
    else if (n > 1) say($('podium-detail'), 'podium.won-detail', { n });
    else say($('podium-detail'), 'podium.won-alone');
    setHidden($('podium-again'), session.kind === ROOM.PRIVATE && !session.isHost);
  }

  fillPause(session) {
    setHidden($('pause-retry'), !session.local || session.status === null);
    say($('pause-title'), session.local ? 'pause.paused' : 'pause.title');
  }

  // title, detail: keys
  notice({ title, detail, solo = false }) {
    say($('notice-title'), title);
    say($('notice-detail'), detail);
    setHidden($('notice-solo'), !solo);
    this.show('notice');
  }

  toast(key, values) {
    const node = $('toast');
    say(node, key, values);
    node.hidden = false;
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => { node.hidden = true; }, 3000);
  }
}
