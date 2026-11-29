// The theme region arrangement: one interface, several methods. Each method places the theme regions relative to one
// another. The methods are compared by the user on the page; the choice is not fixed in advance.
//
// Input: regions [{ label, count, area }]. area is the summed footprint area of the region's Objects (footprint.js).
// Output: Map<label, { x, z }>, the centre of each region's circle (or, for the line method, its line centre).
//
// Every method gets the regions sorted by label, so the input order never matters. Each method is deterministic.
//
// Methods: line (the world-shell arrangement, the default), force, hash-slots, sampling.
// Method A (even circle) is reserved here and not implemented: its details are not settled.
import { arrangeRegions as arrangeLine } from './line.js';
import { forceRegions } from './methods/force.js';
import { hashSlots } from './methods/hash-slots.js';
import { sampleRegions } from './methods/sampling.js';
import { compareText } from './placement.js';

// Empty space between two neighbouring region circles, in world units. A recorded parameter, set for the comparison.
export const CLEARANCE = 2;

export const DEFAULT_METHOD = 'line';

// Each method takes the sorted regions, each with radius, and the clearance. It returns Map<label, { x, z }>.
const METHODS = {
  line: (sorted) => arrangeLine(sorted),
  force: forceRegions,
  'hash-slots': hashSlots,
  sampling: sampleRegions,
};

export const METHOD_NAMES = Object.keys(METHODS);

// The radius of a region's circle: the circle whose area is the region's area.
export function regionRadius(area) {
  return Math.sqrt(area / Math.PI);
}

export function arrangeRegions(regions, method = DEFAULT_METHOD) {
  if (!Object.hasOwn(METHODS, method)) {
    throw new Error(`unknown arrangement method "${method}"; use one of ${METHOD_NAMES.join(', ')}`);
  }
  const labels = new Set();
  for (const r of regions) {
    if (labels.has(r.label)) throw new Error(`region label "${r.label}" appears twice`);
    labels.add(r.label);
    if (!(r.area > 0)) throw new Error(`region "${r.label}" needs an area above zero, got ${r.area}`);
  }
  const sorted = regions
    .map((r) => ({ label: r.label, count: r.count, area: r.area, radius: regionRadius(r.area) }))
    .sort((a, b) => compareText(a.label, b.label));
  const positions = METHODS[method](sorted, CLEARANCE);
  for (const r of sorted) {
    if (!positions.has(r.label)) throw new Error(`method "${method}" gave no position for region "${r.label}"`);
  }
  return positions;
}
