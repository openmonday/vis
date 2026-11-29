// Geometry shared by the layout and by the shapes derived from it. Positions are { x, z } on the ground plane, in
// world units. A collision body is the Object's footprint: a rectangle of width w and depth d, turned by `turn`
// radians. Pure: no DOM, no three.js.

// Float tolerance for the overlap checks.
export const EPS = 1e-9;

// Radius of the circle that contains a footprint's rectangle, whatever the Object's rotation. The layout uses it as
// a cheap bound before the exact rectangle test, and the region shapes use it.
export function radiusOf({ w, d }) {
  return Math.hypot(w / 2, d / 2);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

// Half-extents and axes of a rectangle, so one pair test reads them once.
function frameOf({ w, d, turn }) {
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  return { hw: w / 2, hd: d / 2, c, s };
}

// Half the extent a rectangle covers along the unit axis (nx, nz): its axes are (c, s) along w and (-s, c) along d.
function extentAlong({ hw, hd, c, s }, nx, nz) {
  return Math.abs(c * nx + s * nz) * hw + Math.abs(-s * nx + c * nz) * hd;
}

// The separating-axis test on two rectangles: the four axes are the two of each rectangle, and if any one of them
// leaves a gap the rectangles are apart. Otherwise every axis overlaps, and the shallowest overlap is the least
// translation that separates them.
//
// Returns { ux, uz, depth } where (ux, uz) is the unit direction from a to b and depth is how far a and b still
// overlap along it. Null when the rectangles are already apart.
export function penetration(a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const fa = frameOf(a);
  const fb = frameOf(b);
  let best = null;
  for (const [nx, nz] of [[fa.c, fa.s], [-fa.s, fa.c], [fb.c, fb.s], [-fb.s, fb.c]]) {
    const offset = dx * nx + dz * nz;
    const overlap = extentAlong(fa, nx, nz) + extentAlong(fb, nx, nz) - Math.abs(offset);
    if (overlap <= EPS) return null;
    if (best === null || overlap < best.depth) {
      // A coincident pair has no side to be pushed to; it goes along the x axis, the same on every run.
      const sign = offset < 0 ? -1 : 1;
      best = { ux: nx * sign, uz: nz * sign, depth: overlap };
    }
  }
  return best;
}

// True when two footprints share ground.
export function overlaps(a, b) {
  return penetration(a, b) !== null;
}

// One collision pass: every pair of footprints that shares ground is pushed apart along the least translation, half
// each. Returns true when a pair moved.
export function collide(nodes) {
  let moved = false;
  for (let i = 0; i < nodes.length; i++) {
    const a = nodes[i];
    const ra = radiusOf(a);
    for (let j = i + 1; j < nodes.length; j++) {
      const b = nodes[j];
      // The bounding circles are apart whenever the rectangles are: most pairs stop here.
      if (distance(a, b) >= ra + radiusOf(b) - EPS) continue;
      const hit = penetration(a, b);
      if (hit === null) continue;
      const push = hit.depth / 2;
      a.x -= hit.ux * push;
      a.z -= hit.uz * push;
      b.x += hit.ux * push;
      b.z += hit.uz * push;
      moved = true;
    }
  }
  return moved;
}
