// Screenshots of every screen and round: node tools/playtest/tour.js <out dir> [preset] [WxH] [only]
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { createGameServer } from '../../server/main.js';
import { launch, AUTOPILOT } from './browser.js';
import { ROUND_INFO } from '../../shared/levels/index.js';

const [out = 'shots', preset = 'high', size = '1280x720', only] = process.argv.slice(2);
const [width, height] = size.split('x').map(Number);
mkdirSync(out, { recursive: true });
const game = await createGameServer({ port: 0, dev: true, log: () => {} });
const page = await launch({ width, height, mobile: Math.min(width, height) < 500 });

try {
  await page.open(`http://localhost:${game.port}/`);
  await page.evaluate(`BOILOVER.changeSetting('quality', '${preset}'); BOILOVER.changeSetting('cameraAssist', 'on'); true`);
  await page.sleep(2500);
  const shot = (name) => page.screenshot(join(out, `${name}.jpg`));
  if (only === undefined) {
    await shot('title');
    for (const screen of ['locker', 'practice', 'settings', 'help', 'party']) {
      await page.evaluate(`BOILOVER.open('${screen}'); true`);
      await page.sleep(700);
      await shot(screen);
      await page.evaluate('BOILOVER.back(); true');
    }
  }
  await page.evaluate(AUTOPILOT);
  for (let i = 0; i < ROUND_INFO.length; i++) {
    if (only !== undefined && Number(only) !== i) continue;
    await page.evaluate(`BOILOVER.begin({ kind: 3, round: ${i} }); true`);
    await page.sleep(3200);
    await shot(`r${i}-intro`);
    await page.sleep(5000);
    await shot(`r${i}-count`);
    for (const [name, wait] of [['a', 3500], ['b', 6000], ['c', 9000]]) {
      await page.sleep(wait);
      await shot(`r${i}-${name}`);
    }
    console.log(ROUND_INFO[i].id, JSON.stringify(await page.evaluate(`(() => {
      const s = BOILOVER.show.session, b = s.me.body;
      return { phase: s.phase, status: s.status, pos: [b.x, b.y, b.z].map(Math.round), lead: +s.me.lead.toFixed(1),
        margin: s.latest?.margin, offset: s.me.offset.map((v) => +v.toFixed(3)), perf: BOILOVER.perf.report(s.net.rtt).replace(/\\n/g, ' | ') };
    })()`)));
  }
} finally {
  if (page.errors.length) console.log(`page errors:\n${[...new Set(page.errors)].slice(0, 12).join('\n')}`);
  else console.log('no page errors');
  await page.close();
  await game.close();
}

process.exit(0);
