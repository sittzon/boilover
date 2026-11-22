// Real input and the PWA: keys, touch, pause, private parties, offline. node tools/playtest/smoke.js
import { createGameServer } from '../../server/main.js';
import { PHASE, MODE } from '../../shared/config.js';
import { launch } from './browser.js';

let failed = 0;
const check = (name, pass, detail = '') => {
  if (!pass) failed++;
  console.log(`${pass ? 'ok  ' : 'FAIL'} ${name} ${detail}`);
};

async function waitFor(page, expression, ms = 15000) {
  for (let waited = 0; waited < ms; waited += 100) {
    if (await page.evaluate(expression)) return true;
    await page.sleep(100);
  }
  return false;
}

const me = (page) => page.evaluate(`(() => { const s = BOILOVER.show.session, b = s.me.body;
  return { x: b.x, y: b.y, z: b.z, mode: b.mode, charge: b.charge, yaw: BOILOVER.input.yaw, tick: s.me.tick - s.round.start }; })()`);

async function intoPractice(page, round) {
  await page.evaluate(`BOILOVER.begin({ kind: 3, round: ${round} }); true`);
  await waitFor(page, 'BOILOVER.show.session.me.active');
  await page.sleep(400);
  await page.evaluate('BOILOVER.show.session.skip(); true');
  await waitFor(page, 'BOILOVER.show.session.me.tick - BOILOVER.show.session.round.start > 3');
}

async function desktop(url) {
  const page = await launch({ width: 1280, height: 720 });
  try {
    await page.open(url);
    const key = (type, code, keyCode, text) => page.send('Input.dispatchKeyEvent', { type, code, key: text ?? code, windowsVirtualKeyCode: keyCode });
    await intoPractice(page, 0);
    let before = await me(page);
    await key('keyDown', 'KeyW', 87);
    await page.sleep(700);
    await key('keyUp', 'KeyW', 87);
    let after = await me(page);
    check('W runs forward', before.z - after.z > 1.5, `${(before.z - after.z).toFixed(1)} m`);

    before = await me(page);
    await key('keyDown', 'KeyD', 68);
    await page.sleep(400);
    await key('keyUp', 'KeyD', 68);
    after = await me(page);
    check('D runs right', after.x - before.x > 0.5, `${(after.x - before.x).toFixed(1)} m`);

    before = await me(page);
    await key('keyDown', 'Space', 32, ' ');
    let top = before.y;
    for (let i = 0; i < 10; i++) {
      await page.sleep(55);
      top = Math.max(top, (await me(page)).y);
    }
    await key('keyUp', 'Space', 32, ' ');
    check('Space jumps', top - before.y > 1.0, `${(top - before.y).toFixed(2)} m`);

    await page.sleep(700);
    await key('keyDown', 'ShiftLeft', 16, 'Shift');
    await page.sleep(120);
    await key('keyUp', 'ShiftLeft', 16, 'Shift');
    check('Shift blasts', (await me(page)).charge < 60);

    await key('keyDown', 'KeyP', 80);
    await key('keyUp', 'KeyP', 80);
    await page.sleep(300);
    check('P opens the menu', (await page.evaluate('BOILOVER.screens.current')) === 'pause');
    const timer = () => page.evaluate('BOILOVER.show.session.latest.timer');
    const held = await timer();
    await page.sleep(1500);
    check('a solo menu pauses the round', Math.abs((await timer()) - held) < 6);
    await page.evaluate("document.querySelector('[data-action=\"resume\"]').click(); true");
    await page.sleep(1500);
    check('resume runs it again', held - (await timer()) > 50);
    const drift = await page.evaluate('(() => { const s = BOILOVER.show.session; return s.net.serverTick() - s.latest.tick; })()');
    check('the clock is back in step after a pause', Math.abs(drift) < 20, `${drift.toFixed(1)} ticks`);
    // the hardest resume: the same key that closes the menu, and moving straight away
    await key('keyDown', 'KeyP', 80);
    await key('keyUp', 'KeyP', 80);
    await page.sleep(4000);
    await key('keyDown', 'KeyP', 80);
    await key('keyUp', 'KeyP', 80);
    await page.sleep(60);
    before = await me(page);
    await key('keyDown', 'KeyS', 83);
    await page.sleep(700);
    await key('keyUp', 'KeyS', 83);
    after = await me(page);
    check('control returns the moment a pause ends', after.z - before.z > 1.5, `${(after.z - before.z).toFixed(1)} m`);
    check('no page errors on desktop', !page.errors.length, page.errors.slice(0, 3).join(' | '));
  } finally {
    await page.close();
  }
}

async function phone(url) {
  const page = await launch({ width: 844, height: 390, dpr: 3, mobile: true });
  try {
    await page.open(url);
    check('a phone gets touch controls', await page.evaluate('BOILOVER.input.isTouch'));
    await intoPractice(page, 0);
    const touch = (type, points) => page.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
    const at = (selector) => page.evaluate(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);

    let before = await me(page);
    await touch('touchStart', [[120, 260, 1]]);
    await touch('touchMove', [[120, 190, 1]]);
    await page.sleep(700);
    await touch('touchEnd', []);
    let after = await me(page);
    check('the stick runs', before.z - after.z > 1.5, `${(before.z - after.z).toFixed(1)} m`);

    await page.sleep(300);
    before = await me(page);
    await touch('touchStart', [[600, 150, 2]]);
    for (let i = 1; i <= 5; i++) await touch('touchMove', [[600 + i * 20, 150, 2]]);
    await touch('touchEnd', []);
    await page.sleep(100);
    after = await me(page);
    check('a drag turns the view', Math.abs(after.yaw - before.yaw) > 0.2);

    before = await me(page);
    await touch('touchStart', [[...(await at('.touch-jump')), 3]]);
    let top = before.y;
    for (let i = 0; i < 9; i++) {
      await page.sleep(55);
      top = Math.max(top, (await me(page)).y);
    }
    await touch('touchEnd', []);
    check('the jump button jumps', top - before.y > 0.9, `${(top - before.y).toFixed(2)} m`);

    await page.sleep(700);
    await touch('touchStart', [[...(await at('.touch-blast')), 4]]);
    await page.sleep(100);
    await touch('touchEnd', []);
    check('the blast button blasts', (await me(page)).charge < 60);
    check('no page errors on a phone', !page.errors.length, page.errors.slice(0, 3).join(' | '));
  } finally {
    await page.close();
  }
}

async function party(url) {
  const host = await launch({ width: 800, height: 600 });
  let guest = null;
  try {
    guest = await launch({ width: 800, height: 600 });
    await host.open(url);
    await host.evaluate("BOILOVER.begin({ kind: 1, fresh: true }); true");
    await waitFor(host, '!!BOILOVER.show.session.code');
    const code = await host.evaluate('BOILOVER.show.session.code');
    await guest.open(`${url}?party=${code}`);
    check('an invite link joins the party', await waitFor(host, 'document.querySelectorAll("#lobby-people li").length === 2'));
    await waitFor(guest, 'BOILOVER.show.session.roster.players.size === 2');
    await host.evaluate("document.getElementById('lobby-ready').click(); true");
    await host.sleep(4000);
    check('the party waits for the guest', await guest.evaluate(`BOILOVER.show.session.phase === ${PHASE.LOBBY}`));
    await guest.evaluate("document.getElementById('lobby-ready').click(); true");
    check('both OK starts it for both', await waitFor(guest, `BOILOVER.show.session.phase === ${PHASE.ROUND}`));
    check('both see the same round', await waitFor(guest, 'BOILOVER.show.session.roster.players.size === 64'));
    const same = [await host.evaluate('BOILOVER.show.session.round.seed'), await guest.evaluate('BOILOVER.show.session.round.seed')];
    check('from the same seed', same[0] === same[1]);
    const seat = await guest.evaluate('BOILOVER.show.session.id');
    await guest.open(url);
    check('a reload takes the seat back', await waitFor(guest, `BOILOVER.show?.session.id === ${seat} && !!BOILOVER.show.session.round`));
    await guest.evaluate("BOILOVER.toTitle(); true");
    await guest.open(url);
    check('but not after leaving', await waitFor(guest, "!BOILOVER.show && BOILOVER.screens.current === 'title'"));
  } finally {
    await host.close();
    await guest?.close();
  }
}

async function offline() {
  // a production host: the service worker is what is under test
  const game = await createGameServer({ port: 0, log: () => {} });
  const page = await launch({ width: 900, height: 600 });
  try {
    await page.send('Network.setBypassServiceWorker', { bypass: false });
    await page.open(`http://localhost:${game.port}/`);
    check('the service worker takes over', await waitFor(page, '!!navigator.serviceWorker.controller', 30000));
    await game.close();   // no server at all
    await page.open(`http://localhost:${game.port}/`);
    check('the game opens offline', true);
    await page.evaluate("BOILOVER.begin({ kind: 2 }); true");
    check('a solo lobby opens offline', await waitFor(page, "BOILOVER.screens.current === 'lobby' && !document.getElementById('lobby-ready').hidden"));
    await page.evaluate("document.getElementById('lobby-ready').click(); true");
    check('a solo show plays offline', await waitFor(page, `BOILOVER.show.session.me.active && BOILOVER.show.session.me.body.mode === ${MODE.NORMAL}`));
  } finally {
    await page.close();
  }
}

const game = await createGameServer({ port: 0, dev: true, log: () => {} });
const url = `http://localhost:${game.port}/`;
for (const [name, run] of [['desktop', desktop], ['phone', phone], ['party', party], ['offline', offline]]) {
  try {
    await run(url);
  } catch (error) {
    check(name, false, error.message);
  }
}
await game.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exit(failed ? 1 : 0);
