/* The boundaries layer: one outline per theme region, and one shared seam per pair of neighbours.
   The base layer hands over straight Voronoi cells. This layer keeps their partition exact, then gives every
   seam between two cells a gentle, deterministic meander, so the regions read as drawn land and the ground
   layer prints the seams as roads. Both sides of a seam read the same points, in opposite order: a region fill,
   a road and a session position can never drift apart.

   A seam stays inside the triangles it shares with the two cells it separates. Those cells are convex (the base
   layer builds them by clipping a rectangle with bisectors), so no seam can reach a third cell: the partition
   survives every bend, and only the repair below ever moves a neighbour. */

/* ---------- plane helpers, on the ground plane (x, z) ---------- */
const at = (x, z) => ({ x, z });
const sub = (a, b) => at(a.x - b.x, a.z - b.z);
const along = (p, v, t) => at(p.x + v.x * t, p.z + v.z * t);
const mix = (a, b, t) => along(a, sub(b, a), t);
const dot = (a, b) => a.x * b.x + a.z * b.z;
const cross = (a, b) => a.x * b.z - a.z * b.x;
const norm = (v) => Math.hypot(v.x, v.z);
const unit = (v) => along(at(0, 0), v, 1 / (norm(v) || 1));
const left = (v) => at(-v.z, v.x);
const distance = (a, b) => norm(sub(a, b));
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const compare = (a, b) => (a < b ? -1 : Number(a > b));
const TAU = Math.PI * 2;

// How far a seam may drift, how finely it is sampled, and how close it may come to a session position.
const REACH = 2.4;
const SPACING = 1.1;
const SEGMENTS = 26;
const ROOM_MARGIN = 0.08;
const GUARD_REACH = 2.6;
const GUARD_CLEARANCE = 0.1;
// A seam shorter than a road is wide is a junction between regions, not a street: it stays in the partition
// but is not printed or walked.
const SHORT_SEAM = 1;

/* ---------- is a point inside a loop? ---------- */
// A point within epsilon of an edge counts as outside: the neighbour may own that shared spot instead.
function contains(polygon, p, epsilon) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[j], b = polygon[i];
    const dx = b.x - a.x, dz = b.z - a.z, px = p.x - a.x, pz = p.z - a.z;
    const lengthSquared = dx * dx + dz * dz, k = px * dx + pz * dz;
    if (lengthSquared && k >= 0 && k <= lengthSquared &&
        Math.abs(dx * pz - dz * px) <= epsilon * Math.sqrt(lengthSquared)) return false;
    if ((a.z > p.z) !== (b.z > p.z) && px < pz * dx / dz) inside = !inside;
  }
  return inside;
}

/* ---------- the planar graph of the base cells ---------- */
// Junctions that the base's clipping leaves a few tenths apart are one junction on the drawn plate. Their
// roads would otherwise end in separate round caps that pile up into a knot, and the seams between them are
// too short to walk. Move each such cluster to its mean point; the plate's own edge stays exact.
function mergeJunctions(cells, bounds, epsilon, snap) {
  const onFrame = (p) => Math.abs(p.x - bounds.minX) <= epsilon || Math.abs(p.x - bounds.maxX) <= epsilon
    || Math.abs(p.z - bounds.minZ) <= epsilon || Math.abs(p.z - bounds.maxZ) <= epsilon;
  const corners = [];
  for (const { polygon } of cells) {
    for (const p of polygon) {
      if (!onFrame(p) && !corners.some((q) => distance(p, q) <= epsilon)) corners.push(at(p.x, p.z));
    }
  }
  const cluster = new Array(corners.length).fill(-1);
  const members = [];
  for (let i = 0; i < corners.length; i++) {
    if (cluster[i] !== -1) continue;
    const group = [i];
    cluster[i] = members.length;
    for (let j = i + 1; j < corners.length; j++) {
      if (cluster[j] === -1 && distance(corners[i], corners[j]) <= snap) {
        cluster[j] = members.length;
        group.push(j);
      }
    }
    members.push(group);
  }
  if (members.every((group) => group.length === 1)) return cells;
  const mean = members.map((group) => {
    const x = group.reduce((sum, i) => sum + corners[i].x, 0) / group.length;
    const z = group.reduce((sum, i) => sum + corners[i].z, 0) / group.length;
    return at(x, z);
  });
  const pointOf = (p) => {
    const i = corners.findIndex((q) => distance(p, q) <= epsilon);
    return i === -1 ? p : mean[cluster[i]];
  };
  const merged = cells.map((cell) => ({ ...cell, polygon: cell.polygon.map(pointOf) }));
  // Never pinch a region out of existence: three corners are the least a cell can keep.
  const survives = merged.every(({ polygon }) => {
    const kept = polygon.filter((p, i) => i === 0 || distance(p, polygon[i - 1]) > epsilon);
    return kept.length >= 3 && distance(kept[0], kept.at(-1)) > epsilon;
  });
  return survives ? merged : cells;
}

// Vertices are reconciled at roundoff distance, and a straight segment is split wherever another cell already
// has a vertex on it, so both sides of every junction traverse exactly the same points. Each segment keeps the
// labels of the cells that touch it: two for a seam, one for a side of the plate.
function buildGraph(cells, bounds, epsilon) {
  const vertices = [];
  const loops = cells.toSorted((a, b) => compare(a.label, b.label)).map(({ label, polygon }) => {
    const ids = polygon.map((p) => {
      let id = vertices.findIndex((q) => distance(p, q) <= epsilon);
      if (id === -1) {
        id = vertices.length;
        vertices.push(at(p.x, p.z));
      }
      return id;
    }).filter((id, i, ids) => id !== ids[(i + ids.length - 1) % ids.length]);
    const area = ids.reduce((sum, id, i) => sum + cross(vertices[id], vertices[ids[(i + 1) % ids.length]]), 0);
    return { label, ids: area < 0 ? ids.reverse() : ids };
  });
  const segments = new Map();
  for (const loop of loops) {
    const ids = loop.ids.flatMap((id, i, ids) => {
      const end = ids[(i + 1) % ids.length];
      const a = vertices[id], v = sub(vertices[end], a), size = norm(v);
      const splits = [];
      for (let j = 0; j < vertices.length; j++) {
        if (j === id || j === end) continue;
        const w = sub(vertices[j], a), k = dot(v, w) / size;
        if (k > epsilon && k < size - epsilon && Math.abs(cross(v, w)) <= epsilon * size) splits.push({ j, k });
      }
      return [id, ...splits.sort((a, b) => a.k - b.k).map(({ j }) => j)];
    });
    loop.ring = ids.map((id, i) => {
      const end = ids[(i + 1) % ids.length];
      const key = `${Math.min(id, end)}:${Math.max(id, end)}`;
      if (!segments.has(key)) segments.set(key, { start: id, path: [vertices[id], vertices[end]], labels: [] });
      const segment = segments.get(key);
      segment.labels.push(loop.label);
      return { segment, forward: segment.start === id };
    });
  }
  const sameFrameSide = (a, b) => [
    [a.x, b.x, bounds.minX], [a.x, b.x, bounds.maxX], [a.z, b.z, bounds.minZ], [a.z, b.z, bounds.maxZ],
  ].some(([u, v, border]) => Math.abs(u - border) <= epsilon && Math.abs(v - border) <= epsilon);
  for (const { path: [a, b], labels } of segments.values()) {
    if (labels.length === 2) continue;
    if (labels.length === 1 && sameFrameSide(a, b)) continue;
    throw new Error(`invalid base cells at boundary for ${labels.join(', ')}`);
  }
  return { vertices, loops, seams: [...segments.values()].filter(({ labels }) => labels.length === 2) };
}

const segmentPath = ({ segment, forward }) => forward ? segment.path : segment.path.toReversed();
const outline = ({ ring }) => ring.flatMap((side) => segmentPath(side).slice(0, -1));

/* ---------- the meander of one seam ---------- */
// A seeded stream per neighbour pair: the same seam takes the same shape whatever order the sessions or the
// cells arrive in, and both of its regions read that one shape.
function randomFor(labels) {
  let state = 2166136261;
  for (const c of JSON.stringify(labels)) state = Math.imul(state ^ c.codePointAt(0), 16777619);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

// How far a ray from p along dir travels inside the triangle (a, b, c), less a margin.
function triangleRoom(p, dir, a, b, c, margin) {
  const ring = [a, b, c];
  const sign = cross(sub(b, a), sub(c, a)) >= 0 ? 1 : -1;
  let room = Infinity;
  for (let i = 0; i < 3; i++) {
    const s = ring[i], edge = sub(ring[(i + 1) % 3], s);
    // The inward normal of a counter-clockwise triangle is the left of its edge; flip it for a clockwise one.
    const inward = at(-edge.z * sign, edge.x * sign);
    const towards = dot(inward, dir);
    if (towards < -1e-9) room = Math.min(room, dot(inward, sub(p, s)) / -towards);
  }
  return Number.isFinite(room) ? Math.max(0, room - margin) : 0;
}

// A session position of one of the two regions keeps its side of the seam: the road may bend toward it,
// never past it. Points that already sit on the wrong side are left to the repair below.
function guardRoom(p, dir, u, fixed, sideOf) {
  let room = Infinity;
  for (const point of fixed) {
    const theme = point.theme;
    const owns = theme === sideOf.first ? sideOf.side : theme === sideOf.second ? -sideOf.side : 0;
    if (owns === 0 || Math.sign(dot(dir, sideOf.n)) !== owns) continue;
    const v = sub(point, p);
    const across = dot(v, dir);
    if (across <= 0 || Math.abs(dot(v, u)) > GUARD_REACH) continue;
    room = Math.min(room, across - GUARD_CLEARANCE);
  }
  return Math.max(0, room);
}

// A seam joins its two junctions with a smooth wave: zero offset and zero slope at both ends, so a seam cut in
// two by another cell's vertex keeps one continuous road, and neighbours meet at a clean corner.
function shapeSeam(segment, { fixed, centers, epsilon }) {
  const [a, b] = segment.path;
  const span = distance(a, b);
  if (span <= epsilon * 8) return;
  const [first, second] = segment.labels;
  const u = unit(sub(b, a)), n = left(u);
  const ca = centers.get(first), cb = centers.get(second);
  // Which region lies on the left of the seam? A region may only lose ground to its own side, so the seam
  // stays in the union of the two triangles it shares with its cells. A missing or collinear centroid leaves
  // the seam straight rather than risk a stray bend.
  const side = ca && cb ? Math.sign(cross(sub(b, a), sub(ca, a))) : 0;
  const near = side > 0 ? ca : cb, far = side > 0 ? cb : ca;
  const room = (rail) => side === 0 ? [0, 0] : [
    triangleRoom(rail, n, a, b, near, ROOM_MARGIN),
    triangleRoom(rail, at(-n.x, -n.z), a, b, far, ROOM_MARGIN),
  ];
  const sideOf = { first, second, side, n };

  const random = randomFor(segment.labels);
  // One road runs almost straight while its neighbour meanders: variety within the same rules.
  const energy = 0.45 + random() * 0.55;
  const reach = Math.min(REACH, span * 0.15) * energy;
  const lean = (random() * 2 - 1) * 0.8;
  const f1 = 0.7 + random() * 0.8, f2 = 1.7 + random() * 1.1;
  const p1 = random() * TAU, p2 = random() * TAU;
  const steps = clamp(Math.round(span / SPACING), 3, SEGMENTS);

  const path = [a];
  for (let i = 1; i < steps; i++) {
    const t = i / steps, rail = mix(a, b, t);
    // sin² leaves the ends not just on the chord but flat there, which keeps a subdivided seam smooth.
    const wave = Math.sin(Math.PI * t) ** 2;
    const shape = (lean + 0.62 * Math.sin(TAU * f1 * t + p1) + 0.26 * Math.sin(TAU * f2 * t + p2)) / 1.7;
    const want = reach * wave * shape;
    const [forward, back] = room(rail);
    const offset = clamp(want,
      -Math.min(back, guardRoom(rail, at(-n.x, -n.z), u, fixed, sideOf)),
      Math.min(forward, guardRoom(rail, n, u, fixed, sideOf)));
    path.push(along(rail, n, offset));
  }
  path.push(b);
  segment.path = path;
}

/* ---------- who owns a shared position ---------- */
// A physically shared spot gets one owner: its straight cell first, then label order. The report lets the page
// say that two sessions claim the same place.
function assignPositions(points, polygons, epsilon) {
  const groups = new Map();
  for (const p of points) {
    if (p.x === null || p.z === null) continue;
    const key = `${p.x},${p.z}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  const fixed = [], conflicts = [];
  for (const group of groups.values()) {
    const { x, z } = group[0];
    const themes = [...new Set(group.map(({ theme }) => theme))].sort(compare);
    const owner = themes.find((theme) => contains(polygons.get(theme), { x, z }, epsilon)) ?? themes[0];
    fixed.push({ x, z, theme: owner });
    if (themes.length > 1) conflicts.push({ x, z, owner, themes, ids: group.map(({ id }) => id).sort(compare) });
  }
  fixed.sort((a, b) => compare(a.theme, b.theme) || a.x - b.x || a.z - b.z);
  conflicts.sort((a, b) => a.x - b.x || a.z - b.z);
  return { fixed, conflicts };
}

/* ---------- growing a region toward a point ---------- */
const extentClearance = (p, b) => Math.min(p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z);

// Half-width allowed by fixed points in a diamond with axial coordinates [0, middle, length].
function clearWidth(a, u, middle, length, fixed, width, moving) {
  for (const p of fixed) {
    if (p === moving) continue;
    const v = sub(p, a), k = dot(v, u);
    if (k <= 0 || k >= length) continue;
    const profile = k < middle ? k / middle : (length - k) / (length - middle);
    width = Math.min(width, 0.7 * Math.abs(cross(u, v)) / profile);
  }
  return width;
}

// A broad attachment near the point, growing out of the region's edge: a convex diamond whose base sits inside
// the region and whose tip reaches just past the point. The quad is the patch the seam warp maps onto.
function diamond(source, target, fixed, bounds, epsilon) {
  const v = sub(target, source), length = norm(v);
  if (length <= epsilon) return null;
  const u = along(at(0, 0), v, 1 / length);
  const back = Math.min(0.75, length * 0.2, extentClearance(source, bounds) * 0.75);
  const fore = Math.min(0.75, length * 0.2, extentClearance(target, bounds) * 0.75);
  if (Math.min(back, fore) <= epsilon) return null;
  const a = along(source, u, -back), b = along(target, u, fore), midpoint = mix(a, b, 0.5);
  const span = back + length + fore;
  const width = clearWidth(a, u, span / 2, span, fixed,
    Math.min(2.5, span * 0.3, extentClearance(midpoint, bounds) * 0.75), target);
  if (width <= epsilon * 8 || width * fore / span <= epsilon * 8) return null;
  const n = left(u);
  return {
    source, target, quad: [a, along(midpoint, n, -width), b, along(midpoint, n, width)],
    // Prefer a broad attachment near the point over a long, very thin one.
    score: width * fore / span,
  };
}

function findRepair(polygon, target, fixed, bounds, epsilon, core) {
  const sides = polygon.map((a, i) => {
    const v = sub(polygon[(i + 1) % polygon.length], a), length = norm(v);
    const t = clamp(dot(sub(target, a), v) / (length * length), 0, 1);
    return { a, v, length, t, distance: distance(along(a, v, t), target) };
  }).filter(({ length }) => length > epsilon).sort((a, b) => a.distance - b.distance);
  let best, anchor;
  const consider = (source) => {
    if (!contains(polygon, source, epsilon)) return false;
    anchor ??= source;
    const patch = diamond(source, target, fixed, bounds, epsilon);
    if (patch && (!best || patch.score > best.score)) best = patch;
    return true;
  };
  // Try the closest edges first, at the point's own projection and at fixed marks along them.
  for (const { a, v, length, t, distance: gap } of sides.slice(0, 8)) {
    for (const portion of [clamp(t, 0.08, 0.92), 0.2, 0.35, 0.5, 0.65, 0.8]) {
      const edge = along(a, v, portion), n = left(v);
      let inset = Math.min(0.75, length * 0.18, Math.max(gap, length * 0.04) * 0.4);
      while (inset > epsilon * 8) {
        const source = along(edge, n, inset / length);
        if (consider(source)) break;
        inset *= 0.25;
      }
    }
  }
  // A nearby attachment may only extend an already skinny outgrowth. Compare with a route from the original
  // interior to avoid repeatedly thinning such a branch.
  if (!best || best.score < 0.12) for (const source of core) consider(source);
  if (best || !anchor) return best;

  // A straight corridor can be blocked by collinear session points. Vary the source along a short line safely
  // inside the outline: each other fixed point blocks at most one ray.
  const radius = sides.reduce((r, { a, v, length }) => {
    const t = clamp(dot(sub(anchor, a), v) / (length * length), 0, 1);
    return Math.min(r, distance(anchor, along(a, v, t)) * 0.5);
  }, Infinity);
  const axis = left(sub(target, anchor)), scale = radius / norm(axis);
  for (let i = 0; i <= fixed.length; i++) {
    const source = along(anchor, axis, scale * (2 * i / fixed.length - 1));
    const patch = diamond(source, target, fixed, bounds, epsilon);
    if (patch && (!best || patch.score > best.score)) best = patch;
  }
  return best;
}

function intersectionParameter(a, b, c, d, epsilon) {
  const v = sub(b, a), w = sub(d, c), denominator = cross(v, w);
  const lengths = [norm(v), norm(w)];
  if (Math.abs(denominator) <= 16 * Number.EPSILON * lengths[0] * lengths[1]) return null;
  const delta = sub(c, a), t = cross(delta, w) / denominator, u = cross(delta, v) / denominator;
  const tSlack = epsilon / lengths[0], uSlack = epsilon / lengths[1];
  return t > tSlack && t < 1 - tSlack && u >= -uSlack && u <= 1 + uSlack ? t : null;
}

function warpSeams(seams, { source, target, quad }, epsilon) {
  // Map the four triangles meeting at source to the four with the same outer edges meeting at target. Both fans
  // triangulate the same convex quad. This is a continuous, invertible map, including where a seam crosses
  // several regions; no intersection or new neighbour can appear.
  const sides = quad.map((a, i) => [a, quad[(i + 1) % quad.length]]);
  const creases = [...sides, ...quad.map((a) => [a, source])];
  const fan = sides.map(([a, b]) => ({ a, edge: sub(b, a), inward: cross(sub(b, a), sub(source, a)) }));
  const shift = sub(target, source), mapped = new Map();
  const minX = Math.min(...quad.map(({ x }) => x)), maxX = Math.max(...quad.map(({ x }) => x));
  const minZ = Math.min(...quad.map(({ z }) => z)), maxZ = Math.max(...quad.map(({ z }) => z));
  const warp = (p) => {
    if (p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) return p;
    if (mapped.has(p)) return mapped.get(p);
    // The weight of the fan centre is the smallest of the four normalized distances to a side.
    let weight = 1;
    for (const { a, edge, inward } of fan) {
      weight = Math.min(weight, (edge.x * (p.z - a.z) - edge.z * (p.x - a.x)) / inward);
      if (weight <= 0) return p;
    }
    const q = along(p, shift, weight);
    mapped.set(p, q);
    return q;
  };
  for (const seam of seams) {
    const start = warp(seam.path[0]);
    const path = [start];
    let changed = start !== seam.path[0];
    for (let i = 1; i < seam.path.length; i++) {
      const a = seam.path[i - 1], b = seam.path[i];
      if (Math.max(a.x, b.x) >= minX && Math.min(a.x, b.x) <= maxX &&
          Math.max(a.z, b.z) >= minZ && Math.min(a.z, b.z) <= maxZ) {
        const cuts = creases.map(([c, d]) => intersectionParameter(a, b, c, d, epsilon))
          .filter((t) => t !== null).sort((u, v) => u - v);
        const slack = epsilon / distance(a, b);
        for (const [j, t] of cuts.entries()) {
          if (j === 0 || t - cuts[j - 1] > slack) path.push(warp(mix(a, b, t)));
        }
      }
      const next = warp(b);
      path.push(next);
      changed ||= next !== b;
    }
    if (!changed && path.length === seam.path.length) continue;
    // Most cut points outside the quad are collinear; don't multiply them on future repairs.
    const reduced = [path[0]];
    for (const [i, b] of path.slice(1, -1).entries()) {
      const a = reduced.at(-1), c = path[i + 2], v = sub(c, a), w = sub(b, a);
      if (dot(w, sub(c, b)) < 0 || Math.abs(cross(v, w)) > epsilon * norm(v)) reduced.push(b);
    }
    seam.path = [...reduced, path.at(-1)];
  }
}

/* ---------- one path per shared seam ---------- */
// A subdivided straight seam is still one seam. Read it in ring order from the first label's side, so the other
// region's ring traverses the exact same points in reverse.
function sharedEdges(loops) {
  const edges = [];
  for (const { label, ring } of loops) {
    for (const [i, side] of ring.entries()) {
      const [a, b] = side.segment.labels;
      if (label !== a || b === undefined) continue;
      const neighbours = (j) => ring[j % ring.length].segment.labels[1];
      if (neighbours(i + ring.length - 1) === b) continue;
      const path = [...segmentPath(side)];
      for (let j = i + 1; neighbours(j) === b; j++) path.push(...segmentPath(ring[j % ring.length]).slice(1));
      // The endpoints of a short seam coincide within a road's width: it is a junction, not a street.
      const span = path.slice(1).reduce((sum, point, j) => sum + distance(path[j], point), 0);
      if (span > SHORT_SEAM) edges.push({ labels: [a, b], path });
    }
  }
  return edges.sort((a, b) => compare(a.labels[0], b.labels[0]) || compare(a.labels[1], b.labels[1]));
}

export function buildBoundaries({ points, centroids, cells, bounds }) {
  if (!cells.length) return { outlines: [], edges: [], conflicts: [] };
  const scale = Math.max(1, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  const epsilon = scale * Number.EPSILON * 64;
  const { loops, seams } = buildGraph(mergeJunctions(cells, bounds, epsilon * 8, Math.min(0.7, scale * 0.03)),
    bounds, epsilon * 8);
  // The straight cells decide ownership before any bend, so a shared spot stays with its original region.
  const straight = new Map(loops.map((loop) => [loop.label, outline(loop)]));
  const { fixed, conflicts } = assignPositions(points, straight, epsilon);
  const centers = new Map(centroids.map((c) => [c.label, c]));
  const cores = new Map([...straight].map(([label, polygon]) => [label, polygon.flatMap((a, i) => {
    const b = polygon[(i + 1) % polygon.length], centroid = centers.get(label);
    return [mix(centroid, a, 0.4), mix(centroid, mix(a, b, 0.5), 0.65)];
  })]));
  for (const seam of seams) shapeSeam(seam, { fixed, centers, epsilon });
  // Start close to the original region, growing it toward farther points afterwards.
  const repairs = fixed.toSorted((a, b) => distance(a, centers.get(a.theme)) - distance(b, centers.get(b.theme)));
  const polygons = new Map();
  for (const p of repairs) {
    if (!polygons.has(p.theme)) polygons.set(p.theme, outline(loops.find((loop) => loop.label === p.theme)));
    const polygon = polygons.get(p.theme);
    if (contains(polygon, p, epsilon)) continue;
    const patch = findRepair(polygon, p, fixed, bounds, epsilon, cores.get(p.theme));
    if (!patch) throw new Error(`cannot enclose fixed position (${p.x}, ${p.z}) for ${p.theme}`);
    warpSeams(seams, patch, epsilon);
    polygons.clear();
  }
  return {
    outlines: loops.map((loop) => ({ label: loop.label, polygon: outline(loop) })),
    edges: sharedEdges(loops),
    conflicts,
  };
}
