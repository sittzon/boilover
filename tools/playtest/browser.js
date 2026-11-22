// A browser for tests, over the DevTools protocol and Node's own WebSocket: nothing to install.
// CHROME: the binary (else Playwright's cached Chromium, else Google Chrome).
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';

const STARTUP_MS = 15000;
const CALL_MS = 30000;

function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const cache = join(homedir(), 'Library/Caches/ms-playwright');
  const found = [];
  if (existsSync(cache)) {
    for (const dir of readdirSync(cache).filter((d) => d.startsWith('chromium-')).sort().reverse()) {
      found.push(join(cache, dir, 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing'));
    }
  }
  found.push('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium');
  const path = found.find((p) => existsSync(p));
  if (!path) throw new Error('No Chrome found: set CHROME to the binary');
  return path;
}

function chromeArgs(profile, args = []) {
  return [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--enable-gpu', '--mute-audio', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    // a throwaway profile has no business in the system keychain, and headless Chrome blocks waiting for it
    '--use-mock-keychain', '--password-store=basic',
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : []), ...args, 'about:blank',
  ];
}

export async function launch(options = {}) {
  const profile = mkdtempSync(join(tmpdir(), 'boilover-test-'));
  const child = spawn(findChrome(), chromeArgs(profile, options.args));
  try {
    return await connect(child, profile, options);
  } catch (error) {
    // a launch that failed cleans up after itself: close() is never going to be called
    const exited = new Promise((resolve) => child.once('exit', resolve));
    if (child.exitCode === null && child.kill('SIGKILL')) await exited;
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    throw error;
  }
}

async function connect(child, profile, { width = 1280, height = 720, dpr = 1, mobile = false }) {
  // never outlive the test that started it
  const killChild = () => child.kill('SIGKILL');
  const interrupted = () => process.exit(130);
  process.once('exit', killChild);
  process.once('SIGINT', interrupted);
  process.once('SIGTERM', interrupted);
  process.once('SIGALRM', interrupted);   // a test run under a time limit
  const endpoint = await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Chrome gave no DevTools endpoint')), STARTUP_MS);
    let text = '';
    child.stderr.on('data', (data) => {
      text += data;
      const match = /DevTools listening on (ws:\S+)/.exec(text);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    child.once('exit', () => reject(new Error(`Chrome exited: ${text}`)));
  });
  const port = new URL(endpoint).port;
  // the endpoint is up a moment before the first page is
  let target = null;
  for (const until = Date.now() + STARTUP_MS; !target;) {
    target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === 'page');
    if (target) break;
    if (Date.now() > until) throw new Error('Chrome opened no page');
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));

  let nextId = 1;
  const waiting = new Map(), errors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject } = waiting.get(message.id);
      waiting.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    } else if (message.method === 'Runtime.exceptionThrown') {
      const d = message.params.exceptionDetails;
      errors.push(d.exception?.description || d.text);
    } else if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) {
      errors.push(message.params.args.map((a) => a.value ?? a.description).join(' '));
    }
  });
  const send = (method, params = {}) => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method} timed out`)), CALL_MS);
    waiting.set(nextId, {
      resolve: (value) => { clearTimeout(timer); resolve(value); },
      reject: (error) => { clearTimeout(timer); reject(error); },
    });
    socket.send(JSON.stringify({ id: nextId++, method, params }));
  });

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Network.enable');
  await send('Network.setBypassServiceWorker', { bypass: true });
  const resize = async (w, h, scale = dpr, touch = mobile) => {
    await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: scale, mobile: touch });
    if (touch) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  };
  await resize(width, height);

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const evaluate = async (expression) => {
    const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  return {
    send, evaluate, sleep, resize, errors,
    throttle: (rate) => send('Emulation.setCPUThrottlingRate', { rate }),
    async open(url) {
      await send('Page.navigate', { url });
      for (let i = 0; i < 300; i++) {
        await sleep(100);
        try {
          if (await evaluate('!!window.BOILOVER')) return;
        } catch { /* still navigating */ }
      }
      throw new Error(`the game did not start at ${url}\n${errors.join('\n')}`);
    },
    async screenshot(file) {
      const { data } = await send('Page.captureScreenshot', { format: file.endsWith('.png') ? 'png' : 'jpeg', quality: 88 });
      writeFileSync(file, Buffer.from(data, 'base64'));
    },
    async close() {
      socket.close();
      const exited = new Promise((resolve) => child.once('exit', resolve));
      child.kill('SIGKILL');
      await exited;
      process.off('exit', killChild);
      process.off('SIGINT', interrupted);
      process.off('SIGTERM', interrupted);
      process.off('SIGALRM', interrupted);
      rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    },
  };
}

// What a player does in a lobby.
export const PRESS_OK = `(() => {
  const button = document.getElementById('lobby-ready');
  if (!BOILOVER.show?.session.ready && !button.hidden) button.click();
  return true;
})()`;

// The player's input from a bot brain, through the real controls, prediction and netcode.
export const AUTOPILOT = `(async () => {
  const { BotBrain, ThinkBudget } = await import('/shared/bots/brain.js');
  const app = window.BOILOVER, brain = new BotBrain(1, 1234), budget = new ThinkBudget(1e6);
  Object.assign(brain.traits, { skill: 1, pace: 1, react: 5, lane: 0.1 });
  let level = null;
  app.input.sample = () => {
    const s = app.show?.session, round = s?.round;
    if (!round || !s.me.active) return { mx: 0, mz: 0, buttons: 0 };
    if (round.level !== level) { level = round.level; brain.reset(level); }
    const tick = s.me.tick - round.start;
    if (tick < 0) return { mx: 0, mz: 0, buttons: 0 };
    budget.refill();
    const { mx, mz, buttons } = brain.control(s.me.body, tick, round.field, budget, s.me.others.slice());
    if (round.level.kind !== 'race') app.input.yaw = Math.atan2(s.me.body.x, s.me.body.z);
    return { mx, mz, buttons };
  };
  return true;
})()`;
