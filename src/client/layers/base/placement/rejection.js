// Placement (C): rejection sampling. Each session draws candidate spots inside its theme region from its own
// seeded pseudo-random sequence, and takes the first one that does not overlap an Object already placed.
// The seed comes from the session ID, so a session's candidates do not depend on the other sessions.
// Pure: no DOM, no three.js.

import { seededRandom } from '../../../world/hash.js';
import { EPS, hashId, overlaps, radiusOf, sessionsByTheme } from './shared.js';

export const ATTEMPTS = 200; // candidates drawn per session before it is reported

export function rejectionSampling(sessions, regions, footprints) {
  const positions = new Map();
  const problems = [];

  for (const { theme, sessions: group } of sessionsByTheme(sessions)) {
    const region = regions.get(theme);
    const kept = [];
    for (const s of group) {
      const r = radiusOf(footprints.get(s.id));
      if (r > region.radius + EPS) {
        problems.push({ id: s.id, problem: 'footprint does not fit in its region' });
        continue;
      }
      const rng = seededRandom(hashId(s.id));
      let found = null;
      for (let k = 0; k < ATTEMPTS && !found; k++) {
        // Uniform over the disc the Object's centre may occupy: radius by sqrt, so that area is even.
        const rad = (region.radius - r) * Math.sqrt(rng());
        const angle = 2 * Math.PI * rng();
        const p = { x: region.x + rad * Math.cos(angle), z: region.z + rad * Math.sin(angle) };
        if (!kept.some((q) => overlaps(p, r, q.p, q.r))) found = p;
      }
      if (found) {
        kept.push({ id: s.id, p: found, r });
        positions.set(s.id, found);
      } else {
        problems.push({ id: s.id, problem: `no free spot found in ${ATTEMPTS} draws` });
      }
    }
  }
  return { positions, problems };
}
