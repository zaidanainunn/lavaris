// The island: one seeded heightmap, grass over dirt over stone, coal and ember-crystal veins,
// a handful of trees, and the Sky Shrine floating far above the ground. Blocks are a flat
// Uint8Array; nothing about the lava lives here, because lava is a rule, not a fluid.
// Ore is cut before the trees go in, and a tree only ever fills empty cells, so no canopy hides
// the ground the player will want to dig.
import { WORLD } from './config.js';

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const WOOD = 4;
export const LEAF = 5;
export const COAL = 6;
export const CRYSTAL = 7;
export const SHRINE = 8;

export function isSolid(type) {
  return type !== AIR;
}

export function isOre(type) {
  return type === COAL || type === CRYSTAL;
}

export function createWorld(rng) {
  const { width, height } = WORLD;
  const tiles = new Uint8Array(width * height);
  const surface = new Int16Array(width);

  const get = (x, y) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return AIR;
    return tiles[y * width + x];
  };
  const set = (x, y, type) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    tiles[y * width + x] = type;
  };

  // A rolling island with both ends sliding into the void.
  const margin = 7;
  const base = 40;
  const p1 = rng() * 6.283;
  const p2 = rng() * 6.283;
  const p3 = rng() * 6.283;
  for (let x = 0; x < width; x += 1) {
    const inland = Math.min(x - margin, width - margin - x);
    if (inland < 0) {
      surface[x] = height;
      continue;
    }
    let h = base + 3.4 * Math.sin(x * 0.085 + p1) + 2.1 * Math.sin(x * 0.21 + p2) + 0.9 * Math.sin(x * 0.53 + p3);
    if (inland < 9) {
      const t = (9 - inland) / 9;
      h += t * t * 26;
    }
    surface[x] = Math.max(8, Math.round(h));
  }

  for (let x = margin; x < width - margin; x += 1) {
    const top = surface[x];
    const depth = 20 + Math.floor(rng() * 9);
    const bottom = Math.min(height - 1, top + depth);
    for (let y = top; y <= bottom; y += 1) {
      const d = y - top;
      set(x, y, d === 0 ? GRASS : d <= 3 ? DIRT : STONE);
    }
  }

  // Ores, deeper for the crystals, a choice for the player: spend the crystal or keep digging.
  for (let x = margin; x < width - margin; x += 1) {
    const top = surface[x];
    for (let y = top + 6; y < height; y += 1) {
      if (get(x, y) !== STONE) continue;
      // The crystal roll comes first: coal's wider roll would otherwise swallow it whole.
      if (y > top + 4 && y < top + 10 && rng() < 0.022) {
        // Ember crystals sit just deep enough to be a gamble: reach them before the lava does.
        set(x, y, CRYSTAL);
      } else if (rng() < 0.05) {
        const n = 2 + Math.floor(rng() * 4);
        for (let i = 0; i < n; i += 1) {
          const ox = x + Math.floor(rng() * 3) - 1;
          const oy = y + Math.floor(rng() * 3) - 1;
          if (get(ox, oy) === STONE) set(ox, oy, COAL);
        }
      }
    }
  }

  // Trees: trunk of wood, a teardrop of leaves. Its wood is the safe way to stock up, because
  // felling a tree lifts the lava less than mining the ground under your feet.
  let tx = margin + 5;
  while (tx < width - margin - 6) {
    if (rng() < 0.52) {
      const top = surface[tx];
      if (get(tx, top) === GRASS) {
        const trunk = 4 + Math.floor(rng() * 3);
        for (let i = 1; i <= trunk; i += 1) if (get(tx, top - i) === AIR) set(tx, top - i, WOOD);
        const cy = top - trunk;
        for (let dx = -2; dx <= 2; dx += 1) {
          for (let dy = -2; dy <= 1; dy += 1) {
            if (Math.abs(dx) === 2 && (dy === 1 || dy === -2)) continue;
            if (get(tx + dx, cy + dy) === AIR) set(tx + dx, cy + dy, LEAF);
          }
        }
        tx += 4;
        continue;
      }
    }
    tx += 1 + Math.floor(rng() * 3);
  }

  // The Sky Shrine: a pale platform high above the island, the far goal of every build.
  const shrineX = Math.floor(width * 0.66);
  const shrineY = 14;
  for (let dx = -5; dx <= 5; dx += 1) {
    for (let dy = 0; dy <= 1; dy += 1) set(shrineX + dx, shrineY + dy, SHRINE);
  }
  set(shrineX - 1, shrineY - 1, SHRINE);
  set(shrineX, shrineY - 1, SHRINE);
  set(shrineX + 1, shrineY - 1, SHRINE);
  set(shrineX, shrineY - 2, SHRINE);

  const spawnX = Math.floor(width * 0.40);
  const spawnGround = surface[spawnX];
  for (let dx = -2; dx <= 2; dx += 1) {
    for (let y = 0; y < spawnGround; y += 1) {
      const t = get(spawnX + dx, y);
      if (t === WOOD || t === LEAF) set(spawnX + dx, y, AIR);
    }
  }

  return {
    width,
    height,
    tiles,
    surface,
    get,
    set,
    spawnX,
    spawnGround,
    shrine: { x: shrineX, top: shrineY, half: 5 },
    surfaceAt: (x) => (x < 0 || x >= width ? height : surface[x]),
  };
}
