// The rules of LAVARIS. One object holds the island, the player, the single lava line and the
// run's score. Breaking lifts the line, placing sinks it, and everything below it is deadly.
// Two guards keep the twist honest: a block may only be placed against something already there,
// and a tile pays its placement score once a run, so dig-and-replace cannot farm points.
import {
  BREAK_RISE,
  FREEZE_SECONDS,
  MILESTONE_STEP,
  PLACE_DROP,
  REACH,
  RISE_PER_SEC,
  SCORE_COAL,
  SCORE_CRYSTAL,
  SCORE_MILESTONE,
  SCORE_PLACE,
  SCORE_SHRINE,
  SEED,
  START_LAVA,
  WORLD,
} from './config.js';
import { createCamera, snapCamera, updateCamera } from './camera.js';
import { createRandom } from './random.js';
import { createWorld, AIR, COAL, CRYSTAL as CRYSTAL_TILE, DIRT, GRASS, SHRINE, STONE, WOOD } from './world.js';
import { overlapsTile, playerCenter, spawnPlayer, stepPlayer } from './player.js';

export const MODE_TITLE = 0;
export const MODE_PLAY = 1;
export const MODE_PAUSED = 2;
export const MODE_LOST = 3;

export const BLOCK_SLOTS = [
  { name: 'Dirt', tile: DIRT },
  { name: 'Stone', tile: STONE },
  { name: 'Wood', tile: WOOD },
];

const keyOf = (x, y) => `${x},${y}`;

export function createGame() {
  const game = {
    seed: SEED,
    world: null,
    player: null,
    camera: createCamera(),
    mode: MODE_TITLE,
    lavaY: START_LAVA,
    score: 0,
    time: 0,
    peak: 0,
    milestones: 0,
    crystals: 0,
    freeze: 0,
    blocksPlaced: 0,
    shrineReached: false,
    message: '',
    messageTime: 0,
    deathReason: '',
    placed: new Set(),
    // Tiles that already paid their placement score this run, so place-dig-repeat cannot farm it.
    scored: new Set(),
    embers: [],
    floaters: [],
    slots: BLOCK_SLOTS.map((s) => ({ ...s, count: 0 })),
    selected: 0,
    shake: 0,
    tick: 0,
  };

  game.reset = (seed = game.seed) => {
    game.seed = seed;
    const rng = createRandom(seed);
    game.world = createWorld(rng);
    game.player = spawnPlayer(game.world);
    game.lavaY = START_LAVA;
    game.score = 0;
    game.time = 0;
    game.peak = 0;
    game.milestones = 0;
    game.crystals = 0;
    game.freeze = 0;
    game.blocksPlaced = 0;
    game.shrineReached = false;
    game.message = '';
    game.messageTime = 0;
    game.deathReason = '';
    game.placed.clear();
    game.scored.clear();
    game.embers.length = 0;
    game.floaters.length = 0;
    game.slots[0].count = 16;
    game.slots[1].count = 10;
    game.slots[2].count = 8;
    game.selected = 0;
    game.shake = 0;
    snapCamera(game.camera, game.player);
  };

  game.feetY = () => game.player.y + game.player.h;
  // Height means how far above the island's own ground the build has climbed.
  game.height = () => {
    const x = Math.max(0, Math.min(game.world.width - 1, Math.floor(game.player.x + game.player.w * 0.5)));
    return Math.max(0, Math.round(game.world.surfaceAt(x) - game.feetY()));
  };
  game.lavaDistance = () => game.lavaY - game.feetY();
  game.frozen = () => game.freeze > 0;

  game.say = (text, seconds = 2.2) => {
    game.message = text;
    game.messageTime = seconds;
  };

  game.addScore = (points, tx, ty, label) => {
    game.score += points;
    if (label) game.floaters.push({ text: label, x: tx + 0.5, y: ty + 0.3, life: 1.4 });
  };

  function inReach(tx, ty) {
    const c = playerCenter(game.player);
    return Math.hypot(tx + 0.5 - c.x, ty + 0.5 - c.y) <= REACH;
  }

  function addToSlots(tile, amount) {
    const slot = game.slots.find((s) => s.tile === tile);
    if (slot) slot.count += amount;
  }

  game.digAt = (tx, ty) => {
    if (game.mode !== MODE_PLAY) return false;
    const type = game.world.get(tx, ty);
    if (type === AIR || type === SHRINE) {
      if (type === SHRINE) game.say('The shrine holds.');
      return false;
    }
    if (!inReach(tx, ty)) {
      game.say('Too far to reach.');
      return false;
    }
    game.world.set(tx, ty, AIR);
    game.placed.delete(keyOf(tx, ty));

    if (!game.frozen()) game.lavaY -= BREAK_RISE;

    if (type === GRASS || type === DIRT) addToSlots(DIRT, 1);
    else if (type === STONE) addToSlots(STONE, 1);
    else if (type === WOOD) addToSlots(WOOD, 1);
    else if (type === COAL) {
      addToSlots(STONE, 1);
      game.addScore(SCORE_COAL, tx, ty, `+${SCORE_COAL}`);
    } else if (type === CRYSTAL_TILE) {
      game.crystals += 1;
      game.addScore(SCORE_CRYSTAL, tx, ty, `+${SCORE_CRYSTAL} EMBER`);
      game.say('Ember crystal. E freezes the lava.');
    }

    game.shake = Math.min(1, game.shake + 0.25);
    game.lastSound = 'break';
    return true;
  };

  game.placeAt = (tx, ty) => {
    if (game.mode !== MODE_PLAY) return false;
    const slot = game.slots[game.selected];
    if (!slot || slot.count <= 0) {
      game.say(`No ${slot ? slot.name.toLowerCase() : 'blocks'} left. Break something.`);
      return false;
    }
    if (game.world.get(tx, ty) !== AIR) return false;
    if (!inReach(tx, ty)) {
      game.say('Too far to reach.');
      return false;
    }
    if (overlapsTile(game.player, tx, ty)) return false;
    if (ty + 1 > game.lavaY - 0.05) {
      game.say('The lava would swallow it.');
      return false;
    }
    const hasNeighbour =
      game.world.get(tx - 1, ty) !== AIR ||
      game.world.get(tx + 1, ty) !== AIR ||
      game.world.get(tx, ty - 1) !== AIR ||
      game.world.get(tx, ty + 1) !== AIR;
    if (!hasNeighbour) {
      game.say('Build from what is already there.');
      return false;
    }

    slot.count -= 1;
    game.world.set(tx, ty, slot.tile);
    game.placed.add(keyOf(tx, ty));
    game.lavaY = Math.min(WORLD.height, game.lavaY + PLACE_DROP);
    const key = keyOf(tx, ty);
    if (ty + 1 <= game.lavaY && !game.scored.has(key)) {
      game.scored.add(key);
      game.blocksPlaced += 1;
      game.addScore(SCORE_PLACE, tx, ty, `+${SCORE_PLACE}`);
    }
    game.lastSound = 'place';
    return true;
  };

  game.forcePlace = (tx, ty, tile) => {
    game.world.set(tx, ty, tile);
    game.placed.add(keyOf(tx, ty));
  };

  game.freezeLava = () => {
    if (game.mode !== MODE_PLAY) return false;
    if (game.freeze > 0) {
      game.say('The lava is already frozen.');
      return false;
    }
    if (game.crystals <= 0) {
      game.say('No ember crystal. E needs one.');
      return false;
    }
    game.crystals -= 1;
    game.freeze = FREEZE_SECONDS;
    game.say('LAVA FROZEN — 10 seconds', 2.4);
    game.lastSound = 'freeze';
    return true;
  };

  game.die = (reason) => {
    if (game.mode === MODE_LOST) return;
    game.mode = MODE_LOST;
    game.deathReason = reason;
    game.lastSound = 'death';
  };

  game.checkShrine = () => {
    if (game.shrineReached) return;
    const s = game.world.shrine;
    const p = game.player;
    if (p.y + p.h <= s.top + 0.4 && p.y + p.h >= s.top - 0.6 && p.x + p.w > s.x - s.half && p.x < s.x + s.half + 1) {
      game.shrineReached = true;
      game.addScore(SCORE_SHRINE, s.x, s.top - 1, `+${SCORE_SHRINE} SHRINE`);
      game.say('SKY SHRINE CLAIMED  +1500', 3.4);
      game.lastSound = 'shrine';
    }
  };

  function updateEmbers(dt) {
    const cam = game.camera;
    const active = game.mode === MODE_PLAY || game.mode === MODE_TITLE;
    if (active && game.embers.length < 70 && Math.random() < 0.75) {
      const y = game.lavaY;
      if (y < cam.y + cam.h + 2) {
        game.embers.push({
          x: cam.x + Math.random() * cam.w,
          y: Math.min(cam.y + cam.h, y) - Math.random() * 0.6,
          vy: 0.9 + Math.random() * 1.9,
          vx: (Math.random() - 0.5) * 0.5,
          life: 1.2 + Math.random() * 1.6,
          size: 1.5 + Math.random() * 2.2,
        });
      }
    }
    for (let i = game.embers.length - 1; i >= 0; i -= 1) {
      const e = game.embers[i];
      e.y -= e.vy * dt;
      e.x += e.vx * dt;
      e.life -= dt;
      if (e.life <= 0 || e.y < cam.y - 1) game.embers.splice(i, 1);
    }
    for (let i = game.floaters.length - 1; i >= 0; i -= 1) {
      const f = game.floaters[i];
      f.y -= dt * 1.1;
      f.life -= dt;
      if (f.life <= 0) game.floaters.splice(i, 1);
    }
  }

  game.step = (dt, input) => {
    game.tick += dt;

    if (game.mode !== MODE_PLAY) {
      if (game.mode === MODE_TITLE) updateEmbers(dt);
      game.shake = Math.max(0, game.shake - dt * 1.5);
      if (game.messageTime > 0) game.messageTime -= dt;
      return;
    }

    const frozen = game.freeze > 0;
    if (game.freeze > 0) game.freeze = Math.max(0, game.freeze - dt);
    game.time += dt;
    if (!frozen) game.lavaY -= RISE_PER_SEC * dt;

    stepPlayer(game.player, game.world, dt, input.move, input.jump);

    const feet = game.feetY();
    const h = game.height();
    if (h > game.peak) game.peak = h;
    while (game.peak >= (game.milestones + 1) * MILESTONE_STEP) {
      game.milestones += 1;
      game.score += SCORE_MILESTONE;
      game.say(`MILESTONE ${game.milestones * MILESTONE_STEP} m  +${SCORE_MILESTONE}`, 2.6);
      game.lastSound = 'milestone';
      game.shake = 1;
    }

    game.checkShrine();
    if (feet > game.lavaY) game.die('The lava took you.');
    if (game.messageTime > 0) game.messageTime -= dt;
    game.shake = Math.max(0, game.shake - dt * 2.2);

    updateCamera(game.camera, game.player, dt);
    updateEmbers(dt);
  };

  game.reset();
  return game;
}
