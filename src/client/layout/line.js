// The temporary arrangement. Every region stands on one line, and the Objects in each region stand on one line.
// It only places things; it makes no layout rule beyond the line. theme-region-layout replaces arrangeRegions and
// object-position replaces placeInRegion. Both replacements keep these shapes.
// Positions are { x, z } in world units. The line lies along x, so z is 0 for everything here.

// Distance between neighbouring Objects in a region. Fixed, set at review, not measured from the built Object.
// It must be wider than the widest Object (checked in tests/client/layout/line.test.js).
export const SPACING = 2.4;

// Empty space between two regions on the line.
export const REGION_GAP = 2 * SPACING;

// Plain code-unit order, so the same input always gives the same order.
const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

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

// sessions: [{ id, date }] of one region. region: its centre { x, z }, from arrangeRegions.
// Returns Map<id, { x, z }>: the Objects on one line through the centre, earliest date at the left, then by ID,
// SPACING apart. The line is centred on the region's centre.
export function placeInRegion(sessions, region) {
  const ordered = [...sessions].sort((a, b) => compareText(a.date, b.date) || compareText(a.id, b.id));
  const start = region.x - ((ordered.length - 1) * SPACING) / 2;
  const positions = new Map();
  ordered.forEach((s, i) => positions.set(s.id, { x: start + i * SPACING, z: region.z }));
  return positions;
}
