// Keyboard and mouse, read once per frame. Clicks stay in canvas pixels; the caller maps them to
// blocks with the camera's screenToTile.
// A click is queued rather than acted on inside the listener, so every action lands on the same
// frame as the input that caused it and a single click can never be read twice.
import { VIEW } from './config.js';

const SWALLOW = new Set([
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'Space',
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
]);

export function createInput(canvas) {
  const down = new Set();
  const pressed = new Set();
  const clicks = [];
  const mouse = { x: VIEW.width / 2, y: VIEW.height / 2, inside: false };

  function toCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return { x: 0, y: 0 };
    return {
      x: ((clientX - rect.left) / rect.width) * VIEW.width,
      y: ((clientY - rect.top) / rect.height) * VIEW.height,
    };
  }

  window.addEventListener('keydown', (e) => {
    if (!down.has(e.code)) pressed.add(e.code);
    down.add(e.code);
    if (SWALLOW.has(e.code)) e.preventDefault();
  });
  window.addEventListener('keyup', (e) => down.delete(e.code));
  window.addEventListener('blur', () => down.clear());

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('mousedown', (e) => {
    e.preventDefault();
    const p = toCanvas(e.clientX, e.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    clicks.push({ button: e.button, x: p.x, y: p.y });
  });
  canvas.addEventListener('mousemove', (e) => {
    const p = toCanvas(e.clientX, e.clientY);
    mouse.x = p.x;
    mouse.y = p.y;
    mouse.inside = true;
  });
  canvas.addEventListener('mouseleave', () => {
    mouse.inside = false;
  });

  return {
    mouse,
    clicks,
    isDown: (code) => down.has(code),
    wasPressed: (code) => pressed.has(code),
    move() {
      const left = down.has('KeyA') || down.has('ArrowLeft');
      const right = down.has('KeyD') || down.has('ArrowRight');
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    jump() {
      return down.has('KeyW') || down.has('ArrowUp') || down.has('Space');
    },
    endFrame() {
      pressed.clear();
      clicks.length = 0;
    },
  };
}
