// Draws layer L3: the theme ground colours and the transition roads along the region boundaries.
import { inkK, pd } from '../../app/projection.js';
import { ROAD_INKS } from './palette.js';

const trace = (points) => pd(points.map(({ x, z }) => [x, z, 0.01]), false);

export function paintGround({ regionColours, roads }, { boundaries }) {
  // stroke widths are written in drawing units, which the painter multiplies by INK_K; world widths are
  // divided by the same factor so the road keeps its measured width at any zoom.
  const k = inkK();
  const stroke = (d, colour, width, extra = '') => d
    ? `<path d="${d}" fill="none" stroke="${colour}" style="stroke-width:${(width / k).toFixed(3)}"${extra}/>`
    : '';
  let svg = '';
  for (const { label, polygon } of boundaries.outlines) {
    if (polygon.length < 3) continue;
    svg += `<path d="${pd(polygon.map(({ x, z }) => [x, z, 0.01]))}" fill="${regionColours.get(label)}"/>`;
  }

  // Batch equal strokes onto one print, not overlapping planes. Casings first, then the pavement, so a
  // junction does not draw a heavy curb across it.
  const batches = new Map();
  for (const { edge, type, width } of roads) {
    if (edge.path.length < 2) continue;
    const key = `${type}:${width}`;
    if (!batches.has(key)) batches.set(key, { d: '', width, ink: ROAD_INKS[type] });
    batches.get(key).d += trace(edge.path);
  }
  for (const { d, width, ink } of batches.values()) svg += stroke(d, ink.outline, width);
  for (const { d, width, ink } of batches.values()) svg += stroke(d, ink.curb, width - 0.065);
  for (const { d, width, ink } of batches.values()) svg += stroke(d, ink.surface, width - 2 * ink.inset);
  for (const { d, ink } of batches.values()) {
    if (!ink.marks) continue;
    const { colour, width, dash } = ink.marks;
    svg += stroke(d, colour, width, ` stroke-dasharray="${dash.map((v) => (v / k).toFixed(3)).join(' ')}"`);
  }
  return svg;
}
