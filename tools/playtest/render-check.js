// Does every preset, at every effects level, actually put a picture on the canvas? Reads the pixels back, since WebGL
// reports most mistakes nowhere but getError(). node tools/playtest/render-check.js
import { createGameServer } from '../../server/main.js';
import { PRESETS, RELIEF_LEVELS } from '../../client/render/quality.js';
import { ROUND_INFO } from '../../shared/levels/index.js';
import { launch } from './browser.js';

const DEVICES = { desktop: { width: 1100, height: 620 }, phone: { width: 390, height: 780, dpr: 3, mobile: true } };
const game = await createGameServer({ port: 0, dev: true, log: () => {} });
let failed = 0, checked = 0;

for (const [device, options] of Object.entries(DEVICES)) {
  const page = await launch(options);
  try {
    await page.open(`http://localhost:${game.port}/`);
    // the pixels are only there in the task that drew them
    await page.evaluate(`(() => {
      const r = BOILOVER.renderer, gl = r.gl, render = r.render.bind(r);
      r.render = (frame) => {
        while (gl.getError() !== gl.NO_ERROR);
        render(frame);
        if (!window.WANT) return;
        window.WANT = false;
        const error = gl.getError(), n = 12, seen = new Set(), px = new Uint8Array(4);
        let light = 0;
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) {
          gl.readPixels(Math.floor((x + 0.5) * r.canvas.width / n), Math.floor((y + 0.5) * r.canvas.height / n), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
          light += px[0] + px[1] + px[2];
          seen.add(px[0] + ',' + px[1] + ',' + px[2]);
        }
        window.GOT = { error, light: light / (n * n * 3), colours: seen.size };
      };
      BOILOVER.changeSetting('quality', 'high');   // a fixed scale,
      BOILOVER.perf.quality.apply = () => {};      // and nothing moves the effects by itself
      return true;
    })()`);
    const scenes = ['title', ...ROUND_INFO.map((info) => info.id)];
    for (const [at, scene] of scenes.entries()) {
      if (at) {
        await page.evaluate(`BOILOVER.begin({ kind: 3, round: ${at - 1} }); true`);
        await page.sleep(2500);
      }
      for (const preset of Object.keys(PRESETS)) {
        // every level on the first two scenes, the top one on the rest
        for (let relief = 0; relief <= (at < 2 ? RELIEF_LEVELS : 0); relief++) {
          await page.evaluate(`BOILOVER.renderer.setPreset('${preset}'); BOILOVER.renderer.setRelief(${relief}); window.GOT = null; true`);
          await page.sleep(80);
          await page.evaluate('window.WANT = true');
          let got = null;
          for (let i = 0; i < 100 && !got; i++) {
            await page.sleep(40);
            got = await page.evaluate('window.GOT');
          }
          checked++;
          if (got && !got.error && got.light > 25 && got.colours > 20) continue;
          failed++;
          console.log(`FAIL ${device} ${scene} ${preset}-${relief}: ${JSON.stringify(got)}`);
        }
      }
    }
    if (page.errors.length) {
      failed++;
      console.log(`FAIL ${device} page errors: ${page.errors.slice(0, 4).join(' | ')}`);
    }
  } finally {
    await page.close();
  }
}

await game.close();
console.log(`${checked} combinations, ${failed} failed`);
process.exit(failed ? 1 : 0);
