// Which language is on, and text by key. No DOM: the interface side is client/ui/text.js.
import { botName, DEFAULT_NAME } from '../../shared/looks.js';
import { en } from './en.js';
import { sv, svBotNames } from './sv.js';

export const LANGUAGES = { en: { text: en }, sv: { text: sv, botNames: svBotNames } };
export const AUTO = 'auto';
const FALLBACK = 'en';

let current = FALLBACK;

// choice: a language, or AUTO for the first of the browser's languages there is a translation for
export function resolveLanguage(choice, preferred = globalThis.navigator?.languages || []) {
  if (Object.hasOwn(LANGUAGES, choice)) return choice;
  for (const tag of preferred) {
    const base = String(tag).toLowerCase().split('-')[0];
    if (Object.hasOwn(LANGUAGES, base)) return base;
  }
  return FALLBACK;
}

export function useLanguage(language) {
  current = Object.hasOwn(LANGUAGES, language) ? language : FALLBACK;
}

export const language = () => current;

// A value may be a function, called each time, so that what is put in (a round's name, say) changes language too.
export function t(key, values = {}) {
  const entry = LANGUAGES[current].text[key] ?? en[key] ?? key;
  if (typeof entry !== 'function') return entry;
  const resolved = {};
  for (const [name, value] of Object.entries(values)) resolved[name] = typeof value === 'function' ? value() : value;
  return entry(resolved);
}

export const roundText = (id, part) => t(`round.${id}.${part}`);

// People keep their names. The stand-in name and the house kettles' names are ours, so they are translated.
export function playerName(player) {
  if (!player) return '';
  if (player.name === DEFAULT_NAME) return t('name.default');
  const names = LANGUAGES[current].botNames;
  // by flag and by name: someone who left mid-show is a bot with their own name
  if (names && player.bot && player.name === botName(player.id)) return botName(player.id, names.first, names.last);
  return player.name;
}
