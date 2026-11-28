// The player: a small voxel body with plain AABB physics. It is drawn as a silhouette, but it
// moves like a platformer and dies the moment its feet cross the lava line.
// Collision is resolved one axis at a time, horizontal then vertical, and the ground flag is
// rebuilt from that vertical pass so a jump never keeps the speed of a walk.
import { GRAVITY, JUMP_SPEED, MOVE_SPEED, PLAYER_H, PLAYER_W } from './config.js';
import { isSolid } from './world.js';

export function spawnPlayer(world) {
  return {
    x: world.spawnX + 0.14,
    y: world.spawnGround - PLAYER_H - 0.02,
    w: PLAYER_W,
    h: PLAYER_H,
    vx: 0,
    vy: 0,
    face: 1,
    onGround: true,
    walk: 0,
  };
}

function blocked(world, tx, ty) {
  if (tx < 0 || tx >= world.width) return true;
  if (ty < 0) return false;
  if (ty >= world.height) return true;
  return isSolid(world.get(tx, ty));
}

export function stepPlayer(p, world, dt, move, jump) {
  p.vx = move * MOVE_SPEED * (p.onGround ? 1 : 0.88);
  if (move !== 0) p.face = Math.sign(move);
  if (jump && p.onGround) {
    p.vy = -JUMP_SPEED;
    p.onGround = false;
  }
  p.vy = Math.min(p.vy + GRAVITY * dt, 34);

  p.x += p.vx * dt;
  if (p.vx > 0) {
    const tx = Math.floor(p.x + p.w - 0.0001);
    for (let ty = Math.floor(p.y); ty <= Math.floor(p.y + p.h - 0.0001); ty += 1) {
      if (blocked(world, tx, ty)) {
        p.x = tx - p.w;
        p.vx = 0;
        break;
      }
    }
  } else if (p.vx < 0) {
    const tx = Math.floor(p.x);
    for (let ty = Math.floor(p.y); ty <= Math.floor(p.y + p.h - 0.0001); ty += 1) {
      if (blocked(world, tx, ty)) {
        p.x = tx + 1;
        p.vx = 0;
        break;
      }
    }
  }
  p.x = Math.max(0, Math.min(world.width - p.w, p.x));

  const wasGround = p.onGround;
  p.onGround = false;
  p.y += p.vy * dt;
  if (p.vy > 0) {
    const ty = Math.floor(p.y + p.h - 0.0001);
    for (let tx = Math.floor(p.x); tx <= Math.floor(p.x + p.w - 0.0001); tx += 1) {
      if (blocked(world, tx, ty)) {
        p.y = ty - p.h;
        p.vy = 0;
        p.onGround = true;
        break;
      }
    }
  } else if (p.vy < 0) {
    const ty = Math.floor(p.y);
    for (let tx = Math.floor(p.x); tx <= Math.floor(p.x + p.w - 0.0001); tx += 1) {
      if (blocked(world, tx, ty)) {
        p.y = ty + 1;
        p.vy = 0;
        break;
      }
    }
  }

  if (p.onGround && Math.abs(p.vx) > 0.1) p.walk += dt * 9;
  else if (wasGround !== p.onGround) p.walk = 0;
}

export function playerCenter(p) {
  return { x: p.x + p.w * 0.5, y: p.y + p.h * 0.5 };
}

export function overlapsTile(p, tx, ty) {
  return p.x < tx + 1 && p.x + p.w > tx && p.y < ty + 1 && p.y + p.h > ty;
}
