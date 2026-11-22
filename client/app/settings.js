// What is kept on the device.
import { cleanLook, ENAMELS, HATS } from '../../shared/looks.js';
import { AUTO, LANGUAGES } from '../i18n/index.js';

const KEY = 'boilover.settings';
const DEFAULTS = {
  language: AUTO, quality: 'auto', fps: 'auto', cameraAssist: 'auto', sensitivity: 1, music: 0.6, effects: 0.8,
  invert: false, names: true, shake: !matchMedia('(prefers-reduced-motion: reduce)').matches, haptics: true, perf: false,
  name: '', look: null,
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
  settings.look = cleanLook(settings.look || randomLook());
  return settings;
}

export function saveSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* no storage */ }
}
