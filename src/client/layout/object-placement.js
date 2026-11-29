// The Object placement switch: one entry point for the four ways of placing Objects inside their theme regions.
// line is the world-shell arrangement (placeInRegion); the other three are the object-position algorithms, run
// through place(), which checks every result and reports what it cannot place. Pure: no DOM, no three.js.
import { place } from './placement.js';
import { placeInRegion } from './line.js';
import { latticeGrid } from './lot-grid.js';
import { forceLayout } from './force.js';
import { rejectionSampling } from './rejection.js';

// The names used in the page switch. line is handled here; the others are the algorithms from object-position.
const ALGORITHMS = {
  'lot-grid': latticeGrid,
  'object-force': forceLayout,
  rejection: rejectionSampling,
};

export const DEFAULT_PLACEMENT = 'line';
export const PLACEMENT_NAMES = ['line', ...Object.keys(ALGORITHMS)];

// sessions: [{ id, theme, date }]. regions: Map<theme, { x, z, radius }>. footprints: Map<id, { w, d }>.
// Returns { positions: Map<id, { x, z }>, problems: [{ id, problem }] }.
// line never reports a problem: its Objects may stand outside their region's circle, which the page shows.
export function placeObjects(method, sessions, regions, footprints) {
  if (method === 'line') {
    const positions = new Map();
    const byTheme = new Map();
    for (const s of sessions) {
      if (!byTheme.has(s.theme)) byTheme.set(s.theme, []);
      byTheme.get(s.theme).push(s);
    }
    for (const [theme, group] of byTheme) {
      for (const [id, p] of placeInRegion(group, regions.get(theme))) positions.set(id, p);
    }
    return { positions, problems: [] };
  }
  if (!Object.hasOwn(ALGORITHMS, method)) {
    throw new Error(`unknown placement method "${method}"; use one of ${PLACEMENT_NAMES.join(', ')}`);
  }
  return place(sessions, regions, footprints, ALGORITHMS[method]);
}
