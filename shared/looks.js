// Cosmetics, and the names of the house kettles that fill a show up to 64.
export const ENAMELS = [
  0xe2553f, 0x1f8a8c, 0x2c5bb0, 0xf2c14e, 0x4e9a55, 0xd9774a, 0xf1dfbf, 0x8a63d2,
  0x9fd8bf, 0xd8649f, 0x8fbfe0, 0xa9c24a, 0xf08a5d, 0xc08a5a, 0xb8a6d9, 0xf4f8f2,
];
// what they are called is the client's business: client/i18n
export const HATS = [
  { mesh: null }, { mesh: 'hat_chef' }, { mesh: 'hat_topper' }, { mesh: 'hat_prop' },
  { mesh: 'hat_cozy' }, { mesh: 'hat_daisy' }, { mesh: 'hat_goggles' }, { mesh: 'hat_party' },
];
export const EMOTE_COUNT = 4;
export const DEFAULT_NAME = 'Kettle';   // what goes on the wire; each client shows it in its own language

export const FIRST = ['Earl', 'Chai', 'Oolong', 'Percy', 'Brassy', 'Simmer', 'Copper', 'Darjeel', 'Whistlin', 'Dented', 'Rusty',
  'Minty', 'Puff', 'Scald', 'Lemon', 'Biscuit', 'Tannin', 'Sencha', 'Rooibos', 'Crumpet', 'Steamy', 'Clatter'];
export const LAST = ['Spout', 'Lid', 'Dregs', 'Gasket', 'Bubbles', 'Nozzle', 'Crock', 'Valve', 'Sip', 'Rivet', 'Limescale',
  'Brew', 'Puddle', 'Flask', 'Boiler', 'Saucer', 'Strainer', 'Wick', 'Scone'];

export function cleanName(raw) {
  const plain = String(raw || '')
    .replace(/[^\p{L}\p{M}\p{N} _.'-]/gu, '')   // marks are part of the letters in many scripts
    .replace(/(\p{M}{3})\p{M}+/gu, '$1')         // but not a tower of them
    .replace(/\s+/g, ' ').trim();
  return [...plain].slice(0, 16).join('').trim() || DEFAULT_NAME;
}

export function cleanLook(look) {
  const pick = (v, n) => (Number.isInteger(v) && v >= 0 && v < n ? v : 0);
  return { body: pick(look.body, ENAMELS.length), trim: pick(look.trim, ENAMELS.length), hat: pick(look.hat, HATS.length) };
}

// distinct for every id below first x last; a client can give another language's lists
export function botName(id, first = FIRST, last = LAST) {
  return `${first[id % first.length]} ${last[(id + Math.floor(id / first.length) * 7) % last.length]}`.slice(0, 18);
}

export function botIdentity(id, rng) {
  const name = botName(id);
  const body = Math.floor(rng() * ENAMELS.length), trim = (body + 1 + Math.floor(rng() * (ENAMELS.length - 1))) % ENAMELS.length;
  return { name, look: { body, trim, hat: rng() < 0.3 ? 0 : 1 + Math.floor(rng() * (HATS.length - 1)) } };
}
