// Method D: rejection sampling. Each region draws candidate centres from a fixed seeded sequence and keeps the first
// one that does not overlap an earlier region (with the clearance). Regions are taken in label order. If a region has
// no room within the search area, the area grows and sampling goes on from the same sequence.
import { seededRandom } from '../../../world/hash.js';

export const SEED = 1;           // fixed, so the result is the same on every run
export const ATTEMPTS = 200;     // candidates drawn per growth of the search area
export const GROWTH = 1.5;       // the search area's half-width grows by this each time it fails
export const MAX_GROWTHS = 60;   // after this many, the region is reported as unplaceable
const EPS = 1e-9;

// sorted: [{ label, radius }] in label order. Returns Map<label, { x, z }>.
export function sampleRegions(sorted, clearance) {
  const rng = seededRandom(SEED);
  let half = sorted.reduce((sum, r) => sum + 2 * r.radius + clearance, 0) / 2;
  const placed = [];
  const positions = new Map();
  for (const r of sorted) {
    let found = null;
    for (let growth = 0; found === null; growth++) {
      if (growth > MAX_GROWTHS) throw new Error(`sampling could not place region "${r.label}"`);
      for (let a = 0; a < ATTEMPTS && found === null; a++) {
        const x = (2 * rng() - 1) * half;
        const z = (2 * rng() - 1) * half;
        const clear = placed.every((p) => Math.hypot(x - p.x, z - p.z) >= r.radius + p.radius + clearance - EPS);
        if (clear) found = { x, z };
      }
      if (found === null) half *= GROWTH;
    }
    placed.push({ ...found, radius: r.radius });
    positions.set(r.label, found);
  }
  return positions;
}
