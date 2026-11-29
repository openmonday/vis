// Widths are the full printed stroke, including ink and any curb, in world units.
const ROAD_RULES = new Map([
  ['building:building', Object.freeze({ type: 'asphalt', width: 1.36 })],
  ['building:tree', Object.freeze({ type: 'brick', width: 1.12 })],
  ['tree:tree', Object.freeze({ type: 'earth', width: 0.82 })],
]);
const DEFAULT_ROAD = Object.freeze({ type: 'gravel', width: 0.70 });

export function roadRule(a, b) {
  return ROAD_RULES.get([a, b].sort().join(':')) ?? DEFAULT_ROAD;
}
