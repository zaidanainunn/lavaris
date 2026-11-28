// The camera follows the build, clamped to the island. screenToTile is the one function that
// turns a mouse click into a block coordinate.
// The clamp uses the same tile maths as the world, so the frame never shows past the island's
// edge, and a click can never land on a block that is not there.
import { TILE, VIEW, WORLD } from './config.js';

export function createCamera() {
  return { x: 0, y: 0, w: VIEW.width / TILE, h: VIEW.height / TILE };
}

// Keep the player a little above the middle, so the lava line under the island stays in frame.
const LOOK_DOWN = 0.45;

export function snapCamera(cam, player) {
  cam.x = clampX(player.x + player.w * 0.5 - cam.w * 0.5);
  cam.y = clampY(player.y + player.h * 0.5 - cam.h * LOOK_DOWN);
}

export function updateCamera(cam, player, dt) {
  const tx = clampX(player.x + player.w * 0.5 - cam.w * 0.5);
  const ty = clampY(player.y + player.h * 0.5 - cam.h * LOOK_DOWN);
  const k = 1 - Math.exp(-dt * 7);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * k;
}

function clampX(x) {
  return Math.max(0, Math.min(WORLD.width - VIEW.width / TILE, x));
}

function clampY(y) {
  return Math.max(0, Math.min(WORLD.height - VIEW.height / TILE, y));
}

/** Screen pixel (canvas space) -> block tile. */
export function screenToTile(cam, px, py) {
  return { x: Math.floor(cam.x + px / TILE), y: Math.floor(cam.y + py / TILE) };
}

/** Block tile -> screen pixel of its top-left corner. */
export function tileToScreen(cam, tx, ty) {
  return { x: (tx - cam.x) * TILE, y: (ty - cam.y) * TILE };
}
