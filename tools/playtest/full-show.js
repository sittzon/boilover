// A whole show in a real browser, title to podium and round again: node tools/playtest/full-show.js <out dir> [solo|online] [retries]
// The autopilot plays; when it goes out it retries the round (solo), or watches to the end.
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGameServer } from '../../server/main.js';
import { PHASE, STATUS, seconds } from '../../shared/config.js';
import { launch, AUTOPILOT, PRESS_OK } from './browser.js';

const [out = 'shots', mode = 'solo', retries = '3'] = process.argv.slice(2);
const RETRIES = Number(retries), LIMIT_MS = 16 * 60 * 1000;
mkdirSync(out, { recursive: true });
const game = await createGameServer({ port: 0, dev: true, log: () => {}, roomOptions: { lobbyTicks: seconds(2) } });
const page = await launch({ width: 1280, height: 720 });
let ok = false;

try {
  await page.open(`http://localhost:${game.port}/`);
  await page.evaluate("BOILOVER.changeSetting('cameraAssist', 'on'); true");
  await page.evaluate(AUTOPILOT);
  await page.evaluate(`document.querySelector('[data-action="${mode === 'online' ? 'play' : 'solo'}"]').click(); true`);
  const began = Date.now();
  let seen = '', tries = 0, roundIndex = -1;
  while (Date.now() - began < LIMIT_MS) {
    await page.sleep(1000);
    const state = await page.evaluate(`(() => {
      const s = BOILOVER.show?.session;
      if (!s) return null;
      return { phase: s.phase, index: s.round?.index ?? -1, seed: s.round?.seed, status: s.status, screen: BOILOVER.screens.current,
        qualified: s.latest?.qualified, target: s.latest?.target, winner: s.roster.players.get(s.latest?.winner)?.name, mine: s.latest?.winner === s.id };
    })()`);
    if (!state) throw new Error('the show went away');
    if (state.qualified === undefined && state.phase !== PHASE.LOBBY) continue;   // between a round's message and its first snapshot
    if (state.index !== roundIndex) {
      roundIndex = state.index;
      tries = 0;
    }
    if (state.phase === PHASE.LOBBY && state.screen === 'lobby') await page.evaluate(PRESS_OK);
    const key = `${state.phase}:${state.index}:${state.seed}`;
    if (key === seen) continue;
    seen = key;
    const at = `${Math.round((Date.now() - began) / 1000)}s`;
    if (state.phase === PHASE.RESULT) {
      await page.sleep(1400);
      await page.screenshot(join(out, `${mode}-result-${state.index}-${tries}.jpg`));
      const through = state.status === STATUS.QUALIFIED;
      console.log(`${at} round ${state.index + 1}: ${through ? 'through' : state.status === null ? 'watching' : 'out'} (${state.qualified}/${state.target})`);
      if (mode === 'solo') {
        const retry = state.status === STATUS.OUT && tries < RETRIES;
        if (retry) tries++;
        const button = retry ? 'result-retry' : state.status === STATUS.OUT ? 'result-watch' : 'result-next';
        await page.evaluate(`document.getElementById('${button}').click(); true`);
      }
    } else if (state.phase === PHASE.PODIUM || (state.phase === PHASE.OVER && state.screen === 'podium')) {
      await page.sleep(3000);
      await page.screenshot(join(out, `${mode}-podium.jpg`));
      console.log(`${at} podium: ${state.winner}${state.mine ? ' (the player)' : ''}`);
      await page.evaluate("document.querySelector('[data-action=\"again\"]').click(); true");
      await page.sleep(2000);
      await page.evaluate(PRESS_OK);
      await page.sleep(6000);
      const again = await page.evaluate('({ phase: BOILOVER.show.session.phase, index: BOILOVER.show.session.round?.index })');
      console.log(`play again: phase ${again.phase}, round ${again.index + 1}`);
      ok = again.phase === PHASE.ROUND && again.index === 0;
      break;
    } else if (state.phase === PHASE.LOBBY) {
      await page.screenshot(join(out, `${mode}-lobby.jpg`));
    }
  }
} finally {
  console.log(page.errors.length ? `page errors:\n${[...new Set(page.errors)].slice(0, 10).join('\n')}` : 'no page errors');
  console.log(ok ? 'PASS' : 'FAIL');
  await page.close();
  await game.close();
}

process.exit(ok ? 0 : 1);
