// The road rule table: the surface of a transition road, from the Object types on its two sides. A road with a region
// on one side only (a quay, the outer road) takes that region's type on both sides; a park path is always gravel.
const ROAD_RULES = new Map([
  ['building:building', 'asphalt'],
  ['building:tree', 'brick'],
  ['tree:tree', 'earth'],
]);
const DEFAULT_ROAD = 'gravel';

export function roadRule(a, b = a) {
  return ROAD_RULES.get([a ?? b, b ?? a].sort().join(':')) ?? DEFAULT_ROAD;
}
