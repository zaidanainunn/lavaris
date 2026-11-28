// A tiny seeded PRNG (mulberry32). The world is generated from one seed, so seed N always
// gives the same island, the same trees and the same ore.
// Callers get back one function; calling it again replays the same stream from the same seed.

export function createRandom(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
