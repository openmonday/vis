// The plan of a town's building as it is drawn: its real outline, in the building's own frame. Pure: no DOM, no three.js.
//
// A town's buildings stand wall to wall, along streets that are as wide as they really are. A building drawn in any
// shape larger than its own footprint runs into its neighbours and over the street, so each is drawn on its own
// outline, simplified so a wall is never shorter than a window bay. The roofs the ink style can draw decide the form:
//   'rect'   a building whose walls make a box, or nearly fill it: the box, under a gabled or hipped roof
//   'wings'  a building whose walls all run near the box's sides: snapped square, one pitched roof per wing
//   'flat'   any other: the simplified outline itself, under a flat roof
//
// The frame is the box's: x along its long axis, y across, the origin at its centre (layers/objects/style/ink
// building.js frameOf, with the turn atan2(ax)).

const TOLERANCE = 0.04;   // world units (about 0.25 m): outline points nearer than this to the simplified line go
const SHORTEST = 0.1;     // the shortest wall kept
const FULL = 0.9;         // the share of its box a building fills to be drawn as the box
const SQUARE = Math.sin((12 * Math.PI) / 180); // a wall within 12 degrees of a side counts as running along it
const KEEP_AREA = [0.85, 1.12]; // a snapped plan keeps its area within these shares of the real one

const areaOf = (ring) => ring.reduce((s, p, i) => {
  const q = ring[(i + 1) % ring.length];
  return s + p[0] * q[1] - q[0] * p[1];
}, 0) / 2;

const counterClockwise = (ring) => (areaOf(ring) < 0 ? [...ring].reverse() : ring);

// Douglas–Peucker on a closed ring, anchored at the two points farthest apart.
function simplify(ring, tolerance) {
  if (ring.length <= 4) return ring;
  let a = 0, b = 0, far = -1;
  for (let i = 0; i < ring.length; i++) {
    for (let j = i + 1; j < ring.length; j++) {
      const d = Math.hypot(ring[i][0] - ring[j][0], ring[i][1] - ring[j][1]);
      if (d > far) [far, a, b] = [d, i, j];
    }
  }
  const run = (from, to) => {
    const pts = [];
    for (let i = from; ; i = (i + 1) % ring.length) {
      pts.push(ring[i]);
      if (i === to) break;
    }
    return pts;
  };
  const line = (pts) => {
    if (pts.length <= 2) return pts;
    const [p, q] = [pts[0], pts.at(-1)];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1e-9;
    let worst = 0, at = 0;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = Math.abs((q[0] - p[0]) * (p[1] - pts[i][1]) - (p[0] - pts[i][0]) * (q[1] - p[1])) / len;
      if (d > worst) [worst, at] = [d, i];
    }
    if (worst <= tolerance) return [p, q];
    return [...line(pts.slice(0, at + 1)).slice(0, -1), ...line(pts.slice(at))];
  };
  const first = line(run(a, b)), second = line(run(b, a));
  return [...first.slice(0, -1), ...second.slice(0, -1)];
}

// Drops the walls shorter than SHORTEST, merging their two ends, until none is left or the ring is a triangle.
function dropShortWalls(ring) {
  let out = ring;
  for (let changed = true; changed && out.length > 4;) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const p = out[i], q = out[(i + 1) % out.length];
      if (Math.hypot(q[0] - p[0], q[1] - p[1]) < SHORTEST) {
        const mid = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
        out = out.filter((_, k) => k !== i && k !== (i + 1) % out.length);
        out.splice(Math.min(i, out.length), 0, mid);
        changed = true;
        break;
      }
    }
  }
  return out;
}

// The ring snapped square: every wall along x or along y, or null when some wall runs at a slant.
function snapSquare(ring) {
  const kinds = ring.map((p, i) => {
    const q = ring[(i + 1) % ring.length];
    const len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (Math.abs(q[1] - p[1]) / len <= SQUARE) return 'h';
    if (Math.abs(q[0] - p[0]) / len <= SQUARE) return 'v';
    return null;
  });
  if (kinds.includes(null)) return null;
  // Merge the runs of walls of one kind; each run becomes one wall at the run's mean line.
  const start = kinds.findIndex((k, i) => k !== kinds[(i + kinds.length - 1) % kinds.length]);
  if (start < 0) return null;
  const runs = [];
  for (let n = 0; n < ring.length; n++) {
    const i = (start + n) % ring.length;
    const p = ring[i], q = ring[(i + 1) % ring.length];
    const axis = kinds[i] === 'h' ? 1 : 0;
    if (runs.length && runs.at(-1).kind === kinds[i]) {
      runs.at(-1).sum += (p[axis] + q[axis]) / 2;
      runs.at(-1).n += 1;
    } else {
      runs.push({ kind: kinds[i], sum: (p[axis] + q[axis]) / 2, n: 1 });
    }
  }
  if (runs.length < 4 || runs.length % 2) return null;
  const lines = runs.map(({ kind, sum, n }) => ({ kind, at: sum / n }));
  // Each corner is where a wall meets the next one.
  return lines.map((line, i) => {
    const next = lines[(i + 1) % lines.length];
    return line.kind === 'h' ? [next.at, line.at] : [line.at, next.at];
  });
}

// b: a town building { c, ax, L, W, ring } (world units). Returns { ring (local, counter-clockwise), form }.
export function townOutline({ c, ax, L, W, ring }) {
  const box = [[-L / 2, -W / 2], [L / 2, -W / 2], [L / 2, W / 2], [-L / 2, W / 2]];
  if (!ring || ring.length < 3) return { ring: box, form: 'rect' };
  const [ux, uz] = ax;
  const local = ring.map(([x, z]) => {
    const dx = x - c[0], dz = z - c[1];
    return [dx * ux + dz * uz, -dx * uz + dz * ux];
  });
  // OpenStreetMap rings repeat their first point at the end.
  const last = local.at(-1), open = Math.hypot(last[0] - local[0][0], last[1] - local[0][1]) < 1e-9 ? local.slice(0, -1) : local;
  const real = Math.abs(areaOf(open));
  if (open.length < 3) return { ring: box, form: 'rect' };
  // Snapped walls stand on the mean line of the real ones, so a building that is nearly a box (a slight trapezoid)
  // keeps to its own ground better than its box does; the box is only for one that cannot be snapped.
  const simple = counterClockwise(dropShortWalls(simplify(counterClockwise(open), TOLERANCE)));
  const square = snapSquare(simple);
  if (square) {
    const area = Math.abs(areaOf(square));
    if (area >= KEEP_AREA[0] * real && area <= KEEP_AREA[1] * real) {
      return { ring: counterClockwise(square), form: square.length === 4 ? 'rect' : 'wings' };
    }
  }
  if (real >= FULL * L * W) return { ring: box, form: 'rect' };
  return { ring: simple.length >= 3 ? simple : box, form: simple.length >= 3 ? 'flat' : 'rect' };
}
