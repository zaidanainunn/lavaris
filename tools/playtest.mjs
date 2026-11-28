// Headless play test (development only): drives the real page with real mouse and key events and
// checks the game's own state through window.__lavaris. Verifies the loop: start, walk, mine
// (lava up), place (lava down), freeze, death, restart.
// Every check reads that state, never a screenshot, so a failure names the rule that broke and
// the numbers it broke on.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const CHROME = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  `${process.env.LOCALAPPDATA ?? ''}/Google/Chrome/Application/chrome.exe`,
].find((p) => p && existsSync(p));

class Cdp {
  constructor(ws) {
    this.ws = ws;
    this.id = 0;
    this.pending = new Map();
    this.errors = [];
    ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.errors.push(msg.params.exceptionDetails.exception?.description ?? msg.params.exceptionDetails.text);
      }
    });
  }
  send(method, params = {}) {
    this.id += 1;
    const id = this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (res.exceptionDetails) throw new Error(res.exceptionDetails.exception?.description ?? 'eval failed');
    return res.result.value;
  }
}

const checks = [];
function check(name, ok, detail) {
  checks.push({ name, ok, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
}

async function main() {
  const server = spawn(process.execPath, ['serve.ts', '--port', '8080'], { stdio: 'ignore' });
  await sleep(700);
  const profile = join(tmpdir(), `lavaris-test-${Date.now()}`);
  const chrome = spawn(
    CHROME,
    [
      '--headless=new',
      '--disable-gpu',
      '--mute-audio',
      '--no-first-run',
      '--force-device-scale-factor=1',
      '--window-size=1280,720',
      '--remote-debugging-port=9444',
      `--user-data-dir=${profile}`,
      'about:blank',
    ],
    { stdio: 'ignore' },
  );

  let page = null;
  for (let i = 0; i < 60; i += 1) {
    try {
      const list = await (await fetch('http://127.0.0.1:9444/json/list')).json();
      page = list.find((t) => t.type === 'page');
      if (page) break;
    } catch {
      // keep waiting
    }
    await sleep(250);
  }
  if (!page) throw new Error('no page target');

  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', reject, { once: true });
  });
  const cdp = new Cdp(ws);
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');

  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
  await cdp.send('Page.navigate', { url: 'http://127.0.0.1:8080/' });
  for (let i = 0; i < 80; i += 1) {
    await sleep(100);
    if (await cdp.eval('!!window.__lavaris')) break;
  }

  const state = () => cdp.eval(`(() => { const g = window.__lavaris.game; return {
    mode: g.mode, x: g.player.x, y: g.player.y, lava: g.lavaY, score: g.score,
    slots: g.slots.map(s => s.count), crystals: g.crystals, freeze: g.freeze,
    height: g.height(), peak: g.peak, placed: g.placed.size, embers: g.embers.length
  }; })()`);

  async function click(x, y, button = 'left') {
    await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button, buttons: button === 'right' ? 2 : 1, clickCount: 1 });
    await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button, buttons: 0, clickCount: 1 });
  }
  async function key(code, keyName, vk, hold = 60) {
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code, key: keyName, windowsVirtualKeyCode: vk });
    await sleep(hold);
    await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code, key: keyName, windowsVirtualKeyCode: vk });
  }

  check('title screen on load', (await state()).mode === 0);

  await click(640, 360);
  await sleep(200);
  const started = await state();
  check('click starts the run', started.mode === 1 && started.score === 0, `mode ${started.mode}`);

  const x0 = started.x;
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 });
  await sleep(450);
  await cdp.send('Input.dispatchKeyEvent', { type: 'keyUp', code: 'KeyD', key: 'd', windowsVirtualKeyCode: 68 });
  await sleep(100);
  const walked = await state();
  check('D walks right', walked.x > x0 + 0.5, `${x0.toFixed(2)} -> ${walked.x.toFixed(2)}`);

  // Mine the block the player stands on: real left click at that tile.
  const dig = await cdp.eval(`(() => {
    const g = window.__lavaris.game, p = g.player, c = g.camera;
    const tx = Math.floor(p.x + p.w / 2), ty = Math.floor(p.y + p.h);
    return { tx, ty, type: g.world.get(tx, ty), sx: (tx - c.x) * 24 + 12, sy: (ty - c.y) * 24 + 12, lava: g.lavaY, slots: g.slots.map(s => s.count) };
  })()`);
  await click(dig.sx, dig.sy);
  await sleep(250);
  const dug = await state();
  const dugType = await cdp.eval(`window.__lavaris.game.world.get(${dig.tx}, ${dig.ty})`);
  check('left click breaks a block', dugType === 0, `tile ${dig.type} -> ${dugType}`);
  check('breaking raises the lava', dug.lava < dig.lava - 0.4, `${dig.lava.toFixed(2)} -> ${dug.lava.toFixed(2)}`);
  check('broken block enters a slot', dug.slots.some((c, i) => c > dig.slots[i]), `${dig.slots} -> ${dug.slots}`);

  // Place a block with a real right click on an empty cell beside the build.
  await sleep(350);
  const spot = await cdp.eval(`(() => {
    const g = window.__lavaris.game, p = g.player, c = g.camera;
    const cx = Math.floor(p.x + p.w / 2), feet = Math.floor(p.y + p.h);
    for (let dx = 1; dx <= 4; dx += 1) {
      for (let dy = -4; dy <= 0; dy += 1) {
        const tx = cx + dx, ty = feet + dy;
        if (g.world.get(tx, ty) !== 0) continue;
        const solid = g.world.get(tx - 1, ty) || g.world.get(tx + 1, ty) || g.world.get(tx, ty - 1) || g.world.get(tx, ty + 1);
        if (!solid) continue;
        if (p.x < tx + 1 && p.x + p.w > tx && p.y < ty + 1 && p.y + p.h > ty) continue;
        return { tx, ty, empty: true, lava: g.lavaY, count: g.slots[g.selected].count, sx: (tx - c.x) * 24 + 12, sy: (ty - c.y) * 24 + 12 };
      }
    }
    return null;
  })()`);
  check('found an empty cell to build in', spot !== null);
  await click(spot.sx, spot.sy, 'right');
  await sleep(250);
  const placed = await state();
  const placedType = await cdp.eval(`window.__lavaris.game.world.get(${spot.tx}, ${spot.ty})`);
  check('right click places a block', spot.empty && placedType !== 0, `tile -> ${placedType}`);
  check('placing lowers the lava', placed.lava > spot.lava + 0.4, `${spot.lava.toFixed(2)} -> ${placed.lava.toFixed(2)}`);
  check('the new build is a silhouette block', placed.placed === 1, `placed ${placed.placed}`);
  check('placing scores', placed.score > dug.score, `${dug.score} -> ${placed.score}`);

  // Anti-farm: dig that same block and put it straight back on the exact tile it came from.
  // The first placement paid +10; the repeat must pay nothing and not count as a new block.
  const beforeFarm = await cdp.eval(`(() => { const g = window.__lavaris.game, c = g.camera;
    return { score: g.score, placed: g.blocksPlaced,
      sx: (${spot.tx} - c.x) * 24 + 12, sy: (${spot.ty} - c.y) * 24 + 12 }; })()`);
  await click(beforeFarm.sx, beforeFarm.sy);
  await sleep(250);
  const emptied = await cdp.eval(`window.__lavaris.game.world.get(${spot.tx}, ${spot.ty})`);
  const retrySpot = await cdp.eval(`(() => { const g = window.__lavaris.game, c = g.camera;
    return { sx: (${spot.tx} - c.x) * 24 + 12, sy: (${spot.ty} - c.y) * 24 + 12 }; })()`);
  await click(retrySpot.sx, retrySpot.sy, 'right');
  await sleep(250);
  const refilled = await cdp.eval(`(() => { const g = window.__lavaris.game;
    return { tile: g.world.get(${spot.tx}, ${spot.ty}), score: g.score, placed: g.blocksPlaced }; })()`);
  check('digging clears the placed block', emptied === 0, `tile -> ${emptied}`);
  check(
    'place-dig-replace on one tile pays the score only once',
    refilled.tile !== 0 && refilled.score === beforeFarm.score,
    `tile ${refilled.tile}, score ${beforeFarm.score} -> ${refilled.score}`,
  );
  check('place-dig-replace on one tile counts one block', refilled.placed === beforeFarm.placed, `blocks ${beforeFarm.placed} -> ${refilled.placed}`);

  // Freeze: mine a real ember crystal out of a fresh seed, never inject one. The crystal band
  // sits a few rows under the surface, so dig a short shaft with real clicks until it is in reach.
  await cdp.eval('window.__lavaris.game.reset(20261128)');
  await sleep(300);
  const crystal = await cdp.eval(`(() => {
    const g = window.__lavaris.game, w = g.world;
    let count = 0, pick = null;
    for (let y = 0; y < w.height; y += 1) {
      for (let x = 0; x < w.width; x += 1) {
        if (w.get(x, y) !== 7) continue;
        count += 1;
        const depth = y - w.surfaceAt(x), away = Math.abs(x - w.spawnX);
        if (!pick || depth < pick.depth || (depth === pick.depth && away < pick.away)) pick = { x, y, depth, away };
      }
    }
    return { count, pick };
  })()`);
  check('the seeded world generates ember crystals', crystal.count > 0 && crystal.pick !== null, `${crystal.count} crystals`);

  let gem = { type: 0, crystals: 0 };
  if (crystal.pick) {
    const { x: gx, y: gy } = crystal.pick;
    await cdp.eval(`(() => {
      const g = window.__lavaris.game, p = g.player, top = g.world.surfaceAt(${gx});
      p.x = ${gx} + 0.5 - p.w / 2; p.y = top - p.h - 0.02; p.vx = 0; p.vy = 0;
    })()`);
    await sleep(400);
    for (let i = 0; i < 6; i += 1) {
      const near = await cdp.eval(`(() => {
        const p = window.__lavaris.game.player;
        return Math.hypot(${gx} + 0.5 - (p.x + p.w / 2), ${gy} + 0.5 - (p.y + p.h / 2)) <= 4.6;
      })()`);
      if (near) break;
      const shaft = await cdp.eval(`(() => {
        const g = window.__lavaris.game, p = g.player, c = g.camera;
        const tx = Math.floor(p.x + p.w / 2), ty = Math.floor(p.y + p.h);
        return { type: g.world.get(tx, ty), sx: (tx - c.x) * 24 + 12, sy: (ty - c.y) * 24 + 12 };
      })()`);
      if (shaft.type === 0) break;
      await click(shaft.sx, shaft.sy);
      await sleep(220);
    }
    gem = await cdp.eval(`(() => {
      const g = window.__lavaris.game, c = g.camera;
      return { type: g.world.get(${gx}, ${gy}), crystals: g.crystals,
        sx: (${gx} - c.x) * 24 + 12, sy: (${gy} - c.y) * 24 + 12 };
    })()`);
    await click(gem.sx, gem.sy);
    await sleep(250);
  }
  const mined = await cdp.eval(`(() => { const g = window.__lavaris.game; return { crystals: g.crystals,
    tile: ${crystal.pick ? `g.world.get(${crystal.pick.x}, ${crystal.pick.y})` : '1'} }; })()`);
  check('left click mines an ember crystal', gem.type === 7 && mined.tile === 0 && mined.crystals === gem.crystals + 1, `crystals ${gem.crystals} -> ${mined.crystals}`);

  await key('KeyE', 'e', 69);
  await sleep(200);
  const frozen = await state();
  check('E spends an ember crystal and freezes the lava', frozen.crystals === 0 && frozen.freeze > 9, `crystals ${frozen.crystals}, freeze ${frozen.freeze.toFixed(1)}`);

  // The frame loop calls step() in every mode, so a paused run must not thaw the freeze.
  await key('Escape', 'Escape', 27);
  await sleep(150);
  const pausedStart = await state();
  await sleep(900);
  const pausedEnd = await state();
  check(
    'a paused run does not burn the freeze',
    pausedEnd.mode === 2 && pausedEnd.freeze >= pausedStart.freeze - 0.05,
    `freeze ${pausedStart.freeze.toFixed(2)} -> ${pausedEnd.freeze.toFixed(2)}`,
  );
  await key('Escape', 'Escape', 27);
  await sleep(150);

  await cdp.eval('window.__lavaris.game.player.y = window.__lavaris.game.lavaY - 0.1');
  await sleep(250);
  const dead = await state();
  check('touching the lava ends the run', dead.mode === 3, `mode ${dead.mode}`);

  await key('KeyR', 'r', 82);
  await sleep(300);
  const restarted = await state();
  check('R restarts a fresh run', restarted.mode === 1 && restarted.score === 0, `mode ${restarted.mode}, score ${restarted.score}`);

  await cdp.eval('window.__lavaris.game.reset(20261128)');
  await sleep(600);
  const embers = (await state()).embers;
  check('embers rise off the lava', embers > 0, `${embers} embers`);

  const milestone = await cdp.eval("(function () { var g = window.__lavaris.game; g.player.x = 60.5; g.player.y = g.world.surfaceAt(60) - 20 - g.player.h; g.step(0.016, { move: 0, jump: false }); return { peak: g.peak, score: g.score, msg: g.message }; })()");
  check('a 20 m peak pays the milestone', milestone.peak >= 20 && milestone.score >= 250, 'peak ' + milestone.peak + ', score ' + milestone.score);

  const shrine = await cdp.eval("(function () { var g = window.__lavaris.game; g.reset(20261128); var s = g.world.shrine; g.player.x = s.x + 2; g.player.y = s.top - g.player.h; g.step(0.016, { move: 0, jump: false }); return { reached: g.shrineReached, score: g.score }; })()");
  check('standing on the Sky Shrine pays the big bonus', shrine.reached === true && shrine.score >= 1500, 'score ' + shrine.score);

  check('no uncaught exceptions', cdp.errors.length === 0, cdp.errors.join(' | '));

  ws.close();
  chrome.kill();
  server.kill();
  const failed = checks.filter((c) => !c.ok);
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
  process.exit(failed.length ? 1 : 0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
