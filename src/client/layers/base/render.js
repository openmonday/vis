// Draws layer L0: the sessions as points, the theme centroids, the straight Voronoi cells and the selected
// containment shape of each theme region.
import { CAM_K, INK, PALS, P, f, pd } from '../../app/projection.js';
import { containmentBounds, DEFAULT_CONTAINMENT } from './containment.js';
import { POINT_RADII } from './model.js';

const CIRCLE_STEPS = 72; // enough that the projected circle reads as a curve, not a polygon

// The containment shape as a ground polygon, so one projection draws either shape.
function outlineOf(centroid, containment) {
  if (containment === 'box') {
    const { minX, maxX, minZ, maxZ } = containmentBounds(centroid, containment);
    return [{ x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ }];
  }
  const ring = [];
  for (let i = 0; i < CIRCLE_STEPS; i++) {
    const angle = (i / CIRCLE_STEPS) * 2 * Math.PI;
    ring.push({ x: centroid.x + centroid.radius * Math.cos(angle), z: centroid.z + centroid.radius * Math.sin(angle) });
  }
  return ring;
}

export function paintBase({ points, centroids, cells, containment = DEFAULT_CONTAINMENT }) {
  let svg = '';
  for (const { polygon } of cells) {
    if (polygon.length < 3) continue;
    svg += `<path d="${pd(polygon.map(({ x, z }) => [x, z, 0.02]))}" fill="none" stroke="${INK}"`
      + ' stroke-opacity=".22" style="stroke-width:1" stroke-dasharray="6 5"/>';
  }
  for (const centroid of centroids) {
    svg += `<path d="${pd(outlineOf(centroid, containment).map(({ x, z }) => [x, z, 0.02]))}" fill="none"`
      + ` stroke="${INK}" stroke-opacity=".4" style="stroke-width:1.2" stroke-dasharray="3 4"/>`;
  }
  for (const point of points) {
    const [X, Y] = P(point.x, point.z, 0.02);
    // The point never grows past the footprint it stands for: the layout keeps footprints apart, so two points stay
    // apart too, and a big tier no longer reserves ground the Object does not take.
    const r = Math.min(POINT_RADII[point.tier - 1], Math.min(point.footprint.w, point.footprint.d) / 2) * CAM_K;
    svg += `<circle cx="${f(X)}" cy="${f(Y)}" r="${f(r)}" fill="${point.colour}" stroke="${INK}" stroke-width="1"/>`;
  }
  for (const centroid of centroids) {
    const [X, Y] = P(centroid.x, centroid.z, 0.02);
    svg += `<circle cx="${f(X)}" cy="${f(Y)}" r="${f(0.2 * CAM_K)}" fill="${PALS.tomato.m}" stroke="${INK}" stroke-width="1"/>`;
  }
  return svg;
}
