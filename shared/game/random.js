// Randomness that must not be guessable (tokens, codes) or repeat (seeds). Web Crypto is in Node and in workers.
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0];

export function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => CODE_LETTERS[b % CODE_LETTERS.length]).join('');
}
