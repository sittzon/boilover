// Text in the page that follows the language. An element remembers its key, as data-t in the HTML or through say(),
// so changing language is one pass over the page and nothing has to be rebuilt.
import { t, language } from '../i18n/index.js';
import { setText } from './dom.js';

const ATTRIBUTES = ['aria-label', 'placeholder', 'title', 'content'];
const values = new WeakMap();   // element -> slot -> the values its text was given

const slotValues = (node, slot) => values.get(node)?.[slot];

function remember(node, slot, given) {
  let slots = values.get(node);
  if (!slots) values.set(node, slots = {});
  slots[slot] = given;
}

export function say(node, key, given) {
  if (node.getAttribute('data-t') !== key) node.setAttribute('data-t', key);
  remember(node, 'text', given);
  setText(node, t(key, given));
}

export function sayAttribute(node, attribute, key, given) {
  node.setAttribute(`data-t-${attribute}`, key);
  remember(node, attribute, given);
  node.setAttribute(attribute, t(key, given));
}

// text with nothing to translate (a name, a number), in a place that may have had a key
export function plain(node, text) {
  if (node.hasAttribute('data-t')) node.removeAttribute('data-t');
  setText(node, text);
}

export function localize(root = document) {
  document.documentElement.lang = language();
  for (const node of root.querySelectorAll('[data-t]')) setText(node, t(node.getAttribute('data-t'), slotValues(node, 'text')));
  for (const attribute of ATTRIBUTES) {
    for (const node of root.querySelectorAll(`[data-t-${attribute}]`)) {
      node.setAttribute(attribute, t(node.getAttribute(`data-t-${attribute}`), slotValues(node, attribute)));
    }
  }
}
