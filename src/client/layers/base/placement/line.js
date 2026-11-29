// The line placement. Every Object in a region stands on one line through the region's centre.
import { compareText } from '../../../world/text.js';

// Distance between neighbouring Objects in a region. Fixed, set at review, not measured from the built Object.
// It must be wider than the widest Object (checked in tests/client/world/placement/line.test.js).
export const SPACING = 2.4;

// sessions: [{ id, date }] of one region. region: its centre { x, z }, from the region arrangement.
// Returns Map<id, { x, z }>: the Objects on one line through the centre, earliest date at the left, then by ID,
// SPACING apart. The line is centred on the region's centre.
export function placeInRegion(sessions, region) {
  const ordered = [...sessions].sort((a, b) => compareText(a.date, b.date) || compareText(a.id, b.id));
  const start = region.x - ((ordered.length - 1) * SPACING) / 2;
  const positions = new Map();
  ordered.forEach((s, i) => positions.set(s.id, { x: start + i * SPACING, z: region.z }));
  return positions;
}
