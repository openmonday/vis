// Deterministic hashing and random numbers for the world model. Pure: no DOM, no three.js.

// FNV-1a, 32-bit. The client keeps its own copy: the pipeline and client share no code.
export function hashString(text) {
  let h = 0x811c9dc5;
  for (const byte of new TextEncoder().encode(text)) {
    h ^= byte;
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h;
}

// mulberry32: a small seeded generator. Returns a function that gives numbers in [0, 1). The same seed always gives
// the same sequence, so a method that draws from it is deterministic. The sequence matches the papercraft kit's rng.
export function seededRandom(seed = 1) {
  let a = (seed >>> 0) || 0x9e3779b9;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
