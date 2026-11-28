// All the drawing. Canvas 2D only: a dusk sky, parallax hills and clouds, beveled voxel tiles,
// the player's build as one dark silhouette rimmed by the lava, the lava line itself, and the HUD.
// The sections run in the order draw() paints them: sky and depth, blocks, lava, actors, HUD,
// then the full-screen modes, so reading down the file is reading the frame.
import { FONT_DISPLAY, FONT_MONO, MILESTONE_STEP, PALETTE, SCORE_MILESTONE, TILE, VIEW } from './config.js';
import { screenToTile } from './camera.js';
import { AIR, COAL, CRYSTAL, DIRT, GRASS, LEAF, SHRINE, STONE, WOOD } from './world.js';
import { MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE } from './game.js';

const T = TILE;

function hash2(x, y) {
  const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function panel(x, y, w, h, alpha = 0.62) {
  ROUND(x, y, w, h, 10);
  ctx.fillStyle = `rgba(14, 9, 24, ${alpha})`;
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  ctx.stroke();
}

function ROUND(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

let ctx = null;

export function createRenderer(canvas) {
  canvas.width = VIEW.width;
  canvas.height = VIEW.height;
  ctx = canvas.getContext('2d');
  return { draw };
}

function draw(game, mouse, best, clock) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.letterSpacing = '0px';

  drawSky(game, clock);
  drawHills(game);
  drawClouds(game, clock);

  const cam = game.camera;
  const shake = game.shake;
  const sx = shake > 0 ? Math.sin(clock * 61) * shake * 3.5 : 0;
  const sy = shake > 0 ? Math.cos(clock * 47) * shake * 3.5 : 0;

  ctx.save();
  ctx.translate(Math.round(-cam.x * T + sx), Math.round(-cam.y * T + sy));
  drawTiles(game);
  drawShrineGlow(game, clock);
  drawPlaced(game);
  drawLava(game, clock);
  drawEmbers(game);
  drawTarget(game, mouse);
  drawPlayer(game, clock);
  drawFloaters(game);
  ctx.restore();

  drawHud(game, best, clock);
  if (game.mode === MODE_TITLE) drawTitle(game, best, clock);
  else if (game.mode === MODE_PAUSED) drawPause();
  else if (game.mode === MODE_LOST) drawLost(game, best, clock);
}

/* ---------------------------------------------------------------- sky and depth */

function drawSky(game, clock) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.height);
  g.addColorStop(0, PALETTE.skyTop);
  g.addColorStop(0.38, PALETTE.skyMid);
  g.addColorStop(0.68, PALETTE.skyLow);
  g.addColorStop(0.9, PALETTE.skyHorizon);
  g.addColorStop(1, '#6d3742');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  // Faint stars in the violet, fading toward the horizon glow.
  for (let i = 0; i < 46; i += 1) {
    const x = hash2(i, 3) * VIEW.width;
    const y = hash2(i, 9) * VIEW.height * 0.55;
    const a = (0.16 + hash2(i, 17) * 0.5) * (1 - y / (VIEW.height * 0.7));
    const twinkle = 0.75 + 0.25 * Math.sin(clock * 1.4 + i);
    ctx.fillStyle = `rgba(226, 214, 255, ${Math.max(0, a * twinkle)})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // A pale dusk disc, low and behind the hills.
  const sunX = VIEW.width * 0.71;
  const sunY = VIEW.height * 0.72 + (game.camera.y - 26) * 2;
  const glow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 230);
  glow.addColorStop(0, 'rgba(226, 205, 226, 0.34)');
  glow.addColorStop(0.5, 'rgba(206, 160, 180, 0.12)');
  glow.addColorStop(1, 'rgba(206, 160, 180, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 240, sunY - 240, 480, 480);
  ctx.fillStyle = 'rgba(233, 214, 232, 0.5)';
  ctx.beginPath();
  ctx.arc(sunX, sunY, 46, 0, Math.PI * 2);
  ctx.fill();
}

function drawHills(game) {
  const cam = game.camera;
  const base = VIEW.height * 0.80 + (cam.y - 26) * T * 0.3;
  const layers = [
    { off: 0.18, amp: 62, y: base - 26, color: PALETTE.hillFar, freq: 0.0022, phase: 1.7 },
    { off: 0.34, amp: 44, y: base + 8, color: PALETTE.hillMid, freq: 0.0035, phase: 4.1 },
    { off: 0.52, amp: 30, y: base + 46, color: PALETTE.hillNear, freq: 0.0052, phase: 2.3 },
  ];
  for (const layer of layers) {
    const shift = cam.x * T * layer.off;
    ctx.beginPath();
    ctx.moveTo(0, VIEW.height);
    for (let x = 0; x <= VIEW.width + 8; x += 8) {
      const wx = x + shift;
      const y =
        layer.y -
        layer.amp * (0.62 * Math.sin(wx * layer.freq + layer.phase) + 0.38 * Math.sin(wx * layer.freq * 2.7 + layer.phase * 1.9));
      ctx.lineTo(x, y);
    }
    ctx.lineTo(VIEW.width, VIEW.height);
    ctx.closePath();
    ctx.fillStyle = layer.color;
    ctx.fill();
  }
}

function drawClouds(game, clock) {
  const cam = game.camera;
  for (let i = 0; i < 7; i += 1) {
    const speed = 3 + hash2(i, 5) * 4;
    const w = 150 + hash2(i, 11) * 190;
    const span = VIEW.width + 520;
    let x = (hash2(i, 21) * span + clock * speed - cam.x * T * 0.09) % span;
    if (x < -260) x += span;
    x -= 260;
    const y = 54 + hash2(i, 31) * 240 - (cam.y - 26) * 3;
    ctx.fillStyle = PALETTE.cloud;
    ROUND(x, y, w, 16, 8);
    ctx.fill();
    ROUND(x + w * 0.18, y - 12, w * 0.5, 16, 8);
    ctx.fill();
    ctx.fillStyle = PALETTE.cloudLit;
    ROUND(x + w * 0.2, y - 2, w * 0.42, 7, 4);
    ctx.fill();
  }
}

/* ---------------------------------------------------------------- blocks */

function tileColors(type) {
  switch (type) {
    case GRASS:
      return [PALETTE.dirt, PALETTE.dirtAlt, PALETTE.dirtDark];
    case DIRT:
      return [PALETTE.dirt, PALETTE.dirtAlt, PALETTE.dirtDark];
    case STONE:
      return [PALETTE.stone, PALETTE.stoneAlt, PALETTE.stoneDark];
    case WOOD:
      return [PALETTE.wood, PALETTE.woodAlt, PALETTE.woodDark];
    case LEAF:
      return [PALETTE.leaf, PALETTE.leafAlt, PALETTE.leafLit];
    case COAL:
      return [PALETTE.stone, PALETTE.stoneAlt, PALETTE.stoneDark];
    case CRYSTAL:
      return [PALETTE.stone, PALETTE.stoneAlt, PALETTE.stoneDark];
    case SHRINE:
      return [PALETTE.shrine, PALETTE.shrineAlt, PALETTE.shrineDark];
    default:
      return [PALETTE.stone, PALETTE.stoneAlt, PALETTE.stoneDark];
  }
}

function drawTile(type, px, py, x, y) {
  const [base, alt, dark] = tileColors(type);
  const h = hash2(x * 1.7, y * 2.3);
  ctx.fillStyle = base;
  ctx.fillRect(px, py, T, T);

  if (type === GRASS) {
    ctx.fillStyle = PALETTE.grass;
    ctx.fillRect(px, py, T, 8);
    ctx.fillStyle = PALETTE.grassLit;
    ctx.fillRect(px, py, T, 2);
    // Irregular blades so the top edge reads as turf, not a stripe.
    const blades = 2 + Math.floor(h * 3);
    for (let i = 0; i < blades; i += 1) {
      const bx = px + Math.floor(hash2(x, y + i) * (T - 3));
      const bh = 2 + Math.floor(hash2(x + i, y) * 4);
      ctx.fillStyle = PALETTE.grassDark;
      ctx.fillRect(bx, py + 8, 2, bh);
    }
  } else if (type === STONE || type === COAL || type === CRYSTAL) {
    ctx.fillStyle = alt;
    ctx.fillRect(px + 2 + Math.floor(h * 8), py + 3, 9, 8);
    ctx.fillStyle = dark;
    ctx.fillRect(px + T - 8, py + T - 11, 6, 8);
  } else if (type === WOOD) {
    ctx.fillStyle = alt;
    ctx.fillRect(px + 5, py, 3, T);
    ctx.fillRect(px + 15, py, 2, T);
    ctx.fillStyle = dark;
    ctx.fillRect(px + 10, py, 2, T);
  } else if (type === LEAF) {
    ctx.fillStyle = alt;
    ctx.fillRect(px + 3, py + 4, 7, 6);
    ctx.fillRect(px + 13, py + 12, 7, 6);
    ctx.fillStyle = PALETTE.leafLit;
    ctx.fillRect(px + 14, py + 3, 5, 3);
  }

  if (type === COAL) {
    ctx.fillStyle = PALETTE.coal;
    ctx.fillRect(px + 4, py + 5, 7, 5);
    ctx.fillRect(px + 13, py + 12, 6, 6);
    ctx.fillRect(px + 15, py + 4, 4, 4);
  }

  if (type === CRYSTAL) {
    ctx.fillStyle = PALETTE.crystal;
    const cx = px + T * 0.5;
    ctx.beginPath();
    ctx.moveTo(cx, py + 4);
    ctx.lineTo(px + T - 5, py + T * 0.52);
    ctx.lineTo(cx, py + T - 4);
    ctx.lineTo(px + 5, py + T * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.crystalLit;
    ctx.beginPath();
    ctx.moveTo(cx, py + 6);
    ctx.lineTo(cx + 4, py + T * 0.5);
    ctx.lineTo(cx, py + T - 8);
    ctx.closePath();
    ctx.fill();
  }

  if (type === SHRINE) {
    ctx.fillStyle = PALETTE.shrineLit;
    ctx.fillRect(px + 2, py + 2, T - 4, 2);
    ctx.fillStyle = PALETTE.shrineDark;
    ctx.fillRect(px + 2, py + T - 4, T - 4, 2);
    ctx.fillRect(px + T * 0.5 - 2, py + 8, 4, 6);
  }

  // Hard voxel bevel: light from above-left, shade below-right.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.07)';
  ctx.fillRect(px, py, T, 1);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(px, py + T - 2, T, 2);
  ctx.fillRect(px + T - 2, py, 2, T);
}

function drawTiles(game) {
  const cam = game.camera;
  const world = game.world;
  const x0 = Math.max(0, Math.floor(cam.x) - 1);
  const x1 = Math.min(world.width - 1, Math.ceil(cam.x + cam.w) + 1);
  const y0 = Math.max(0, Math.floor(cam.y) - 1);
  const y1 = Math.min(world.height - 1, Math.ceil(cam.y + cam.h) + 1);
  for (let y = y0; y <= y1; y += 1) {
    for (let x = x0; x <= x1; x += 1) {
      const type = world.get(x, y);
      if (type === AIR) continue;
      if (game.placed.has(`${x},${y}`)) continue;
      drawTile(type, x * T, y * T, x, y);
    }
  }
}

function drawShrineGlow(game, clock) {
  const s = game.world.shrine;
  const cx = (s.x + 0.5) * T;
  const cy = (s.top + 0.5) * T;
  const pulse = 0.85 + 0.15 * Math.sin(clock * 1.6);
  const g = ctx.createRadialGradient(cx, cy, 8, cx, cy, 210 * pulse);
  g.addColorStop(0, 'rgba(206, 186, 255, 0.30)');
  g.addColorStop(0.45, 'rgba(170, 130, 255, 0.12)');
  g.addColorStop(1, 'rgba(170, 130, 255, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - 220, cy - 220, 440, 440);

  ctx.fillStyle = 'rgba(226, 214, 255, 0.55)';
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.letterSpacing = '4px';
  ctx.textAlign = 'center';
  ctx.fillText('SKY SHRINE', cx, (s.top - 3.4) * T);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
}

/** The player's build: one merged silhouette, hard-rimmed on the side the lava lights. */
function drawPlaced(game) {
  const cam = game.camera;
  const keys = game.placed;
  if (keys.size === 0) return;
  const x0 = cam.x - 2;
  const x1 = cam.x + cam.w + 2;
  const y0 = cam.y - 2;
  const y1 = cam.y + cam.h + 2;

  const visible = [];
  for (const key of keys) {
    const comma = key.indexOf(',');
    const x = Number(key.slice(0, comma));
    const y = Number(key.slice(comma + 1));
    if (x < x0 || x > x1 || y < y0 || y > y1) continue;
    visible.push([x, y, key]);
  }

  for (const [x, y] of visible) {
    const type = game.world.get(x, y);
    ctx.fillStyle = type === STONE ? PALETTE.silhouetteStone : type === WOOD ? PALETTE.silhouetteWood : PALETTE.silhouette;
    ctx.fillRect(x * T, y * T, T, T);
  }

  for (const [x, y, key] of visible) {
    if (keys.has(`${x},${y + 1}`)) continue;
    ctx.fillStyle = PALETTE.rim;
    ctx.fillRect(x * T, (y + 1) * T - 4, T, 3);
    ctx.fillStyle = PALETTE.rimHot;
    ctx.fillRect(x * T, (y + 1) * T - 1, T, 1);
  }

  for (const [x, y] of visible) {
    if (!keys.has(`${x - 1},${y}`)) {
      ctx.fillStyle = 'rgba(255, 150, 72, 0.5)';
      ctx.fillRect(x * T, y * T, 2, T);
    }
    if (!keys.has(`${x + 1},${y}`)) {
      ctx.fillStyle = 'rgba(255, 150, 72, 0.32)';
      ctx.fillRect((x + 1) * T - 2, y * T, 2, T);
    }
  }
}

/* ---------------------------------------------------------------- lava */

function drawLava(game, clock) {
  const cam = game.camera;
  const lavaPx = game.lavaY * T;
  const bottom = (cam.y + cam.h) * T + 8;
  const left = cam.x * T - 8;
  const right = (cam.x + cam.w) * T + 8;
  if (lavaPx > bottom) return;

  const glow = ctx.createLinearGradient(0, lavaPx - 110, 0, lavaPx);
  glow.addColorStop(0, 'rgba(255, 106, 18, 0)');
  glow.addColorStop(1, 'rgba(255, 106, 18, 0.22)');
  ctx.fillStyle = glow;
  ctx.fillRect(left, lavaPx - 110, right - left, 110);

  const wave = (x) =>
    lavaPx + Math.sin(x * 0.032 + clock * 1.9) * 2.4 + Math.sin(x * 0.013 - clock * 1.1) * 4.2;
  const body = ctx.createLinearGradient(0, lavaPx, 0, lavaPx + 380);
  body.addColorStop(0, PALETTE.lavaBright);
  body.addColorStop(0.1, PALETTE.lavaBase);
  body.addColorStop(0.38, '#c03000');
  body.addColorStop(1, PALETTE.lavaDeep);

  ctx.globalAlpha = 0.94;
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(left, wave(left));
  for (let x = left; x <= right; x += 10) ctx.lineTo(x, wave(x));
  ctx.lineTo(right, bottom);
  ctx.lineTo(left, bottom);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;

  ctx.beginPath();
  ctx.moveTo(left, wave(left));
  for (let x = left; x <= right; x += 10) ctx.lineTo(x, wave(x));
  ctx.strokeStyle = PALETTE.lavaHot;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255, 154, 60, 0.55)';
  ctx.lineWidth = 7;
  ctx.stroke();

  // Slow breathing bands under the crest, so the surface reads as a liquid and not a fill.
  for (let i = 1; i <= 4; i += 1) {
    ctx.beginPath();
    const yOff = i * 26 + Math.sin(clock * 0.9 + i) * 4;
    for (let x = left; x <= right; x += 16) {
      ctx.lineTo(x, lavaPx + yOff + Math.sin(x * 0.02 + clock * 1.2 + i) * 3);
    }
    ctx.strokeStyle = `rgba(255, 176, 96, ${0.10 - i * 0.015})`;
    ctx.lineWidth = 5;
    ctx.stroke();
  }

  // Slow dark plates drifting on the surface.
  for (let i = 0; i < 12; i += 1) {
    const base = hash2(i, 41) * 2400;
    const x = left + ((base + clock * (6 + hash2(i, 7) * 10)) % (right - left));
    const y = lavaPx + 16 + hash2(i, 13) * 130;
    if (y > bottom) continue;
    ctx.fillStyle = 'rgba(120, 22, 0, 0.35)';
    ctx.fillRect(x, y, 26 + hash2(i, 3) * 46, 4);
  }

  if (game.frozen()) {
    ctx.strokeStyle = PALETTE.frost;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left, wave(left));
    for (let x = left; x <= right; x += 10) ctx.lineTo(x, wave(x));
    ctx.stroke();
    ctx.fillStyle = 'rgba(150, 226, 255, 0.14)';
    ctx.fillRect(left, lavaPx - 4, right - left, 44);
  }
}

function drawEmbers(game) {
  for (const e of game.embers) {
    const a = Math.min(1, e.life * 0.9);
    ctx.fillStyle = `rgba(255, 176, 96, ${a})`;
    ctx.fillRect(e.x * T, e.y * T, e.size, e.size);
    ctx.fillStyle = `rgba(255, 226, 176, ${a * 0.6})`;
    ctx.fillRect(e.x * T, e.y * T, e.size * 0.5, e.size * 0.5);
  }
}

/* ---------------------------------------------------------------- actors */

function drawTarget(game, mouse) {
  if (game.mode !== MODE_PLAY) return;
  const t = screenToTile(game.camera, mouse.x, mouse.y);
  if (t.x < 0 || t.y < 0 || t.x >= game.world.width || t.y >= game.world.height) return;
  const type = game.world.get(t.x, t.y);
  const c = game.player;
  const reach = Math.hypot(t.x + 0.5 - (c.x + c.w / 2), t.y + 0.5 - (c.y + c.h / 2)) <= 5.6;
  const px = t.x * T;
  const py = t.y * T;
  ctx.strokeStyle = reach ? (type === AIR ? PALETTE.target : '#c9b6ff') : 'rgba(198, 178, 230, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, T - 2, T - 2);
  if (reach) {
    ctx.fillStyle = type === AIR ? 'rgba(239, 230, 255, 0.10)' : 'rgba(201, 182, 255, 0.10)';
    ctx.fillRect(px + 2, py + 2, T - 4, T - 4);
  }
}

function drawPlayer(game, clock) {
  const p = game.player;
  const px = p.x * T;
  const py = p.y * T;
  const w = p.w * T;
  const h = p.h * T;
  const bob = p.onGround ? Math.sin(p.walk * 2) * 0.8 : 0;
  const swing = p.onGround ? Math.sin(p.walk * 2) * 2.6 : 1.5;

  const headW = w * 0.66;
  const headH = h * 0.28;
  const torsoY = py + headH + bob;
  const torsoH = h * 0.38;
  const legY = torsoY + torsoH;
  const legH = h * 0.34;

  const parts = [
    [px + (w - headW) / 2, py + bob, headW, headH],
    [px + w * 0.13, torsoY, w * 0.74, torsoH],
    [px + w * 0.16, legY, w * 0.3, legH - Math.max(0, swing)],
    [px + w * 0.54, legY, w * 0.3, legH - Math.max(0, -swing)],
  ];

  // Warm pool of lava light under the body.
  const glow = ctx.createRadialGradient(px + w / 2, py + h, 2, px + w / 2, py + h, w * 2.4);
  glow.addColorStop(0, 'rgba(255, 138, 52, 0.22)');
  glow.addColorStop(1, 'rgba(255, 138, 52, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(px - w * 2, py + h - w * 2, w * 5, w * 4);

  ctx.fillStyle = '#241a35';
  for (const [x, y, pw, ph] of parts) ctx.fillRect(x, y, pw, ph);

  // A cool outline keeps the little figure readable against the dark tower and the night sky.
  ctx.strokeStyle = 'rgba(178, 150, 232, 0.9)';
  ctx.lineWidth = 1;
  for (const [x, y, pw, ph] of parts) ctx.strokeRect(x + 0.5, y + 0.5, pw - 1, ph - 1);

  // Cool sky light on the shoulders, so the figure separates from the tower it stands on.
  ctx.fillStyle = 'rgba(206, 184, 255, 0.7)';
  for (const [x, y, pw] of parts) ctx.fillRect(x, y, pw, 1.5);

  // Hard lit edge on the lava side: the underside of every voxel of the body.
  for (const [x, y, pw, ph] of parts) {
    ctx.fillStyle = PALETTE.rim;
    ctx.fillRect(x, y + ph - 2.5, pw, 2.5);
    ctx.fillStyle = PALETTE.rimHot;
    ctx.fillRect(x, y + ph - 1, pw * 0.8, 1);
  }

  // A moving glint so the little figure reads against the dark.
  if (p.onGround && Math.abs(p.vx) > 0.5) {
    ctx.fillStyle = 'rgba(255, 214, 170, 0.20)';
    ctx.fillRect(px - 4 + Math.sin(clock * 9) * 3, py + h * 0.55, 3, 3);
  }
}

function drawFloaters(game) {
  ctx.textAlign = 'center';
  for (const f of game.floaters) {
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 1.4));
    ctx.font = `700 15px ${FONT_MONO}`;
    ctx.fillStyle = '#ffe7c2';
    ctx.fillText(f.text, f.x * T, f.y * T);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

/* ---------------------------------------------------------------- HUD */

function drawHud(game, best, clock) {
  if (game.mode === MODE_TITLE) return;
  const h = game.height();
  const dist = game.lavaDistance();

  // Height, top left.
  panel(24, 20, 268, 112);
  small('HEIGHT', 44, 46);
  ctx.font = `800 54px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.text;
  const numberWidth = ctx.measureText(`${h}`).width;
  ctx.fillText(`${h}`, 44, 96);
  ctx.font = `700 20px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('m', 44 + numberWidth + 8, 96);
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`PEAK ${game.peak} m`, 168, 62);

  // Meter toward the next milestone.
  const next = (game.milestones + 1) * MILESTONE_STEP;
  const frac = Math.max(0, Math.min(1, (game.peak % MILESTONE_STEP) / MILESTONE_STEP));
  ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
  ctx.fillRect(44, 108, 228, 6);
  ctx.fillStyle = '#c3a6ff';
  ctx.fillRect(44, 108, 228 * frac, 6);
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillStyle = 'rgba(200, 182, 232, 0.85)';
  ctx.fillText(`NEXT +${SCORE_MILESTONE} AT ${next} m`, 168, 96);

  // Score, top centre.
  panel(VIEW.width / 2 - 118, 20, 236, 76);
  ctx.textAlign = 'center';
  small('SCORE', VIEW.width / 2, 44, 'center');
  ctx.font = `800 34px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${game.score}`, VIEW.width / 2, 82);
  ctx.textAlign = 'left';

  // Clock and best, top right.
  panel(VIEW.width - 24 - 232, 20, 232, 112);
  small('TIME', VIEW.width - 44, 46, 'right');
  ctx.textAlign = 'right';
  ctx.font = `800 30px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(clockString(game.time), VIEW.width - 44, 78);
  ctx.font = `600 13px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`BEST ${best && best.score ? best.score : 0}`, VIEW.width - 44, 116);
  ctx.textAlign = 'left';

  // Slots, bottom left.
  for (let i = 0; i < game.slots.length; i += 1) {
    const slot = game.slots[i];
    const x = 24 + i * 84;
    const y = VIEW.height - 104;
    const picked = i === game.selected;
    ROUND(x, y, 74, 74, 8);
    ctx.fillStyle = picked ? 'rgba(40, 26, 60, 0.88)' : 'rgba(14, 9, 24, 0.62)';
    ctx.fill();
    ctx.strokeStyle = picked ? PALETTE.text : PALETTE.panelEdge;
    ctx.lineWidth = picked ? 2 : 1;
    ctx.stroke();

    const [base, alt] = tileColors(slot.tile);
    ctx.fillStyle = base;
    ctx.fillRect(x + 12, y + 12, 30, 30);
    ctx.fillStyle = alt;
    ctx.fillRect(x + 19, y + 20, 12, 10);
    ctx.fillStyle = picked ? PALETTE.text : PALETTE.textDim;
    ctx.font = `700 12px ${FONT_MONO}`;
    ctx.fillText(`${i + 1}`, x + 8, y + 16);
    ctx.font = `800 22px ${FONT_MONO}`;
    ctx.fillStyle = slot.count > 0 ? PALETTE.text : 'rgba(240, 232, 255, 0.35)';
    ctx.textAlign = 'right';
    ctx.fillText(`${slot.count}`, x + 64, y + 62);
    ctx.textAlign = 'left';
  }

  // Ember crystals, bottom right.
  panel(VIEW.width - 24 - 268, VIEW.height - 104, 268, 74);
  ctx.save();
  ctx.translate(VIEW.width - 24 - 240, VIEW.height - 67);
  ctx.fillStyle = PALETTE.crystal;
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(11, 0);
  ctx.lineTo(0, 14);
  ctx.lineTo(-11, 0);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.crystalLit;
  ctx.beginPath();
  ctx.moveTo(0, -8);
  ctx.lineTo(5, 0);
  ctx.lineTo(0, 8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.font = `800 26px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`x ${game.crystals}`, VIEW.width - 24 - 214, VIEW.height - 57);
  ctx.font = `600 12px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`${game.frozen() ? `FROZEN ${game.freeze.toFixed(1)}s` : 'E  FREEZE LAVA 10s'}`, VIEW.width - 24 - 214, VIEW.height - 38);

  // Lava distance warning, on its own dark plate so it reads over the lava itself.
  if (game.mode === MODE_PLAY && dist < 18) {
    const urgent = dist < 7;
    const pulse = 0.55 + 0.45 * Math.sin(clock * (urgent ? 12 : 6));
    ROUND(VIEW.width / 2 - 132, VIEW.height - 166, 264, 62, 8);
    ctx.fillStyle = 'rgba(18, 8, 14, 0.72)';
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 122, 30, ${0.4 + pulse * 0.4})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.font = `800 26px ${FONT_DISPLAY}`;
    ctx.fillStyle = urgent ? `rgba(255, 138, 44, ${0.7 + pulse * 0.3})` : `rgba(255, 152, 74, ${0.55 + pulse * 0.3})`;
    ctx.fillText(`LAVA ${dist < 1 ? 0 : Math.floor(dist)} m`, VIEW.width / 2, VIEW.height - 136);
    ctx.font = `600 11px ${FONT_MONO}`;
    ctx.fillStyle = 'rgba(255, 182, 122, 0.75)';
    ctx.fillText('BREAKING LIFTS IT', VIEW.width / 2, VIEW.height - 116);
    ctx.textAlign = 'left';
  }

  // Messages.
  if (game.messageTime > 0 && game.message) {
    const a = Math.min(1, game.messageTime * 1.6);
    ctx.textAlign = 'center';
    ctx.font = `800 30px ${FONT_DISPLAY}`;
    const w = ctx.measureText(game.message).width + 56;
    ROUND(VIEW.width / 2 - w / 2, 144, w, 54, 8);
    ctx.fillStyle = `rgba(14, 9, 24, ${0.62 * a})`;
    ctx.fill();
    ctx.fillStyle = `rgba(246, 238, 255, ${a})`;
    ctx.fillText(game.message, VIEW.width / 2, 182);
    ctx.textAlign = 'left';
  }
}

function small(text, x, y, align = 'left') {
  ctx.font = `700 13px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.letterSpacing = '3px';
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
  ctx.letterSpacing = '0px';
  ctx.textAlign = 'left';
}

function clockString(seconds) {
  const s = Math.floor(seconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/* ---------------------------------------------------------------- screens */

function drawTitle(game, best, clock) {
  ctx.fillStyle = 'rgba(9, 5, 16, 0.66)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  const glow = ctx.createRadialGradient(VIEW.width / 2, 190, 40, VIEW.width / 2, 190, 520);
  glow.addColorStop(0, 'rgba(150, 108, 255, 0.22)');
  glow.addColorStop(1, 'rgba(150, 108, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, VIEW.width, 520);

  ctx.textAlign = 'center';
  ctx.font = `800 122px ${FONT_DISPLAY}`;
  ctx.letterSpacing = '20px';
  ctx.shadowColor = 'rgba(170, 120, 255, 0.8)';
  ctx.shadowBlur = 40;
  ctx.fillStyle = '#f6efff';
  ctx.fillText('LAVARIS', VIEW.width / 2 + 10, 216);
  ctx.shadowBlur = 0;
  ctx.letterSpacing = '0px';

  ctx.font = `italic 700 34px ${FONT_DISPLAY}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('build up or burn.', VIEW.width / 2, 262);

  // The rule, loud.
  ROUND(VIEW.width / 2 - 400, 292, 800, 74, 10);
  ctx.fillStyle = 'rgba(30, 12, 20, 0.78)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 122, 30, 0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#ff8f3a';
  ctx.font = `800 32px ${FONT_DISPLAY}`;
  ctx.fillText('Break raises the lava. Place lowers it.', VIEW.width / 2, 339);

  // A quiet plate behind the controls, so they stay readable over the trees and stone.
  ROUND(VIEW.width / 2 - 330, 384, 660, 196, 12);
  ctx.fillStyle = 'rgba(9, 5, 16, 0.55)';
  ctx.fill();

  ctx.font = `600 17px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.text;
  const rows = [
    ['A D  /  \u2190 \u2192', 'walk'],
    ['W  /  \u2191  /  Space', 'jump'],
    ['LEFT CLICK', 'break a block'],
    ['RIGHT CLICK', 'place a block'],
    ['1  2  3', 'pick a block'],
    ['E', 'freeze the lava (1 ember crystal)'],
  ];
  rows.forEach(([key, what], i) => {
    const y = 410 + i * 27;
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(key, VIEW.width / 2 - 22, y);
    ctx.textAlign = 'left';
    ctx.fillStyle = PALETTE.textDim;
    ctx.fillText(what, VIEW.width / 2 + 16, y);
  });

  ctx.textAlign = 'center';
  ctx.font = `700 15px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`BEST ${best && best.score ? best.score : 0}   \u00b7   TALLEST ${best && best.height ? best.height : 0} m`, VIEW.width / 2, 600);

  const pulse = 0.6 + 0.4 * Math.sin(clock * 3.2);
  ctx.font = `800 26px ${FONT_DISPLAY}`;
  ctx.fillStyle = `rgba(246, 239, 255, ${0.55 + pulse * 0.45})`;
  ctx.fillText('CLICK TO START', VIEW.width / 2, 652);
  ctx.textAlign = 'left';
}

function drawPause() {
  ctx.fillStyle = 'rgba(8, 4, 14, 0.7)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.font = `800 64px ${FONT_DISPLAY}`;
  ctx.letterSpacing = '10px';
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('PAUSED', VIEW.width / 2, VIEW.height / 2 - 10);
  ctx.letterSpacing = '0px';
  ctx.font = `600 18px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('ESC TO RESUME', VIEW.width / 2, VIEW.height / 2 + 44);
  ctx.textAlign = 'left';
}

function drawLost(game, best, clock) {
  ctx.fillStyle = 'rgba(10, 4, 12, 0.76)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);

  ctx.textAlign = 'center';
  ctx.font = `800 84px ${FONT_DISPLAY}`;
  ctx.letterSpacing = '12px';
  ctx.fillStyle = '#f6efff';
  ctx.fillText('CONSUMED', VIEW.width / 2, 236);
  ctx.letterSpacing = '0px';
  ctx.font = `600 20px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(game.deathReason.toUpperCase(), VIEW.width / 2, 276);

  panel(VIEW.width / 2 - 300, 312, 600, 168, 0.7);
  ctx.textAlign = 'left';
  small('FINAL SCORE', VIEW.width / 2 - 270, 348);
  ctx.font = `800 62px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText(`${game.score}`, VIEW.width / 2 - 270, 412);

  ctx.textAlign = 'right';
  small('BEST HEIGHT', VIEW.width / 2 + 270, 348, 'right');
  ctx.font = `800 34px ${FONT_MONO}`;
  ctx.fillStyle = '#c3a6ff';
  ctx.fillText(`${game.peak} m`, VIEW.width / 2 + 270, 392);
  ctx.font = `600 14px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText(`BEST SCORE ${best && best.score ? best.score : 0}`, VIEW.width / 2 + 270, 428);

  const pulse = 0.55 + 0.45 * Math.sin(clock * 3.4);
  ROUND(VIEW.width / 2 - 240, 528, 480, 74, 12);
  ctx.fillStyle = 'rgba(30, 20, 44, 0.9)';
  ctx.fill();
  ctx.strokeStyle = `rgba(240, 232, 255, ${0.5 + pulse * 0.5})`;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.font = `800 26px ${FONT_DISPLAY}`;
  ctx.fillStyle = PALETTE.text;
  ctx.fillText('REBUILD  \u00b7  CLICK OR PRESS R', VIEW.width / 2, 576);

  ctx.font = `600 14px ${FONT_MONO}`;
  ctx.fillStyle = PALETTE.textDim;
  ctx.fillText('Every block you break lifts the lava. Every block you place pushes it back.', VIEW.width / 2, 640);
  ctx.textAlign = 'left';
}
