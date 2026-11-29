// Draws layer L3: the theme ground colours and the transition roads along the region boundaries.
import { fill, inkK, pd } from '../../app/projection.js';
import { ROAD_INKS } from './palette.js';

const trace = (points) => pd(points.map(({ x, z }) => [x, z, 0.01]), false);

// A road is a filled band, not a stroked line: every band of one ink goes into one path, so overlapping bands of the
// same colour merge into a single surface. At a junction the casing then outlines the junction as a whole instead of
// drawing a curb across it.
const band = (path, width) => path.slice(1).map((point, i) => {
  const from = path[i];
  const dx = point.x - from.x;
  const dz = point.z - from.z;
  const length = Math.hypot(dx, dz) || 1;
  const nx = (-dz / length) * (width / 2);
  const nz = (dx / length) * (width / 2);
  return pd([[from.x + nx, from.z + nz, 0.01], [point.x + nx, point.z + nz, 0.01],
    [point.x - nx, point.z - nz, 0.01], [from.x - nx, from.z - nz, 0.01]]);
}).join('');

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

  // Batch equal roads onto one print, not overlapping planes. Casings first, then the pavement, then the marks.
  const batches = new Map();
  for (const { edge, type, width } of roads) {
    if (edge.path.length < 2) continue;
    const key = `${type}:${width}`;
    if (!batches.has(key)) batches.set(key, { paths: [], width, ink: ROAD_INKS[type] });
    batches.get(key).paths.push(edge.path);
  }
  // One path per ink, so bands of the same colour merge: casing, then the curb inside it, then the pavement.
  const print = (widthOf, colourOf) => [...batches.values()]
    .map(({ paths, width, ink: inks }) => fill(paths.map((path) => band(path, widthOf(width, inks))).join(''), colourOf(inks)))
    .join('');
  svg += print((width) => width, (inks) => inks.outline);
  svg += print((width) => width - 0.065, (inks) => inks.curb);
  svg += print((width, inks) => width - 2 * inks.inset, (inks) => inks.surface);
  for (const { paths, ink: inks } of batches.values()) {
    if (!inks.marks) continue;
    const { colour, width, dash } = inks.marks;
    svg += stroke(paths.map(trace).join(''), colour, width,
      ` stroke-dasharray="${dash.map((v) => (v / k).toFixed(3)).join(' ')}"`);
  }
  return svg;
}
