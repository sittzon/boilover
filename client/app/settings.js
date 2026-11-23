// What is kept on the device.
import { cleanLook, ENAMELS, HATS } from '../../shared/looks.js';
import { BOTS_FILL, MAX_PLAYERS } from '../../shared/config.js';
import { AUTO, LANGUAGES } from '../i18n/index.js';
import { DIFFICULTY, cleanRules } from '../../shared/levels/difficulty.js';

const KEY = 'boilover.settings';
const DEFAULTS = {
  language: AUTO, quality: 'auto', fps: 'auto', cameraAssist: 'auto', sensitivity: 1, music: 0.6, effects: 0.8,
  invert: false, names: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, haptics: true, perf: false,
  name: '', look: null,
  bots: BOTS_FILL, someBots: 7,     // for lobbies this player opens
  difficulty: DIFFICULTY.EASY, noFall: false,
};

const pick = (n) => Math.floor(Math.random() * n);

export function randomLook() {
  const body = pick(ENAMELS.length);
  return { body, trim: (body + 1 + pick(ENAMELS.length - 1)) % ENAMELS.length, hat: pick(HATS.length) };
}

export function loadSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY)) || {}; } catch { /* none, or no storage */ }
  const settings = { ...DEFAULTS, ...saved };
  if (!Object.hasOwn(LANGUAGES, settings.language)) settings.language = AUTO;
  const count = (n) => Number.isInteger(n) && n >= 0 && n < MAX_PLAYERS;
  if (!count(settings.bots)) settings.bots = BOTS_FILL;
  if (!count(settings.someBots) || !settings.someBots) settings.someBots = DEFAULTS.someBots;
  if (![0, 1, 2].includes(settings.difficulty)) settings.difficulty = DEFAULTS.difficulty;
  Object.assign(settings, cleanRules(settings));
  settings.look = cleanLook(settings.look || randomLook());
  return settings;
}

export function saveSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* no storage */ }
}
