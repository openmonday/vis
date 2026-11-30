// Draws the base layer into the flat sketch: the Objects as points, in their theme's colour at their date's shade and
// sized by impact (the encoding, core/encode.js, before anything is built on it), and each theme region's centroid.
import { CAM_K, INK, PALS } from '../../render/projection.js';
import { tone } from '../../core/palette.js';
import { POINT_RADII } from './model.js';

export function paintBase(sketch, { points, centroids }) {
  sketch.section();
  for (const point of points) {
    // The point never grows past the footprint it stands for, so two points stay apart as the Objects do.
    const r = Math.min(POINT_RADII[point.tier - 1], Math.min(point.footprint.w, point.footprint.d) / 2) * CAM_K;
    sketch.disc([point.x, point.z, 0.02], r, r, { fill: tone(point.palette, point.shade), stroke: INK, width: 1 });
  }
  for (const centroid of centroids) {
    sketch.disc([centroid.x, centroid.z, 0.02], 0.2 * CAM_K, 0.2 * CAM_K, { fill: PALS.tomato.m, stroke: INK, width: 1 });
  }
}
