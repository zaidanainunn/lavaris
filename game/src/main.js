// Boot and the one loop: input is read every frame, the run advances in fixed 1/60 s steps and the
// renderer paints. Title, play, pause and the lava's win screen.
//
// ?seed=N picks a world (the default seed is fixed). ?shot=cover|save|title|over stages a scene,
// paints it three times and sets window.__shotReady for the screenshot rig.
// The fixed step is what keeps the lava's creep and the player's jump identical on every machine;
// a slow frame advances the same run in more steps, never in bigger ones.
import { BEST_KEY, SEED, STEP } from './config.js';
import { screenToTile } from './camera.js';
import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : SEED;

const canvas = document.getElementById('game');
const game = createGame();
if (seed !== SEED) game.reset(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function readBest() {
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    if (!raw) return { score: 0, height: 0 };
    const parsed = JSON.parse(raw);
    return { score: Number(parsed.score) || 0, height: Number(parsed.height) || 0 };
  } catch {
    return { score: 0, height: 0 };
  }
}

function writeBest(next) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(next));
  } catch {
    // Storage can be off; the best then lasts this visit only.
  }
}

let best = readBest();

function startRun() {
  game.reset(seed);
  game.mode = MODE_PLAY;
  audio.unlock();
  audio.play('start');
}

function finishRun() {
  const next = { score: Math.max(best.score, game.score), height: Math.max(best.height, game.peak) };
  if (next.score !== best.score || next.height !== best.height) {
    best = next;
    writeBest(best);
  }
}

function runShot(name) {
  const mouse = stageShot(name, game);
  const bestForShot = name === 'over' ? { score: 2380, height: 24 } : best;
  let painted = 0;
  function paint() {
    renderer.draw(game, mouse, bestForShot, 4.2);
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let accumulator = 0;
  let last = performance.now();
  let clock = 0;
  let warnTimer = 0;

  function handleClicks() {
    for (const click of input.clicks) {
      if (game.mode === MODE_TITLE || game.mode === MODE_LOST) {
        startRun();
        continue;
      }
      if (game.mode !== MODE_PLAY) continue;
      const tile = screenToTile(game.camera, click.x, click.y);
      if (click.button === 0) game.digAt(tile.x, tile.y);
      else if (click.button === 2) game.placeAt(tile.x, tile.y);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    accumulator += dt;
    clock += dt;

    if (input.wasPressed('Escape')) {
      if (game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
      else if (game.mode === MODE_PAUSED) game.mode = MODE_PLAY;
    }
    if (input.wasPressed('KeyR') && (game.mode === MODE_LOST || game.mode === MODE_PLAY)) startRun();
    if (game.mode === MODE_TITLE && input.wasPressed('Space')) startRun();
    if (game.mode === MODE_PAUSED && input.wasPressed('KeyR')) startRun();
    if (game.mode === MODE_PLAY && input.wasPressed('KeyE')) game.freezeLava();
    if (game.mode === MODE_PLAY) {
      if (input.wasPressed('Digit1')) game.selected = 0;
      else if (input.wasPressed('Digit2')) game.selected = 1;
      else if (input.wasPressed('Digit3')) game.selected = 2;
    }

    handleClicks();

    while (accumulator >= STEP) {
      const before = game.mode;
      game.step(STEP, { move: input.move(), jump: input.jump() });
      if (game.lastSound) {
        audio.play(game.lastSound);
        game.lastSound = null;
      }
      if (before === MODE_PLAY && game.mode === MODE_LOST) finishRun();
      accumulator -= STEP;
    }

    if (game.mode === MODE_PLAY && game.lavaDistance() < 7 && !game.frozen()) {
      warnTimer -= 1 / 60;
      if (warnTimer <= 0) {
        audio.play('warning');
        warnTimer = 1.5;
      }
    } else {
      warnTimer = 0;
    }

    renderer.draw(game, input.mouse, best, clock);
    input.endFrame();
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.mode === MODE_PLAY) game.mode = MODE_PAUSED;
  });
  requestAnimationFrame(frame);
}

// A small handle for the screenshot rig and for poking at a run in the console.
window.__lavaris = { game, startRun };

if (shot) runShot(shot);
else runGame();
