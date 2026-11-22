// Frame rates over device profiles, with a full field on screen: node tools/playtest/perf.js [profile]
// CPU is throttled through DevTools. The GPU cannot be, so the low profiles also run on a software rasteriser
// ("software GPU"), which is far weaker than any phone's.
import { createGameServer } from '../../server/main.js';
import { launch, AUTOPILOT } from './browser.js';
import { ROUND_INFO } from '../../shared/levels/index.js';

const SOFTWARE = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
const PROFILES = {
  'budget-phone': { width: 640, height: 360, dpr: 2, mobile: true, cpu: 6, quality: 'auto' },
  'weakest-phone': { width: 640, height: 360, dpr: 2, mobile: true, cpu: 10, quality: 'low' },
  'old-laptop': { width: 1366, height: 768, dpr: 1, cpu: 4, quality: 'medium' },
  'desktop-high': { width: 1920, height: 1080, dpr: 1, cpu: 1, quality: 'high' },
  'desktop-ultra': { width: 1920, height: 1080, dpr: 2, cpu: 1, quality: 'ultra' },
  'software-gpu': { width: 640, height: 360, dpr: 1, mobile: true, cpu: 1, quality: 'auto', args: SOFTWARE },
};
const ROUNDS = Object.fromEntries(['morning-rush', 'clockwork-crossing', 'tempest', 'hot-plates'].map(
  (id) => [id, ROUND_INFO.findIndex((info) => info.id === id)]));
const WARM_MS = 9000, MEASURE_MS = 14000;

const only = process.argv[2];
const game = await createGameServer({ port: 0, dev: true, log: () => {} });

for (const [name, p] of Object.entries(PROFILES)) {
  if (only && only !== name) continue;
  const page = await launch(p);
  try {
    await page.open(`http://localhost:${game.port}/`);
    await page.throttle(p.cpu);
    await page.evaluate(`BOILOVER.changeSetting('quality', '${p.quality}'); BOILOVER.changeSetting('cameraAssist', 'on'); true`);
    await page.evaluate(AUTOPILOT);
    for (const [round, index] of Object.entries(ROUNDS)) {
      await page.evaluate(`BOILOVER.begin({ kind: 3, round: ${index} }); true`);
      await page.sleep(WARM_MS);
      await page.evaluate(`(() => {
        const app = BOILOVER, done = app.perf.frameDone.bind(app.perf), log = window.PERF = { gaps: [], work: [], tris: [] };
        app.perf.measured ??= done;
        let last = performance.now();
        app.perf.frameDone = (dt, work, steady) => {
          const now = performance.now();
          log.gaps.push(now - last); log.work.push(work); log.tris.push(app.renderer.stats.triangles);
          last = now;
          app.perf.measured(dt, work, steady);
        };
        return true;
      })()`);
      await page.sleep(MEASURE_MS);
      const r = await page.evaluate(`(() => {
        const { gaps, work, tris } = window.PERF, app = BOILOVER;
        const sum = (a) => a.reduce((x, y) => x + y, 0), sorted = gaps.slice().sort((a, b) => a - b);
        return {
          fps: (gaps.length * 1000) / sum(gaps), p95: 1000 / sorted[Math.floor(sorted.length * 0.95)],
          work: sum(work) / work.length, tris: sum(tris) / tris.length / 1000,
          size: app.canvas.width + 'x' + app.canvas.height, preset: app.renderer.preset + (app.renderer.relief ? '-' + app.renderer.relief : ''),
        };
      })()`);
      console.log(`${name.padEnd(14)} cpu/${String(p.cpu).padEnd(3)} ${round.padEnd(19)} ${r.fps.toFixed(1).padStart(5)} fps  ` +
        `95% above ${r.p95.toFixed(0).padStart(3)}  ${r.work.toFixed(1).padStart(5)} ms CPU  ${r.tris.toFixed(0).padStart(4)}k tris  ${r.size} ${r.preset}`);
    }
    if (page.errors.length) console.log(`  page errors: ${[...new Set(page.errors)].slice(0, 4).join(' | ')}`);
  } catch (error) {
    console.log(`${name}: ${error.message}`);
  } finally {
    await page.close();
  }
}

await game.close();
process.exit(0);
