// Each language on real screens, at phone, short and desktop sizes: the wrong language's text left over, text that
// does not fit, HUD pieces on top of each other. node tools/playtest/language.js <out dir> [language=sv]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGameServer } from '../../server/main.js';
import { PHASE } from '../../shared/config.js';
import { ROUND_INFO } from '../../shared/levels/index.js';
import { LANGUAGES } from '../../client/i18n/index.js';
import { launch, AUTOPILOT } from './browser.js';

const [out = 'shots', language = 'sv'] = process.argv.slice(2);
const SIZES = { small: [320, 568, true], phone: [390, 844, true], short: [667, 375, true], desktop: [1280, 720, false] };
const english = LANGUAGES.en.text, target = LANGUAGES[language].text;
// English text that differs in this language, so it must not be on screen
const foreign = language === 'en' ? [] : Object.entries(english)
  .filter(([key, value]) => typeof value === 'string' && value.length > 3 && value !== target[key] && !Object.values(target).includes(value))
  .map(([, value]) => value);

mkdirSync(out, { recursive: true });
const game = await createGameServer({ port: 0, dev: true, log: () => {} });
let problems = 0, looked = 0;

const audit = `(() => {
  const found = [], foreign = new Set(${JSON.stringify(foreign)});
  const visible = (el) => el.getClientRects().length && !el.closest('[hidden]') && getComputedStyle(el).visibility !== 'hidden';
  const box = (el) => el.getBoundingClientRect();
  for (const el of document.querySelectorAll('body *:not(script):not(svg):not(svg *)')) {
    if (!visible(el)) continue;
    const own = [...el.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
    for (const value of [...own.map((n) => n.textContent.trim()), el.getAttribute('placeholder'), el.getAttribute('aria-label')]) {
      if (value && foreign.has(value)) found.push('untranslated: ' + value);
    }
    if (!own.length || el.tagName === 'OPTION') continue;
    const text = own.map((n) => n.textContent.trim()).join(' ');
    const range = document.createRange();
    range.selectNodeContents(el);
    const t = range.getBoundingClientRect();
    if (t.left < -1 || t.right > innerWidth + 1) found.push('off screen: ' + text);
    // the nearest box that should hold it
    const holder = el.closest('button, .panel, .clock, .through, .objective, .round-card, .play-about, .result, .winner, .touch-jump, .touch-blast, li, .watch span');
    if (holder && !el.closest('.table-scroll')) {
      const h = box(holder);
      if (t.left < h.left - 1 || t.right > h.right + 1) found.push('spills out: ' + text);
    }
  }
  for (const select of document.querySelectorAll('select')) {
    if (!visible(select)) continue;
    const style = getComputedStyle(select), g = document.createElement('canvas').getContext('2d');
    g.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
    const room = box(select).width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - 14;
    const text = select.selectedOptions[0].textContent;
    if (g.measureText(text).width > room) found.push('select cuts: ' + text);
  }
  const hud = ['.objective', '.clock', '.through', '.menu-button', '.heat', '.touch-jump', '.touch-blast', '.pressure', '.watch', '.round-card']
    .map((s) => document.querySelector(s)).filter((el) => el && visible(el));
  if (!document.querySelector('.screen:not([hidden])')) {
    for (let i = 0; i < hud.length; i++) for (let j = i + 1; j < hud.length; j++) {
      const a = box(hud[i]), b = box(hud[j]);
      if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) {
        found.push('overlap: ' + hud[i].classList[0] + ' / ' + hud[j].classList[0]);
      }
    }
  }
  return [...new Set(found)];
})()`;

for (const [size, [width, height, mobile]] of Object.entries(SIZES)) {
  const page = await launch({ width, height, mobile });
  const look = async (name, wait = 500) => {
    await page.sleep(wait);
    await page.screenshot(join(out, `${language}-${size}-${name}.jpg`));
    looked++;
    for (const problem of await page.evaluate(audit)) {
      problems++;
      console.log(`${size.padEnd(8)} ${name.padEnd(12)} ${problem}`);
    }
  };
  const run = (code) => page.evaluate(`${code}; true`);
  try {
    await page.open(`http://localhost:${game.port}/`);
    await run(`BOILOVER.changeSetting('language', '${language}'); BOILOVER.screens.fillSettings(BOILOVER.settings); BOILOVER.changeSetting('quality', 'low')`);
    await look('title', 1500);
    for (const screen of ['locker', 'practice', 'party', 'settings', 'help']) {
      await run(`BOILOVER.open('${screen}')`);
      await look(screen);
      await run('BOILOVER.back()');
    }
    await run("BOILOVER.screens.notice({ title: 'kick.busy', detail: 'kick.busy.detail', solo: true })");
    await look('notice');
    await run("BOILOVER.screens.show('title'); BOILOVER.screens.toast('party.bad-code')");
    await look('toast');
    await run('BOILOVER.begin({ kind: 1, fresh: true })');
    await look('lobby', 1500);
    await run("document.getElementById('lobby-bots-some').click()");
    await look('lobby-some', 900);
    await run("document.getElementById('lobby-bots-none').click()");
    await page.sleep(500);
    await run("document.getElementById('lobby-ready').click()");
    await look('lobby-alone', 900);
    await run('BOILOVER.toTitle()');
    await run('BOILOVER.begin({ kind: 2 })');
    await look('lobby-solo', 1500);
    await run("document.getElementById('lobby-bots-fill').click()");
    await page.sleep(400);
    await run('BOILOVER.toTitle()');
    await page.evaluate(AUTOPILOT);
    for (const [round, info] of ROUND_INFO.entries()) {
      await run(`BOILOVER.begin({ kind: 3, round: ${round} })`);
      await look(`intro-${round}`, 1700);
      await run('BOILOVER.show.session.skip()');
      await look(`play-${round}`, info.kind === 'score' ? 5000 : 4000);
    }
    await run('BOILOVER.show.openMenu()');
    await look('pause');
    await run('BOILOVER.show.closeMenu()');
    // every way a round can end
    await run(`(() => {
      const { session } = BOILOVER.show, snap = session.latest, kind = session.kind;
      BOILOVER.show.refreshScreen = () => {};
      session.kind = 2;
      snap.players.get(session.id).status = 2;
      BOILOVER.screens.fillResult(session);
      BOILOVER.screens.show('result');
    })()`);
    await look('result', 900);
    await run(`BOILOVER.show.session.latest.phase = ${PHASE.PODIUM}; BOILOVER.show.session.latest.winner = [...BOILOVER.show.session.roster.players.keys()][5]; BOILOVER.screens.fillPodium(BOILOVER.show.session); BOILOVER.screens.show('podium')`);
    await look('podium');
    if (page.errors.length) {
      problems++;
      console.log(`${size} page errors: ${[...new Set(page.errors)].slice(0, 5).join(' | ')}`);
    }
  } catch (error) {
    problems++;
    console.log(`${size}: ${error.message}`);
  } finally {
    await page.close();
  }
}

await game.close();
console.log(`${language}: ${looked} screens, ${problems} problems`);
process.exit(problems ? 1 : 0);
