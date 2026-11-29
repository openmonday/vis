// Pure layout. The legacy Object view and the layer stack use the same positions and placement problems.
import { heightFor } from '../../world/object-details.js';
import { footprintOf, areaOf } from './footprint.js';
import { DEFAULT_PLACEMENT, placeObjects } from './placement/index.js';
import { arrangeRegions, DEFAULT_METHOD, regionRadius } from './region/index.js';
import { themeStyle } from '../../world/style.js';
import { typeFor } from '../../world/types.js';

export const GROUND_MARGIN = 4;
// Point radii in world units, in ascending impact tier. Colour and size are provisional.
export const POINT_RADII = Object.freeze([0.34, 0.46, 0.59, 0.71, 0.84]);
const LIGHTNESS = 47;

// The ground contains the origin, all placed points and the theme regions' circles, then adds the margin.
export function groundBounds(points, centroids = []) {
  let minX = 0, maxX = 0, minZ = 0, maxZ = 0;
  for (const { x, z } of points) {
    if (x === null) continue;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);
  }
  for (const { x, z, radius } of centroids) {
    minX = Math.min(minX, x - radius); maxX = Math.max(maxX, x + radius);
    minZ = Math.min(minZ, z - radius); maxZ = Math.max(maxZ, z + radius);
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
  // The region arrangement methods produce distinct centroids. The open polygon loops are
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

// A point is retained even if it cannot be placed: its x and z are both null, and problem explains why.
export function buildBase(summaries, mapping, method = DEFAULT_METHOD, placement = DEFAULT_PLACEMENT) {
  const byTheme = new Map();
  const footprints = new Map();
  const types = new Map();
  for (const s of summaries) {
    if (!byTheme.has(s.theme)) {
      byTheme.set(s.theme, []);
      types.set(s.theme, typeFor(s.theme, mapping));
    }
    byTheme.get(s.theme).push(s);
    footprints.set(s.id, footprintOf(types.get(s.theme).type, heightFor(s.impact), s.id));
  }

  const labels = [...byTheme.keys()].sort();
  const inputs = labels.map((label) => {
    const sessions = byTheme.get(label);
    const area = sessions.reduce((sum, s) => sum + areaOf(footprints.get(s.id)), 0);
    return { label, count: sessions.length, area };
  });
  const centres = arrangeRegions(inputs, method);
  const centroids = inputs.map(({ label, count, area }) => ({
    label, count, x: centres.get(label).x, z: centres.get(label).z, radius: regionRadius(area),
  }));
  const { positions, problems } = placeObjects(placement, summaries, new Map(centroids.map((c) => [c.label, c])), footprints);
  const problemOf = new Map(problems.map(({ id, problem }) => [id, problem]));

  const points = labels.flatMap((theme) => {
    const { hue, saturation } = themeStyle(theme);
    const colour = `hsl(${hue}, ${(saturation * 100).toFixed(1)}%, ${LIGHTNESS}%)`;
    const { type, error } = types.get(theme);
    return byTheme.get(theme).map(({ id, date, impact }) => {
      const position = positions.get(id);
      return { id, theme, date, x: position?.x ?? null, z: position?.z ?? null,
        colour, tier: impact, type, error, problem: problemOf.get(id) ?? null, footprint: footprints.get(id) };
    });
  });
  const bounds = groundBounds(points, centroids);
  return { points, centroids, cells: voronoiCells(centroids, bounds), bounds };
}
