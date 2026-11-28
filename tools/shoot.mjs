// Screenshot rig (development only, never shipped in game/): serves game/, drives Chrome through
// the DevTools protocol, waits for the game's own staged scene (?shot=...&seed=...), captures a
// JPEG, and reports console errors plus every request the page made (must all be local).
// It never edits a frame: the bytes it writes are exactly what Chrome captured, and a console
// error or any request off the local server counts as a failure, not a warning.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA ?? ''}/Google/Chrome/Application/chrome.exe`,
];
const PORT = 9333;
const BASE = 'http://127.0.0.1:8080';

const SHOTS = [
  { file: '1-cover.jpg', query: '?shot=cover&seed=20261128' },
  { file: '2-save.jpg', query: '?shot=save&seed=20261128' },
  { file: '3-title.jpg', query: '?shot=title&seed=20261128' },
  { file: '4-over.jpg', query: '?shot=over&seed=20261128' },
];

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        this.events.push(msg);
      }
    });
    this.events = [];
  }
  send(method, params = {}) {
    this.id += 1;
    const id = this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  drain() {
    const out = this.events;
    this.events = [];
    return out;
  }
}

async function main() {
  const chromePath = CHROME_CANDIDATES.find((p) => p && existsSync(p));
  if (!chromePath) throw new Error('Chrome not found');

  mkdirSync('screenshots', { recursive: true });
  const profile = join(tmpdir(), `lavaris-shot-${Date.now()}`);

  const server = spawn(process.execPath, ['serve.ts', '--port', '8080'], { stdio: 'ignore' });
  await sleep(600);

  const chrome = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--mute-audio',
      '--no-first-run',
      '--no-default-browser-check',
      '--force-device-scale-factor=1',
      '--window-size=1280,720',
      `--remote-debugging-port=${PORT}`,
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let targets = null;
  for (let i = 0; i < 60; i += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      targets = await res.json();
      if (targets.some((t) => t.type === 'page')) break;
    } catch {
      // not up yet
    }
    await sleep(250);
  }
  if (!targets) throw new Error('Chrome debugger did not come up');
  const page = targets.find((t) => t.type === 'page');
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });

  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1280,
    height: 720,
    deviceScaleFactor: 1,
    mobile: false,
  });

  const problems = [];
  const requests = [];

  for (const shot of SHOTS) {
    cdp.drain();
    requests.length = 0;
    const url = `${BASE}/${shot.query}`;
    await cdp.send('Page.navigate', { url });

    let ready = false;
    for (let i = 0; i < 100; i += 1) {
      await sleep(100);
      const res = await cdp.send('Runtime.evaluate', {
        expression: 'window.__shotReady === true',
        returnByValue: true,
      });
      if (res.result && res.result.value === true) {
        ready = true;
        break;
      }
    }
    if (!ready) problems.push(`${shot.file}: __shotReady never became true`);

    const events = cdp.drain();
    for (const e of events) {
      if (e.method === 'Network.requestWillBeSent') requests.push(e.params.request.url);
      if (e.method === 'Runtime.exceptionThrown') {
        const d = e.params.exceptionDetails;
        problems.push(`${shot.file}: exception ${d.exception?.description ?? d.text}`);
      }
      if (e.method === 'Runtime.consoleAPICalled' && e.params.type === 'error') {
        problems.push(`${shot.file}: console ${e.params.args.map((a) => a.value).join(' ')}`);
      }
      if (e.method === 'Log.entryAdded' && e.params.entry.level === 'error') {
        problems.push(`${shot.file}: log ${e.params.entry.text}`);
      }
    }

    const res = await cdp.send('Page.captureScreenshot', {
      format: 'jpeg',
      quality: 88,
      fromSurface: true,
      captureBeyondViewport: false,
    });
    const bytes = Buffer.from(res.data, 'base64');
    writeFileSync(join('screenshots', shot.file), bytes);
    const remote = requests.filter((u) => !u.startsWith(BASE) && !u.startsWith('data:') && !u.startsWith('blob:'));
    console.log(`${shot.file}  ${(bytes.length / 1024).toFixed(1)} KiB`);
    if (remote.length) problems.push(`${shot.file}: remote requests ${remote.join(', ')}`);
  }

  console.log('requests:', [...new Set(requests)].map((u) => u.replace(BASE, '')).join(' '));
  if (problems.length) {
    console.log('PROBLEMS:');
    for (const p of problems) console.log(' -', p);
  } else {
    console.log('no console errors, no remote requests');
  }

  ws.close();
  chrome.kill();
  server.kill();
  await sleep(400);
  try {
    rmSync(profile, { recursive: true, force: true });
  } catch {
    // the profile dir can stay behind on Windows
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
