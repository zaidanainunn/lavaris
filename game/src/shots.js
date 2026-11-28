// The staged scenes behind ?shot=cover|save|title|over, and the C debug key. Each one starts from
// the fixed seed and builds the scene out of the game's own blocks, lava line and player, so the
// screenshots are real renders of the same rules the game plays by.
// Nothing here is reachable from the title screen or from play: the import runs only when the
// page is opened with ?shot=.
import { TILE } from './config.js';
import { MODE_PLAY, MODE_TITLE } from './game.js';
import { AIR, DIRT, STONE } from './world.js';

function stack(game, x0, y0, width, height, tile = DIRT) {
  for (let h = 0; h < height; h += 1) {
    for (let w = 0; w < width; w += 1) game.forcePlace(x0 + w, y0 + h, tile);
  }
}

function clearAir(game, x0, x1, y0, y1) {
  for (let x = x0; x <= x1; x += 1) {
    for (let y = y0; y <= y1; y += 1) game.world.set(x, y, AIR);
  }
}

function sparkleEmbers(game, count) {
  const cam = game.camera;
  for (let i = 0; i < count; i += 1) {
    game.embers.push({
      x: cam.x + (((i * 37) % 100) / 100) * cam.w,
      y: game.lavaY - (((i * 13) % 100) / 100) * 5,
      vy: 0.6,
      vx: 0,
      life: 1.2 + ((i * 7) % 10) / 10,
      size: 2 + (i % 3),
    });
  }
}

function centerCamera(game, worldX, worldY) {
  const cam = game.camera;
  cam.x = Math.max(0, Math.min(game.world.width - cam.w, worldX - cam.w / 2));
  cam.y = Math.max(0, Math.min(game.world.height - cam.h, worldY));
}

function standOn(game, tileX, width, feetY) {
  const p = game.player;
  p.x = tileX + (width - p.w) / 2;
  p.y = feetY - p.h;
  p.vx = 0;
  p.vy = 0;
  p.onGround = true;
}

/** Scene 1 — the cover: one tall build, a lava lake under it, the height reading on the HUD. */
function stageCover(game) {
  game.reset(20261128 + 101);
  const cx = 74;
  const ground = game.world.surfaceAt(cx);

  clearAir(game, cx - 18, cx + 18, 0, game.world.height - 1);
  // A three-wide spur stays behind the tower, so the build rises straight out of the lava.
  for (let x = cx - 1; x <= cx + 1; x += 1) {
    for (let y = ground; y < game.world.height; y += 1) game.world.set(x, y, DIRT);
  }

  game.lavaY = ground + 6;
  const top = ground - 11;
  stack(game, cx - 2, ground - 9, 4, 9, DIRT);
  stack(game, cx - 3, top, 6, 2, STONE);
  standOn(game, cx - 3, 6, top);
  // Frame the build left of centre so the score plate never covers its top.
  centerCamera(game, cx + 9, top - 5);

  game.mode = MODE_PLAY;
  game.score = 640;
  game.peak = game.height();
  game.time = 51;
  game.slots[0].count = 11;
  game.slots[1].count = 6;
  game.slots[2].count = 4;
  game.crystals = 2;
  game.freeze = 0;
  game.message = '';
  game.messageTime = 0;
  sparkleEmbers(game, 26);
  return { x: -40, y: -40 };
}

/** Scene 2 — the save: the block just placed under the player's feet, lava right below the tower. */
function stageSave(game) {
  game.reset(20261128 + 202);
  const cx = 70;
  const ground = game.world.surfaceAt(cx);

  // Clear what stands above the ground so the build is easy to read; the island itself stays.
  clearAir(game, cx - 13, cx + 13, 0, ground - 1);

  const top = ground - 5;
  stack(game, cx - 1, top, 3, 5, DIRT);
  game.lavaY = ground + 0.5;
  standOn(game, cx - 1, 3, top);
  centerCamera(game, cx + 0.5, top - 12);

  game.mode = MODE_PLAY;
  game.score = 90;
  game.peak = game.height();
  game.time = 12;
  game.slots[0].count = 7;
  game.slots[1].count = 10;
  game.slots[2].count = 8;
  game.crystals = 1;
  game.message = 'PLACED  \u00b7  LAVA DOWN 0.5 m';
  game.messageTime = 8;
  game.floaters.push({ text: 'LAVA \u22120.5 m', x: cx - 3.1, y: top + 0.5, life: 8 });
  game.floaters.push({ text: '+10', x: cx + 3.2, y: top - 0.9, life: 8 });
  sparkleEmbers(game, 30);

  // The cursor rests on the block that was just placed, so its outline shows in the shot.
  return { x: (cx - game.camera.x) * TILE + 12, y: (top - game.camera.y) * TILE + 12 };
}

/** Scene 3 — the title screen over a quiet island. */
function stageTitle(game) {
  game.reset(20261128 + 303);
  game.mode = MODE_TITLE;
  // A vista over the island's western drop, where the ground runs into the lava sea.
  const edgeX = 22;
  centerCamera(game, edgeX, game.world.surfaceAt(edgeX) - 13);
  sparkleEmbers(game, 18);
  return { x: 0, y: 0 };
}

/** Scene 4 — the game over screen, with a run's score and its tallest build behind it. */
function stageOver(game) {
  game.reset(20261128 + 404);
  const cx = 66;
  const ground = game.world.surfaceAt(cx);

  clearAir(game, cx - 12, cx + 12, 0, ground - 1);
  game.lavaY = ground + 2;
  const top = ground - 9;
  stack(game, cx, top, 2, 9, DIRT);
  stack(game, cx - 2, top + 3, 4, 1, STONE);

  game.score = 1480;
  game.time = 137;
  game.slots[0].count = 3;
  game.slots[1].count = 1;
  game.slots[2].count = 0;
  game.crystals = 0;
  standOn(game, cx, 2, top);
  game.peak = game.height();
  centerCamera(game, cx + 0.5, top - 13);
  game.die('The lava took you.');
  game.message = '';
  game.messageTime = 0;
  sparkleEmbers(game, 22);
  return { x: 0, y: 0 };
}

export function stageShot(name, game) {
  if (name === 'cover') return stageCover(game);
  if (name === 'save') return stageSave(game);
  if (name === 'over') return stageOver(game);
  return stageTitle(game);
}

/** The C key: stage a tower and a lava line under the player, for a quick screenshot. */
export function stageDebugTower(game) {
  const cx = Math.floor(game.player.x);
  const base = Math.floor(game.player.y + game.player.h) - 1;
  for (let i = 0; i < 6; i += 1) {
    for (let w = 0; w < 2; w += 1) {
      if (game.world.get(cx + w, base - i) === AIR) game.forcePlace(cx + w, base - i, DIRT);
    }
  }
  game.player.y = base - 6 - game.player.h;
  game.lavaY = base + 1.5;
  game.peak = Math.max(game.peak, 6);
}
