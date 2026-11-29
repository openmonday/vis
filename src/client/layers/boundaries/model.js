const at = (x, z) => ({ x, z });
const sub = (a, b) => at(a.x - b.x, a.z - b.z);
const along = (p, v, t) => at(p.x + v.x * t, p.z + v.z * t);
const mix = (a, b, t) => along(a, sub(b, a), t);
const dot = (a, b) => a.x * b.x + a.z * b.z;
const cross = (a, b) => a.x * b.z - a.z * b.x;
const norm = (v) => Math.hypot(v.x, v.z);
const distance = (a, b) => norm(sub(a, b));
const left = (v) => at(-v.z, v.x);
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const compare = (a, b) => (a < b ? -1 : Number(a > b));
const extentClearance = (p, b) => Math.min(p.x - b.minX, b.maxX - p.x, p.z - b.minZ, b.maxZ - p.z);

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

// Reconcile roundoff at the junctions of independently clipped cells. Subdivide a segment if
// another cell already has a vertex on it, so both cells traverse exactly the same segments.
function makeGraph(cells, bounds, epsilon) {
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
  const interior = [...segments.values()].filter(({ path: [a, b], labels }) => {
    if (labels.length === 2) return true;
    if (labels.length === 1 && sameFrameSide(a, b)) return false;
    throw new Error(`invalid base cells at boundary for ${labels.join(', ')}`);
  });
  return { loops, interior };
}

const segmentPath = ({ segment, forward }) => forward ? segment.path : segment.path.toReversed();
const outline = ({ ring }) => ring.flatMap((side) => segmentPath(side).slice(0, -1));

// A shared straight segment has one seed, independent of traversal direction or session order.
function randomFor(labels) {
  let state = 2166136261;
  for (const c of JSON.stringify(labels)) state = Math.imul(state ^ c.codePointAt(0), 16777619);
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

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

function addVariation(segment, centers, fixed) {
  // Red Blob Games' Noisy Edges: confine the path to the two incident triangles so other
  // seams cannot intersect it. These smaller, disjoint diamonds also avoid session positions.
  const [a, b] = segment.path, span = distance(a, b);
  const u = along(at(0, 0), sub(b, a), 1 / span), n = left(u);
  const tips = segment.labels.map((label) => centers.get(label));
  const random = randomFor(segment.labels);
  const steps = clamp(Math.ceil(span / 6), 2, 7), step = span / steps;
  const path = [a];
  for (let i = 0; i < steps; i++) {
    const start = along(a, u, i * step), middle = along(start, u, step / 2);
    const triangleMargin = Math.min(...tips.flatMap((tip) => [a, b].map((edge) => {
      const side = sub(tip, edge);
      return Math.abs(cross(side, sub(middle, edge))) / norm(side);
    })));
    const nearest = fixed.reduce((min, p) => Math.min(min, distance(p, middle)), Infinity);
    const width = clearWidth(start, u, step / 2, step, fixed,
      Math.min(2.5, step * 0.4, triangleMargin * 0.8, nearest * 0.5));
    const sign = random() < 0.5 ? -1 : 1;
    path.push(along(middle, n, width * sign * (0.45 + random() * 0.45)));
  }
  segment.path = [...path, b];
}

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
  for (const { a, v, length, t, distance: gap } of sides.slice(0, 4)) {
    for (const portion of [clamp(t, 0.08, 0.92), 0.35, 0.65]) {
      const edge = along(a, v, portion), n = left(v);
      let inset = Math.min(0.75, length * 0.18, Math.max(gap, length * 0.04) * 0.4);
      while (inset > epsilon * 8) {
        const source = along(edge, n, inset / length);
        if (consider(source)) break;
        inset *= 0.25;
      }
    }
  }
  // A nearby attachment may only extend an already skinny outgrowth. Compare with a route
  // from the original interior to avoid repeatedly thinning such a branch.
  if (!best || best.score < 0.12) for (const source of core) consider(source);
  if (best || !anchor) return best;

  // A straight corridor can be blocked by collinear session points. Vary the source along a
  // short line safely inside the outline: each other fixed point blocks at most one ray.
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
  // Map the four triangles meeting at source to the four with the same outer edges meeting at
  // target. Both fans triangulate the same convex quad. This is a continuous, invertible map,
  // including where a seam crosses several regions; no intersection or new neighbor can appear.
  const sides = quad.map((a, i) => [a, quad[(i + 1) % quad.length]]);
  const creases = [...sides, ...quad.map((a) => [a, source])];
  const fan = sides.map(([a, b]) => ({ a, edge: sub(b, a), inward: cross(sub(b, a), sub(source, a)) }));
  const shift = sub(target, source), mapped = new Map();
  const minX = Math.min(...quad.map(({ x }) => x)), maxX = Math.max(...quad.map(({ x }) => x));
  const minZ = Math.min(...quad.map(({ z }) => z)), maxZ = Math.max(...quad.map(({ z }) => z));
  const warp = (p) => {
    if (p.x < minX || p.x > maxX || p.z < minZ || p.z > maxZ) return p;
    if (mapped.has(p)) return mapped.get(p);
    // The weight of the fan center is the smallest of the four normalized distances to a side.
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
    // A physically shared position gets one owner. Prefer its initial cell, then label order.
    const owner = themes.find((theme) => contains(polygons.get(theme), { x, z }, epsilon)) ?? themes[0];
    fixed.push({ x, z, theme: owner });
    if (themes.length > 1) conflicts.push({ x, z, owner, themes, ids: group.map(({ id }) => id).sort(compare) });
  }
  fixed.sort((a, b) => compare(a.theme, b.theme) || a.x - b.x || a.z - b.z);
  conflicts.sort((a, b) => a.x - b.x || a.z - b.z);
  return { fixed, conflicts };
}

// A subdivided straight Voronoi boundary is still one seam. Read it in ring order from the first
// label's side so the other region's ring uses the exact same path in reverse.
function sharedEdges(loops) {
  const edges = [];
  for (const { label, ring } of loops) {
    for (const [i, side] of ring.entries()) {
      const [a, b] = side.segment.labels;
      if (label !== a || b === undefined) continue;
      const neighbors = (j) => ring[j % ring.length].segment.labels[1];
      if (neighbors(i + ring.length - 1) === b) continue;
      const path = [...segmentPath(side)];
      for (let j = i + 1; neighbors(j) === b; j++) path.push(...segmentPath(ring[j % ring.length]).slice(1));
      edges.push({ labels: [a, b], path });
    }
  }
  return edges.sort((a, b) => compare(a.labels[0], b.labels[0]) || compare(a.labels[1], b.labels[1]));
}

export function buildBoundaries({ points, centroids, cells, bounds }) {
  if (!cells.length) return { outlines: [], edges: [], conflicts: [] };
  const scale = Math.max(1, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  const epsilon = scale * Number.EPSILON * 64;
  const { loops, interior } = makeGraph(cells, bounds, epsilon * 8);
  const byLabel = new Map(loops.map((loop) => [loop.label, loop]));
  const straight = new Map(loops.map((loop) => [loop.label, outline(loop)]));
  const { fixed, conflicts } = assignPositions(points, straight, epsilon);
  const centers = new Map(centroids.map((c) => [c.label, c]));
  const cores = new Map([...straight].map(([label, polygon]) => [label, polygon.flatMap((a, i) => {
    const b = polygon[(i + 1) % polygon.length], centroid = centers.get(label);
    return [mix(centroid, a, 0.4), mix(centroid, mix(a, b, 0.5), 0.65)];
  })]));
  for (const seam of interior) addVariation(seam, centers, fixed);
  // Start close to the original region, growing it toward farther points afterwards.
  const repairs = fixed.toSorted((a, b) => distance(a, centers.get(a.theme)) - distance(b, centers.get(b.theme)));
  const polygons = new Map();
  for (const p of repairs) {
    if (!polygons.has(p.theme)) polygons.set(p.theme, outline(byLabel.get(p.theme)));
    const polygon = polygons.get(p.theme);
    if (contains(polygon, p, epsilon)) continue;
    const patch = findRepair(polygon, p, fixed, bounds, epsilon, cores.get(p.theme));
    if (!patch) throw new Error(`cannot enclose fixed position (${p.x}, ${p.z}) for ${p.theme}`);
    warpSeams(interior, patch, epsilon);
    polygons.clear();
  }
  return {
    outlines: loops.map((loop) => ({ label: loop.label, polygon: outline(loop) })),
    edges: sharedEdges(loops),
    conflicts,
  };
}
