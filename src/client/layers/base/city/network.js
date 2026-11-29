// The street network: every road, lane and path of the plan as straight pieces that meet only at their ends. A piece
// is cut wherever another one meets or crosses it, so each junction is a shared end point, and cut again where it
// crosses a canal: the stretch over the water is a bridge. Pure: no DOM, no three.js.

const EPS = 1e-7;
const RANK = { avenue: 5, quay: 4, street: 3, lane: 2, path: 1 };

const key = ({ x, z }) => `${x.toFixed(4)},${z.toFixed(4)}`;
const lerp = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
// Junction points are snapped to a fine grid, so the pieces that meet at one share its exact coordinates.
const snap = (v) => Math.round(v * 1e5) / 1e5;
const snapped = ({ x, z }) => ({ x: snap(x), z: snap(z) });

// Where piece p meets piece q: the parameters along each, or null. Collinear pieces that overlap meet at the ends of
// the overlap.
function meet(p, q) {
  const rx = p.b.x - p.a.x;
  const rz = p.b.z - p.a.z;
  const sx = q.b.x - q.a.x;
  const sz = q.b.z - q.a.z;
  const denominator = rx * sz - rz * sx;
  const qpx = q.a.x - p.a.x;
  const qpz = q.a.z - p.a.z;
  const lengthP = Math.hypot(rx, rz);
  const lengthQ = Math.hypot(sx, sz);
  if (Math.abs(denominator) < EPS * lengthP * lengthQ) {
    // Parallel: only collinear pieces meet, at whichever ends of one lie on the other.
    if (Math.abs(qpx * rz - qpz * rx) > EPS * lengthP) return null;
    const along = (point, from, dx, dz, length2) => ((point.x - from.x) * dx + (point.z - from.z) * dz) / length2;
    const tp = [along(q.a, p.a, rx, rz, lengthP ** 2), along(q.b, p.a, rx, rz, lengthP ** 2)];
    const tq = [along(p.a, q.a, sx, sz, lengthQ ** 2), along(p.b, q.a, sx, sz, lengthQ ** 2)];
    return { onP: tp.filter((t) => t > -EPS && t < 1 + EPS), onQ: tq.filter((t) => t > -EPS && t < 1 + EPS) };
  }
  const t = (qpx * sz - qpz * sx) / denominator;
  const u = (qpx * rz - qpz * rx) / denominator;
  const slackP = 1e-6 / Math.max(lengthP, EPS);
  const slackQ = 1e-6 / Math.max(lengthQ, EPS);
  if (t < -slackP || t > 1 + slackP || u < -slackQ || u > 1 + slackQ) return null;
  return { onP: [t], onQ: [u] };
}

// The parameters where a piece enters and leaves a rectangle, or null when it misses it.
function clipToRect(p, { minX, maxX, minZ, maxZ }) {
  let enter = 0;
  let exit = 1;
  for (const [from, delta, lo, hi] of [[p.a.x, p.b.x - p.a.x, minX, maxX], [p.a.z, p.b.z - p.a.z, minZ, maxZ]]) {
    if (Math.abs(delta) < EPS) {
      if (from <= lo || from >= hi) return null;
      continue;
    }
    const t0 = (lo - from) / delta;
    const t1 = (hi - from) / delta;
    enter = Math.max(enter, Math.min(t0, t1));
    exit = Math.min(exit, Math.max(t0, t1));
  }
  return enter < exit ? [enter, exit] : null;
}

function cut(piece, params) {
  const ts = [...new Set([0, 1, ...params.map((t) => Math.max(0, Math.min(1, t)))])].sort((a, b) => a - b);
  const parts = [];
  for (let i = 1; i < ts.length; i++) {
    if (ts[i] - ts[i - 1] < 1e-9) continue;
    parts.push({ ...piece, a: snapped(lerp(piece.a, piece.b, ts[i - 1])), b: snapped(lerp(piece.a, piece.b, ts[i])) });
  }
  return parts.filter(({ a, b }) => Math.hypot(b.x - a.x, b.z - a.z) > 1e-6);
}

// ways: [{ kind, path: [{ x, z }, ...] }]; water: [{ minX, maxX, minZ, maxZ }], the canals.
// Returns [{ kind, path: [a, b], bridge }], one per piece, in a stable order.
export function buildNetwork(ways, water = []) {
  let pieces = ways.flatMap(({ kind, path }) => path.slice(1).map((b, i) => ({ kind, a: path[i], b })))
    .filter(({ a, b }) => Math.hypot(b.x - a.x, b.z - a.z) > 1e-6);
  const params = pieces.map(() => []);
  for (let i = 0; i < pieces.length; i++) {
    for (let j = i + 1; j < pieces.length; j++) {
      const hit = meet(pieces[i], pieces[j]);
      if (!hit) continue;
      params[i].push(...hit.onP);
      params[j].push(...hit.onQ);
    }
  }
  pieces = pieces.flatMap((piece, i) => cut(piece, params[i]));

  // Over the water, a piece is a bridge.
  pieces = pieces.flatMap((piece) => {
    const ts = [];
    for (const rect of water) {
      const span = clipToRect(piece, rect);
      if (span) ts.push(...span);
    }
    return cut(piece, ts).map((part) => {
      const middle = lerp(part.a, part.b, 0.5);
      const bridge = water.some(({ minX, maxX, minZ, maxZ }) => middle.x > minX && middle.x < maxX
        && middle.z > minZ && middle.z < maxZ);
      return { ...part, bridge };
    });
  });

  // Two plans may draw the same piece (a lane running on into a road it meets end to end): keep the grander one.
  const unique = new Map();
  for (const piece of pieces) {
    const ends = [key(piece.a), key(piece.b)].sort();
    const id = ends.join('|');
    const found = unique.get(id);
    if (!found || RANK[piece.kind] > RANK[found.kind]) unique.set(id, piece);
  }
  return [...unique.keys()].sort().map((id) => {
    const { kind, a, b, bridge } = unique.get(id);
    return { kind, path: [a, b], bridge };
  });
}
