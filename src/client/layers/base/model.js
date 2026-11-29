// Pure layout. The Objects are the only input: one force simulation places all of them, and the theme regions are
// derived from where they land. The legacy Object view and the layer stack use the same positions.
import { heightFor } from '../../world/object-details.js';
import { footprintOf } from './footprint.js';
import { checkContainment, containmentBounds, containmentShapes, DEFAULT_CONTAINMENT } from './containment.js';
import { DEFAULT_LAYOUT, layout } from './layout/index.js';
import { radiusOf } from './layout/shared.js';
import { compareText } from '../../world/text.js';
import { themeStyle } from '../../world/style.js';
import { typeFor } from '../../world/types.js';

export const GROUND_MARGIN = 4;
// Point radii in world units, in ascending impact tier. Colour and size are provisional.
export const POINT_RADII = Object.freeze([0.34, 0.46, 0.59, 0.71, 0.84]);
const LIGHTNESS = 47;

// The plate holds every footprint and the selected containment shape of every theme region, then adds the margin.
// It grows with the content; nothing outside it is cut off.
export function groundBounds(points, centroids = [], containment = DEFAULT_CONTAINMENT) {
  let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
  const add = ({ minX: a, maxX: b, minZ: c, maxZ: d }) => {
    minX = Math.min(minX, a); maxX = Math.max(maxX, b);
    minZ = Math.min(minZ, c); maxZ = Math.max(maxZ, d);
  };
  for (const { x, z, footprint } of points) {
    add({ minX: x - footprint.w / 2, maxX: x + footprint.w / 2,
      minZ: z - footprint.d / 2, maxZ: z + footprint.d / 2 });
  }
  for (const centroid of centroids) add(containmentBounds(centroid, containment));
  if (minX === Infinity) {
    // No content: an empty plate just the margin.
    return { minX: -GROUND_MARGIN, maxX: GROUND_MARGIN, minZ: -GROUND_MARGIN, maxZ: GROUND_MARGIN };
  }
  return { minX: minX - GROUND_MARGIN, maxX: maxX + GROUND_MARGIN,
    minZ: minZ - GROUND_MARGIN, maxZ: maxZ + GROUND_MARGIN };
}

// Sutherland–Hodgman clipping against one half-plane. A vertex exactly on the bisector is
// inside, so both neighbouring cells include it. Only strict crossings add a new vertex.
function clipHalfPlane(polygon, signedDistance) {
  const clipped = [];
  let previous = polygon.at(-1);
  if (!previous) return clipped;
  let a = signedDistance(previous);
  for (const point of polygon) {
    const b = signedDistance(point);
    if ((a < 0 && b > 0) || (a > 0 && b < 0)) {
      const t = a / (a - b);
      clipped.push({ x: previous.x + t * (point.x - previous.x), z: previous.z + t * (point.z - previous.z) });
    }
    if (b <= 0) clipped.push(point);
    previous = point;
    a = b;
  }
  return clipped;
}

function voronoiCells(centroids, { minX, maxX, minZ, maxZ }) {
  // Intersect the ground rectangle with the side of each bisector nearer to this centroid.
  // The layout produces distinct centroids. The open polygon loops are
  // counter-clockwise in (x, z) coordinates.
  return centroids.map(({ label, x, z }) => {
    let polygon = [{ x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ }];
    for (const other of centroids) {
      if (label === other.label) continue;
      const dx = other.x - x;
      const dz = other.z - z;
      const halfDistanceSquared = (dx * dx + dz * dz) / 2;
      polygon = clipHalfPlane(polygon, (point) => dx * (point.x - x) + dz * (point.z - z) - halfDistanceSquared);
    }
    return { label, polygon };
  });
}

// Every summary gets a point with a real position: the layout never rejects one.
export function buildBase(summaries, mapping, layoutName = DEFAULT_LAYOUT, containmentName = DEFAULT_CONTAINMENT) {
  checkContainment(containmentName);
  const ordered = [...summaries].sort((a, b) => compareText(a.id, b.id));
  const byTheme = new Map();
  const footprints = new Map();
  const types = new Map();
  for (const s of ordered) {
    if (!byTheme.has(s.theme)) {
      byTheme.set(s.theme, []);
      types.set(s.theme, typeFor(s.theme, mapping));
    }
    byTheme.get(s.theme).push(s);
    footprints.set(s.id, footprintOf(types.get(s.theme).type, heightFor(s.impact), s.id));
  }

  // The layout keeps each footprint's rectangle apart, so the plate packs the way a block of buildings does. A turn is
  // the objects layer's to give: a building faces its street, which is known only after the boundaries are drawn.
  const nodes = ordered.map(({ id, theme }) => ({ id, theme, ...footprints.get(id), turn: 0 }));
  const { positions, blocks: planned } = layout(layoutName, nodes);
  // The region shapes still hold a circle, because a region must cover its Objects whatever way they are turned.
  const spacing = new Map(ordered.map(({ id }) => [id, radiusOf(footprints.get(id))]));

  const labels = [...byTheme.keys()].sort(compareText);
  const centroids = labels.map((label) => {
    const sessions = byTheme.get(label);
    const members = sessions.map(({ id }) => ({ ...positions.get(id), r: spacing.get(id) }));
    let x = 0;
    let z = 0;
    for (const member of members) { x += member.x; z += member.z; }
    x /= members.length;
    z /= members.length;
    // Both shapes are kept, so the renderer and the map bounds can switch without recomputing the layout.
    const { radius, box } = containmentShapes({ x, z }, members);
    return { label, count: sessions.length, x, z, radius, box };
  });

  const points = labels.flatMap((theme) => {
    const { hue, saturation } = themeStyle(theme);
    const colour = `hsl(${hue}, ${(saturation * 100).toFixed(1)}%, ${LIGHTNESS}%)`;
    const { type, error } = types.get(theme);
    return byTheme.get(theme).map(({ id, date, impact }) => {
      const { x, z } = positions.get(id);
      return { id, theme, date, x, z, colour, tier: impact, type, error, footprint: footprints.get(id) };
    });
  });
  // One rectangle per theme: the block the layout planned, or else the extent of the theme's footprints. The plan
  // leaves a street corridor between two blocks, so the rectangle is what the boundaries layer draws as the theme's
  // lot and the gap beside it becomes a road.
  const blocks = planned ?? labels.map((label) => {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const { theme, x, z, footprint: { w, d } } of points) {
      if (theme !== label) continue;
      minX = Math.min(minX, x - w / 2);
      maxX = Math.max(maxX, x + w / 2);
      minZ = Math.min(minZ, z - d / 2);
      maxZ = Math.max(maxZ, z + d / 2);
    }
    return { label, minX, maxX, minZ, maxZ };
  });

  const bounds = groundBounds(points, centroids, containmentName);
  return { points, centroids, cells: voronoiCells(centroids, bounds), blocks, bounds, containment: containmentName };
}
