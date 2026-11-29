/* The boundaries layer: one lot per theme region, and the streets in the gaps between lots.

   The base layer hands over the plan: one rectangular block per theme, laid out in rows with a street corridor
   between two blocks, plus one point per session inside its theme's block. This layer turns each block into a lot
   (the block plus a yard, with rounded corners) and turns each corridor into a street (a path along the middle of
   the gap, labelled with the two themes it separates). The ground layer fills the lots with their theme colour and
   prints the streets as roads; the details layer walks people and cars along them.

   Nothing here moves a session: every point already stands inside its own block, and a lot only grows outward, so
   a point can never end up in a neighbour's lot or in a street. */
import { compareText } from '../../world/text.js';

// Lot geometry. The lot grows into the corridor, but not across it: two lots always leave the street between them.
const LOT_YARD = 0.4;
const CORNER = 0.5;
const CORNER_STEPS = 5;

// Which gaps count as streets. A narrower gap is a party wall between two lots; a wider one is open ground.
const STREET_MIN = 0.8;
const STREET_MAX = 4.2;
const FACE_MIN = 0.9;   // the two blocks must face each other over at least this much
const CROSS_REACH = 0.7; // how far past a face a crossing street may pull a street's end

const EPSILON = 1e-6;

// The closed ring of a lot: the block grown by the yard, with rounded corners. Arcs are sampled, so the ring is a
// plain polygon that every later stage can treat like any other.
function lotPolygon({ minX, maxX, minZ, maxZ }) {
  const left = minX - LOT_YARD;
  const right = maxX + LOT_YARD;
  const bottom = minZ - LOT_YARD;
  const top = maxZ + LOT_YARD;
  const radius = Math.min(CORNER, (right - left) / 2, (top - bottom) / 2);
  const corners = [
    { x: right - radius, z: bottom + radius, from: -Math.PI / 2 },
    { x: right - radius, z: top - radius, from: 0 },
    { x: left + radius, z: top - radius, from: Math.PI / 2 },
    { x: left + radius, z: bottom + radius, from: Math.PI },
  ];
  const ring = [];
  for (const corner of corners) {
    for (let i = 0; i <= CORNER_STEPS; i++) {
      const angle = corner.from + (i / CORNER_STEPS) * (Math.PI / 2);
      ring.push({ x: corner.x + radius * Math.cos(angle), z: corner.z + radius * Math.sin(angle) });
    }
  }
  return ring;
}

// The streets: for every pair of blocks that face each other across a corridor, the middle of that corridor over the
// stretch where they face. The ends of a street reach the cross street's centre when one meets it there, and stop at
// the face when the plan ends, so no street trails off into the empty plate.
function streetSegments(blocks) {
  const faces = [];
  const add = (a, b, axis, line, low, high, gap) => {
    const labels = [a.label, b.label].sort(compareText);
    faces.push({ labels, gap, axis, line, from: Math.min(low, high), to: Math.max(low, high) });
  };
  const facing = (low, high) => high - low >= FACE_MIN;
  for (let i = 0; i < blocks.length; i++) {
    for (let j = i + 1; j < blocks.length; j++) {
      const a = blocks[i];
      const b = blocks[j];
      // Side by side, sorted left to right.
      const left = a.maxX <= b.minX ? a : b.maxX <= a.minX ? b : null;
      if (left) {
        const right = left === a ? b : a;
        const gap = right.minX - left.maxX;
        const low = Math.max(left.minZ, right.minZ);
        const high = Math.min(left.maxZ, right.maxZ);
        if (gap >= STREET_MIN && gap <= STREET_MAX && facing(low, high)) {
          add(left, right, 'z', (left.maxX + right.minX) / 2, low, high, gap);
        }
      }
      // One above the other, sorted bottom to top.
      const below = a.maxZ <= b.minZ ? a : b.maxZ <= a.minZ ? b : null;
      if (below) {
        const above = below === a ? b : a;
        const gap = above.minZ - below.maxZ;
        const low = Math.max(below.minX, above.minX);
        const high = Math.min(below.maxX, above.maxX);
        if (gap >= STREET_MIN && gap <= STREET_MAX && facing(low, high)) {
          add(below, above, 'x', (below.maxZ + above.minZ) / 2, low, high, gap);
        }
      }
    }
  }
  // Where another street crosses an end of this one, the end moves to that street's centreline.
  const cross = (street, end) => {
    const value = street[end];
    const outward = end === 'from' ? -1 : 1;
    return faces.find((other) => other !== street && other.axis !== street.axis
      && (other.line - value) * outward > 0
      && Math.abs(other.line - value) <= street.gap / 2 + CROSS_REACH
      && other.from - street.gap / 2 <= street.line && street.line <= other.to + street.gap / 2);
  };
  for (const street of faces) {
    for (const end of ['from', 'to']) {
      const other = cross(street, end);
      if (other) street[end] = other.line;
    }
  }
  return merge(faces);
}

// One corridor gives one street: segments of the same pair on the same line are joined where they touch.
function merge(segments) {
  const lines = new Map();
  for (const segment of segments) {
    const key = `${segment.labels.join('|')}|${segment.axis}|${segment.line.toFixed(6)}`;
    if (!lines.has(key)) lines.set(key, []);
    lines.get(key).push(segment);
  }
  const merged = [];
  for (const key of [...lines.keys()].sort(compareText)) {
    const group = lines.get(key).sort((a, b) => a.from - b.from || a.to - b.to);
    let current = { ...group[0] };
    for (const segment of group.slice(1)) {
      if (segment.from <= current.to + EPSILON) {
        current.to = Math.max(current.to, segment.to);
      } else {
        merged.push(current);
        current = { ...segment };
      }
    }
    merged.push(current);
  }
  return merged;
}

const pathOf = ({ axis, line, from, to }) => axis === 'z'
  ? [{ x: line, z: from }, { x: line, z: to }]
  : [{ x: from, z: line }, { x: to, z: line }];

// How far a street end reaches into the open. A street is drawn where it runs beside a block, so it stops just past
// the cross street instead of trailing off into the empty plate.
const STREET_BAND = 0.4;
const SAMPLE = 0.2;

function trim(path, gap, blocks) {
  const limit = gap / 2 + STREET_BAND;
  const near = (point) => blocks.some((block) => {
    const x = Math.max(block.minX, Math.min(point.x, block.maxX));
    const z = Math.max(block.minZ, Math.min(point.z, block.maxZ));
    return Math.hypot(point.x - x, point.z - z) <= limit;
  });
  const steps = Math.max(2, Math.ceil(Math.hypot(path[1].x - path[0].x, path[1].z - path[0].z) / SAMPLE));
  const runs = [];
  let run = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const point = { x: path[0].x + (path[1].x - path[0].x) * t, z: path[0].z + (path[1].z - path[0].z) * t };
    if (near(point)) {
      if (!run) { run = [point, point]; runs.push(run); }
      run[1] = point;
    } else {
      run = null;
    }
  }
  return runs.filter(([a, b]) => Math.hypot(b.x - a.x, b.z - a.z) > SAMPLE);
}

export function buildBoundaries({ points, blocks = [], bounds }) {
  if (blocks.length === 0) return { outlines: [], edges: [] };
  const outlines = blocks.map((block) => ({ label: block.label, polygon: lotPolygon(block) }));
  // A street keeps only the stretch the plan actually prints: beside a block, and inside the plate.
  const edges = streetSegments(blocks).flatMap((street) => trim(pathOf(street), street.gap, blocks)
    .map((path) => ({ labels: street.labels, path })))
    .filter(({ path }) => path.every(({ x, z }) => x >= bounds.minX && x <= bounds.maxX
      && z >= bounds.minZ && z <= bounds.maxZ));
  return { outlines, edges };
}
