// Shared by the region arrangement methods. The string hash is the client's FNV-1a (object/style.js).
export { hashString } from '../object/style.js';

// mulberry32: a small seeded generator. Returns a function that gives numbers in [0, 1). The same seed always gives
// the same sequence, so a method that draws from it is deterministic.
export function seededRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
