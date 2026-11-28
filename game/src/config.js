// Every number and colour the game leans on lives here, so the twist can be tuned in one place.
// The twist: lava is one horizontal line. Breaking a block lifts it, placing a block sinks it.
// Tuning note: the line's own creep (RISE_PER_SEC) is what makes standing still fatal, while one
// break or one place moves it roughly fifteen times as far, so every click is a real decision.

export const TILE = 24;
export const STEP = 1 / 60;
export const VIEW = { width: 1280, height: 720 };
export const WORLD = { width: 150, height: 92 };

export const SEED = 20261128;

// Player body, in tiles.
export const PLAYER_W = 0.72;
export const PLAYER_H = 1.72;
export const MOVE_SPEED = 8.2;
export const JUMP_SPEED = 15.2;
export const GRAVITY = 40;

// The lava line, in tile rows. Rows below it are deadly, and the island's underside already sits
// in it: the starting island is being eaten from below, and every broken block feeds it.
export const START_LAVA = 50;
export const RISE_PER_SEC = 0.035;
export const BREAK_RISE = 0.55;
export const PLACE_DROP = 0.55;

// Scoring.
export const SCORE_PLACE = 10;
export const SCORE_COAL = 25;
export const SCORE_CRYSTAL = 50;
export const SCORE_MILESTONE = 250;
export const MILESTONE_STEP = 20;
export const SCORE_SHRINE = 1500;

export const FREEZE_SECONDS = 10;
export const REACH = 5.6;

export const BEST_KEY = 'lavaris.best.v1';

export const PALETTE = {
  skyTop: '#0d0819',
  skyMid: '#241339',
  skyLow: '#4c2453',
  skyHorizon: '#a95a4e',
  skyHaze: 'rgba(196, 118, 92, 0.28)',
  sun: '#d9c3e2',
  hillFar: '#2b1a3f',
  hillMid: '#211331',
  hillNear: '#170d24',
  cloud: 'rgba(124, 88, 142, 0.40)',
  cloudLit: 'rgba(180, 138, 182, 0.28)',

  lavaDeep: '#8a1a02',
  lavaBase: '#ec4a00',
  lavaBright: '#ff7a10',
  lavaHot: '#ffcf86',
  lavaGlow: 'rgba(255, 106, 18, 0.30)',
  ember: '#ffab5e',

  grass: '#4a7f53',
  grassLit: '#6da26d',
  grassDark: '#2e5637',
  dirt: '#63432e',
  dirtAlt: '#553827',
  dirtDark: '#3b2618',
  stone: '#464e66',
  stoneAlt: '#3c435a',
  stoneDark: '#2b3145',
  wood: '#6d4a31',
  woodAlt: '#5a3b25',
  woodDark: '#40291a',
  leaf: '#2f6a57',
  leafAlt: '#275a49',
  leafLit: '#3d8968',
  coal: '#1d212c',
  crystal: '#b98cff',
  crystalLit: '#ead9ff',
  shrine: '#cbc0e6',
  shrineAlt: '#b3a6d6',
  shrineDark: '#8d7fb8',
  shrineLit: '#f1eaff',

  ink: '#0d0816',
  silhouette: '#150e20',
  silhouetteStone: '#141324',
  silhouetteWood: '#1c1317',
  rim: '#ff8b3d',
  rimHot: '#ffd7a6',

  text: '#f0e8ff',
  textDim: '#b8a6d0',
  panel: 'rgba(14, 9, 24, 0.62)',
  panelEdge: 'rgba(186, 164, 224, 0.28)',
  target: '#efe6ff',
  frost: '#a8ecff',
  good: '#8ff0c8',
};

export const FONT_DISPLAY = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const FONT_MONO = 'Consolas, "Courier New", ui-monospace, monospace';
