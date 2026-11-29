// The temporary arrangement. Every region stands on one line.
// It only places things; it makes no layout rule beyond the line. theme-region-layout replaces arrangeRegions
// and object-position replaces placeInRegion. Both replacements keep these shapes.
// Positions are { x, z } in world units. The line lies along x, so z is 0 for everything here.
import { SPACING } from '../placement/line.js';
import { compareText } from '../../../world/text.js';

// Empty space between two regions on the line.
export const REGION_GAP = 2 * SPACING;

// regions: [{ label, count }]. Returns Map<label, { x, z }>: the centre of each region's line of Objects.
// Regions are ordered by label, left to right, and the whole line is centred on x = 0.
export function arrangeRegions(regions) {
  const ordered = [...regions].sort((a, b) => compareText(a.label, b.label));
  const spans = ordered.map((r) => Math.max(0, r.count - 1) * SPACING);
  const total = spans.reduce((sum, s) => sum + s, 0) + REGION_GAP * Math.max(0, ordered.length - 1);
  const centres = new Map();
  let cursor = -total / 2;
  ordered.forEach((r, i) => {
    centres.set(r.label, { x: cursor + spans[i] / 2, z: 0 });
    cursor += spans[i] + REGION_GAP;
  });
  return centres;
}
