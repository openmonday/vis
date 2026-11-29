// The two shapes a theme region can take around its Objects. Both are derived from the placed positions: the region
// is what the layout produced, not a boundary the layout had to stay inside.
//
// The page switches between them, so both are computed and both stay on the centroid, and the switch picks which
// one is drawn and which one the map bounds take in. Pure: no DOM, no three.js.

export const CONTAINMENT_NAMES = ['circle', 'box'];
export const DEFAULT_CONTAINMENT = 'circle';

// Programmer error if the name is not one of the shapes. Returns the name.
export function checkContainment(name) {
  if (!CONTAINMENT_NAMES.includes(name)) {
    throw new Error(`unknown containment "${name}"; use one of ${CONTAINMENT_NAMES.join(', ')}`);
  }
  return name;
}

// The shapes that hold every member footprint, given the group's mean position. members: [{ x, z, r }].
// The circle's radius is the farthest footprint edge from the centroid; the box is the footprints' extent.
export function containmentShapes(centroid, members) {
  let radius = 0;
  const box = { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity };
  for (const { x, z, r } of members) {
    radius = Math.max(radius, Math.hypot(x - centroid.x, z - centroid.z) + r);
    box.minX = Math.min(box.minX, x - r);
    box.maxX = Math.max(box.maxX, x + r);
    box.minZ = Math.min(box.minZ, z - r);
    box.maxZ = Math.max(box.maxZ, z + r);
  }
  return { radius, box };
}

// The rectangle one containment shape occupies, for the map bounds and the drawn shape.
export function containmentBounds({ x, z, radius, box }, name = DEFAULT_CONTAINMENT) {
  checkContainment(name);
  if (name === 'box') return box;
  return { minX: x - radius, maxX: x + radius, minZ: z - radius, maxZ: z + radius };
}
