import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, AUTO, resolveLanguage, useLanguage, t, playerName } from '../client/i18n/index.js';
import { HATS, EMOTE_COUNT, FIRST, LAST, DEFAULT_NAME, botName } from '../shared/looks.js';
import { ROUND_INFO } from '../shared/levels/index.js';
import { PRESETS } from '../client/render/quality.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const english = LANGUAGES.en.text;
const html = readFileSync(join(ROOT, 'public', 'index.html'), 'utf8');

function clientSource() {
  const read = (dir) => readdirSync(dir, { withFileTypes: true }).map((entry) => {
    if (entry.isDirectory()) return entry.name === 'i18n' ? '' : read(join(dir, entry.name));
    return entry.name.endsWith('.js') ? readFileSync(join(dir, entry.name), 'utf8') : '';
  }).join('\n');
  return read(join(ROOT, 'client'));
}

// the values an entry reads, found by calling it
function valuesOf(entry) {
  const used = new Set();
  const probe = new Proxy({}, { get: (target, name) => { used.add(name); return 2; } });
  return { text: entry(probe), used: [...used].sort() };
}

test('every language has every key, with the same values in it', () => {
  for (const [language, { text }] of Object.entries(LANGUAGES)) {
    assert.deepEqual(Object.keys(text).sort(), Object.keys(english).sort(), language);
    for (const [key, entry] of Object.entries(text)) {
      assert.equal(typeof entry, typeof english[key], `${language} ${key}`);
      if (typeof entry === 'string') {
        assert.ok(entry.trim(), `${language} ${key} is empty`);
        continue;
      }
      const got = valuesOf(entry);
      assert.doesNotMatch(got.text, /undefined|NaN/, `${language} ${key}`);
      assert.deepEqual(got.used, valuesOf(english[key]).used, `${language} ${key}`);
    }
  }
});

test('the page has no text without a key, and its English is the dictionary’s', () => {
  const exempt = /^(Enter|English|Svenska|Boilover|30|60|120|1 2 3 4)$/;
  const body = html.slice(html.indexOf('<body>')).replace(/<svg[\s\S]*?<\/svg>/g, '');
  for (const [, tag, text] of body.matchAll(/(<[^>]+>)([^<]+)/g)) {
    const words = text.trim().replace(/&#\d+;/g, '');
    if (!words || exempt.test(words)) continue;
    const key = /\sdata-t="([^"]+)"/.exec(tag)?.[1];
    assert.ok(key, `no key for "${words}"`);
    assert.equal(english[key], words, key);
  }
  for (const [tag] of html.matchAll(/<[^>]+>/g)) {
    for (const attribute of ['aria-label', 'placeholder']) {
      const value = new RegExp(`\\s${attribute}="([^"]+)"`).exec(tag)?.[1];
      if (!value || value === 'Boilover') continue;
      const key = new RegExp(`\\sdata-t-${attribute}="([^"]+)"`).exec(tag)?.[1];
      assert.ok(key, `no key for ${attribute}="${value}"`);
      assert.equal(english[key], value, key);
    }
  }
});

test('every key that is used exists, and every key that exists is used', () => {
  const source = clientSource(), used = new Set();
  for (const [, key] of html.matchAll(/\sdata-t(?:-[a-z-]+)?="([^"]+)"/g)) used.add(key);
  // quoted keys, in any namespace the dictionary has
  const spaces = [...new Set(Object.keys(english).map((key) => key.split('.')[0]))].join('|');
  for (const [, key] of source.matchAll(new RegExp(`'((?:${spaces})\\.[a-z0-9_.-]+)'`, 'g'))) {
    if (/\.(js|json|bin|png|css)$/.test(key)) continue;
    used.add(key);
  }
  // the ones put together at run time
  for (const hat of HATS) used.add(`hat.${hat.mesh ?? 'none'}`);
  for (let i = 0; i < EMOTE_COUNT; i++) used.add(`emote.${i}`);
  for (const key of ['body', 'trim']) used.add(`locker.${key}-colour`);
  for (const preset of Object.keys(PRESETS)) used.add(`preset.${preset}`);
  for (const { id } of ROUND_INFO) for (const part of ['name', 'goal', 'tip']) used.add(`round.${id}.${part}`);
  for (const [, reason] of /const KICKS = new Set\(\[(.*?)\]\)/.exec(source)[1].matchAll(/'([^']+)'/g)) {
    used.add(`kick.${reason}`);
    used.add(`kick.${reason}.detail`);
  }
  assert.deepEqual([...used].filter((key) => !(key in english)), [], 'used but missing');
  assert.deepEqual(Object.keys(english).filter((key) => !used.has(key)), [], 'never used');
});

test('automatic follows the browser’s order of languages', () => {
  assert.equal(resolveLanguage(AUTO, ['sv-SE', 'en']), 'sv');
  assert.equal(resolveLanguage(AUTO, ['en-GB', 'sv']), 'en');
  assert.equal(resolveLanguage(AUTO, ['de', 'SV-fi']), 'sv');
  assert.equal(resolveLanguage(AUTO, ['de']), 'en');
  assert.equal(resolveLanguage(AUTO, []), 'en');
  assert.equal(resolveLanguage('en', ['sv']), 'en');
  assert.equal(resolveLanguage('constructor', ['sv']), 'sv');
});

test('house kettles are renamed, people never', () => {
  const { first, last } = LANGUAGES.sv.botNames;
  assert.equal(first.length, FIRST.length);
  assert.equal(last.length, LAST.length);
  const names = Array.from({ length: 64 }, (_, id) => botName(id, first, last));
  assert.equal(new Set(names).size, 64);
  for (let i = 0; i < first.length; i++) {
    for (const word of last) assert.ok(`${first[i]} ${word}`.length <= 18, `${first[i]} ${word} would be cut`);
  }
  try {
    useLanguage('sv');
    assert.equal(playerName({ id: 3, bot: true, name: botName(3) }), names[3]);
    assert.equal(playerName({ id: 3, bot: false, name: botName(3) }), botName(3));
    assert.equal(playerName({ id: 3, bot: true, name: 'Åsa' }), 'Åsa', 'someone who left keeps their name');
    assert.equal(playerName({ id: 4, bot: false, name: DEFAULT_NAME }), 'Kittel');
    assert.equal(t('result.over', { round: () => t('round.tempest.name') }), 'Stormen är över');
  } finally {
    useLanguage('en');
  }
});
