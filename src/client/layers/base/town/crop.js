// A square window of a town template: the part of a real town inside it, moved so the window's centre is the origin.
// Pure: no DOM, no three.js. Polygons are clipped to the window (Sutherland–Hodgman: the window is convex, so each
// ring clips on its own and holes stay holes under the even-odd rule); routes and centrelines are cut where they
// leave it. Only the buildings that stand wholly inside are kept, since each of them will hold a session, and a
// building cut in half by the edge of the plate cannot be read.

const EPS = 1e-9;

// Clips one ring to the box; returns the ring inside it (possibly empty).
export function clipRing(ring, { minX, maxX, minZ, maxZ }) {
  const edges = [
    [(p) => p[0] >= minX, (a, b) => cross(a, b, 0, minX)],
    [(p) => p[0] <= maxX, (a, b) => cross(a, b, 0, maxX)],
    [(p) => p[1] >= minZ, (a, b) => cross(a, b, 1, minZ)],
    [(p) => p[1] <= maxZ, (a, b) => cross(a, b, 1, maxZ)],
  ];
  let out = ring;
  for (const [inside, meet] of edges) {
    if (!out.length) break;
    const input = out;
    out = [];
    for (let i = 0; i < input.length; i++) {
      const a = input[(i + input.length - 1) % input.length], b = input[i];
      if (inside(b)) {
        if (!inside(a)) out.push(meet(a, b));
        out.push(b);
      } else if (inside(a)) {
        out.push(meet(a, b));
      }
    }
  }
  return out.length >= 3 ? out : [];
}

function cross(a, b, axis, value) {
  const t = (value - a[axis]) / (b[axis] - a[axis] || EPS);
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

// Cuts a polyline to the box: the runs of it that lie inside, each at least two points long.
export function clipLine(points, box) {
  const runs = [];
  let run = [];
  const inside = (p) => p[0] >= box.minX - EPS && p[0] <= box.maxX + EPS && p[1] >= box.minZ - EPS && p[1] <= box.maxZ + EPS;
  for (let i = 1; i < points.length; i++) {
    const span = clipSegment(points[i - 1], points[i], box);
    if (!span) {
      if (run.length >= 2) runs.push(run);
      run = [];
      continue;
    }
    const [p, q] = span;
    if (!run.length) run.push(p);
    else if (Math.hypot(run.at(-1)[0] - p[0], run.at(-1)[1] - p[1]) > 1e-6) {
      if (run.length >= 2) runs.push(run);
      run = [p];
    }
    run.push(q);
    if (!inside(points[i])) {
      if (run.length >= 2) runs.push(run);
      run = [];
    }
  }
  if (run.length >= 2) runs.push(run);
  return runs;
}

// Liang–Barsky: the part of the segment a–b inside the box, or null.
function clipSegment(a, b, { minX, maxX, minZ, maxZ }) {
  let t0 = 0, t1 = 1;
  const dx = b[0] - a[0], dz = b[1] - a[1];
  for (const [p, q] of [[-dx, a[0] - minX], [dx, maxX - a[0]], [-dz, a[1] - minZ], [dz, maxZ - a[1]]]) {
    if (Math.abs(p) < EPS) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) t0 = Math.max(t0, r);
    else t1 = Math.min(t1, r);
    if (t0 > t1) return null;
  }
  return [[a[0] + dx * t0, a[1] + dz * t0], [a[0] + dx * t1, a[1] + dz * t1]];
}

// The corners of a building's oriented box.
export function cornersOf({ c, ax, L, W }) {
  const [ux, uz] = ax, vx = -uz, vz = ux;
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [c[0] + (ux * L * a + vx * W * b) / 2, c[1] + (uz * L * a + vz * W * b) / 2]);
}

const within = (box) => ([x, z]) => x >= box.minX && x <= box.maxX && z >= box.minZ && z <= box.maxZ;

// The buildings and trees a window holds, without building the cropped town: for choosing among many windows.
export function countIn(town, box) {
  const inside = within(box);
  let buildings = 0;
  for (const b of town.buildings) if (!b.cut && cornersOf(b).every(inside)) buildings += 1;
  let trees = 0;
  for (const t of town.trees) if (inside(t)) trees += 1;
  return { buildings, trees };
}

// The town inside a window with centre (cx, cz) and half side `half`, moved so the centre is the origin.
export function cropTown(town, { cx, cz, half }) {
  const box = { minX: cx - half, maxX: cx + half, minZ: cz - half, maxZ: cz + half };
  const inside = within(box);
  const move = ([x, z]) => [x - cx, z - cz];
  const polygons = (list = []) => list.map((polygon) => polygon.map((ring) => clipRing(ring, box).map(move))
    .filter((ring) => ring.length >= 3)).filter((polygon) => polygon.length && polygon[0].length >= 3);
  const lines = (list = []) => list.flatMap((points) => clipLine(points, box).map((run) => run.map(move)));
  return {
    ...town,
    half,
    origin: [cx, cz],
    buildings: town.buildings.filter((b) => !b.cut && cornersOf(b).every(inside))
      .map((b) => ({ ...b, c: move(b.c), ring: b.ring.map(move) })),
    trees: town.trees.filter(inside).map(move),
    lawns: (town.lawns ?? []).map(({ kind, rings }) => ({ kind, rings: rings.map((ring) => clipRing(ring, box).map(move)).filter((r) => r.length >= 3) }))
      .filter(({ rings }) => rings.length),
    roads: polygons(town.roads),
    walk: polygons(town.walk),
    paths: polygons(town.paths),
    water: polygons(town.water),
    sand: polygons(town.sand),
    quay: polygons(town.quay),
    quayShade: polygons(town.quayShade),
    markings: (town.markings ?? []).filter((seg) => seg.every(inside)).map((seg) => seg.map(move)),
    centerlines: lines(town.centerlines),
    routes: (town.routes ?? []).flatMap(({ kind, p }) => clipLine(p, box).map((run) => ({ kind, p: run.map(move) }))),
    boats: (town.boats ?? []).filter(({ x, z }) => inside([x, z])).map(({ x, z, ...rest }) => ({ ...rest, x: x - cx, z: z - cz })),
    focus: town.focus ? move(town.focus) : undefined,
  };
}
