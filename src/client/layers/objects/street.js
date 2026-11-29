// Pure. Whether a building stands on a street, and which way the street runs. A street is a transition road
// (ground layer, from the boundaries' shared edges). A building is on a street when its nearest road passes within
// reach of its front: half its depth plus ROAD_REACH.

export const ROAD_REACH = 0.6;

// The nearest point of a polyline to p: { distance, toward: {x, z}, heading }, where heading is the direction of the
// segment that holds that point, in radians on the ground plane.
function nearestOnPath(p, path) {
  let best = null;
  for (let i = 0; i + 1 < path.length; i++) {
    const a = path[i], b = path[i + 1];
    const dx = b.x - a.x, dz = b.z - a.z;
    const len2 = dx * dx + dz * dz;
    const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
    const qx = a.x + dx * t, qz = a.z + dz * t;
    const distance = Math.hypot(qx - p.x, qz - p.z);
    if (!best || distance < best.distance) {
      best = { distance, toward: { x: qx, z: qz }, heading: Math.atan2(dz, dx) };
    }
  }
  return best;
}

// The nearest road to a point over every road edge. Returns null when there are no roads.
export function nearestRoad(p, edges) {
  let best = null;
  for (const { path } of edges) {
    if (!path || path.length < 2) continue;
    const found = nearestOnPath(p, path);
    if (found && (!best || found.distance < best.distance)) best = found;
  }
  return best;
}

// The street fact of one building: { street, turn, toRoad }. halfDepth is the building's depth / 2.
// turn turns the building so its length (x) runs along the road. toRoad is the unit vector from the building to the
// road, so the front that faces it can take the shopfront.
export function streetOf(p, halfDepth, edges) {
  const road = nearestRoad(p, edges);
  if (!road || road.distance > halfDepth + ROAD_REACH) return { street: false, turn: 0, toRoad: null };
  const dx = road.toward.x - p.x, dz = road.toward.z - p.z;
  const len = Math.hypot(dx, dz);
  return {
    street: true,
    turn: road.heading,
    toRoad: len > 1e-9 ? { x: dx / len, z: dz / len } : { x: Math.cos(road.heading + Math.PI / 2), z: Math.sin(road.heading + Math.PI / 2) },
  };
}
