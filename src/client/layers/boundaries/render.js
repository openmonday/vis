// Draws layer L1 into the flat sketch: each theme region's outline, and the streets as centrelines, the bridges red.
import { INK, PALS } from '../../app/projection.js';

export function paintBoundaries(sketch, { outlines, edges }) {
  sketch.section();
  for (const { polygon } of outlines) {
    sketch.path([polygon.map(({ x, z }) => [x, z, 0.03])], { stroke: INK, width: 1.2, strokeAlpha: 0.45 });
  }
  sketch.path(edges.filter(({ bridge }) => !bridge).map(({ path }) => path.map(({ x, z }) => [x, z, 0.03])),
    { stroke: INK, width: 1, strokeAlpha: 0.35, closed: false });
  sketch.path(edges.filter(({ bridge }) => bridge).map(({ path }) => path.map(({ x, z }) => [x, z, 0.03])),
    { stroke: PALS.tomato.m, width: 2, strokeAlpha: 0.8, closed: false });
}
