// Draws layer L1: each theme region's refined outline.
import { INK, pd } from '../../app/projection.js';

export function paintBoundaries({ outlines }) {
  let svg = '';
  for (const { polygon } of outlines) {
    if (polygon.length < 3) continue;
    svg += `<path d="${pd(polygon.map(({ x, z }) => [x, z, 0.03]))}" fill="none" stroke="${INK}"`
      + ' stroke-opacity=".45" style="stroke-width:1.2"/>';
  }
  return svg;
}
