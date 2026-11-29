// Draws layer L0 into the flat sketch: the sessions as points, the districts the plan made, the street network as
// centrelines, and each theme's centroid.
import { CAM_K, INK, PALS } from '../../app/projection.js';
import { POINT_RADII } from './model.js';

const rectRing = ({ minX, maxX, minZ, maxZ }, h) => [[minX, minZ, h], [maxX, minZ, h], [maxX, maxZ, h], [minX, maxZ, h]];

export function paintBase(sketch, { points, centroids, districts, network, canals = [] }) {
  sketch.section();
  sketch.path(canals.map((rect) => rectRing(rect, 0.01)), { fill: '#86c6cc', alpha: 0.5 });
  for (const { rect } of districts) {
    sketch.path([rectRing(rect, 0.02)], { stroke: INK, width: 1, strokeAlpha: 0.4, dash: [6, 5] });
  }
  sketch.path(network.map(({ path }) => path.map(({ x, z }) => [x, z, 0.02])),
    { stroke: INK, width: 0.8, strokeAlpha: 0.25, closed: false });
  for (const point of points) {
    // The point never grows past the footprint it stands for, so two points stay apart as the Objects do.
    const r = Math.min(POINT_RADII[point.tier - 1], Math.min(point.footprint.w, point.footprint.d) / 2) * CAM_K;
    sketch.disc([point.x, point.z, 0.02], r, r, { fill: point.colour, stroke: INK, width: 1 });
  }
  for (const centroid of centroids) {
    sketch.disc([centroid.x, centroid.z, 0.02], 0.2 * CAM_K, 0.2 * CAM_K, { fill: PALS.tomato.m, stroke: INK, width: 1 });
  }
}
