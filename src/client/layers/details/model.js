// Pure route planning for the moving details: the cars and people that travel the road network.
//
// The network is the seams of the boundaries layer, each one a two-way street. Every direction of a seam gives a
// directed lane: a car drives on the right of its travel, inside the printed road; a person walks on the right of
// theirs, on the pavement just beyond the road's edge. A mover follows a closed loop of directed lanes. It continues
// through junctions, and it turns back only at a dead end (a U-turn round the end of the road, never a reversal in
// the middle of a road). A loop is one continuous polyline, so a mover never teleports; placed() in render.js only
// reads the pose at a time along it. Each directed lane belongs to at most one loop, and the movers of a loop share
// one speed and are spaced evenly round it, so no two movers overlap in a lane. Crossings at junctions between loops
// are not timed. All lengths are world units.
const CAR_HALF = 0.25, PERSON_HALF = 0.17, PAD = 0.06;
const CAR = {
  kind: 'car', radius: 0.53, max: 30, spacing: 14, minLoop: 16, speed: 1.30,
  lane: (halfWidth) => halfWidth - CAR_HALF - PAD,
};
const PERSON = {
  kind: 'person', radius: 0.23, max: 60, spacing: 8, minLoop: 10, speed: 0.60,
  lane: (halfWidth) => halfWidth + PERSON_HALF + PAD,
};
const TURN_STEPS = 6;
const ATTEMPTS = 300;
const MIN_LANE = 0.05;

const inside = ({ x, z }, { minX, maxX, minZ, maxZ }) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;

function inset({ minX, maxX, minZ, maxZ }, by) {
  return { minX: minX + by, maxX: maxX - by, minZ: minZ + by, maxZ: maxZ - by };
}

// Whether the segment from `from` to `to` touches the box, its sides included.
function crosses(from, to, { minX, maxX, minZ, maxZ }) {
  if (minX > maxX || minZ > maxZ) return false;
  let enter = 0, exit = 1;
  for (const [p, d, lo, hi] of [[from.x, to.x - from.x, minX, maxX], [from.z, to.z - from.z, minZ, maxZ]]) {
    if (d === 0) {
      if (p < lo || p > hi) return false;
      continue;
    }
    const a = (lo - p) / d, b = (hi - p) / d;
    enter = Math.max(enter, Math.min(a, b));
    exit = Math.min(exit, Math.max(a, b));
  }
  return enter <= exit;
}

// The axis-aligned box that holds a footprint turned by `turn`: conservative, so movers keep clear of it.
function boxOf({ x, z, footprint: { w, d } }, turn) {
  const c = Math.abs(Math.cos(turn)), s = Math.abs(Math.sin(turn));
  const ex = (c * w + s * d) / 2, ez = (s * w + c * d) / 2;
  return { minX: x - ex, maxX: x + ex, minZ: z - ez, maxZ: z + ez };
}

// The junctions: seam points within `tolerance` of one another are one node. Each seam becomes the segments between
// its consecutive nodes. A pair of nodes joined twice keeps one segment, so two lanes never sit on one line.
function networkOf(roads, tolerance) {
  const nodes = [], segments = [], joined = new Set();
  const nodeAt = (p) => {
    const found = nodes.findIndex((q) => Math.hypot(q.x - p.x, q.z - p.z) <= tolerance);
    if (found !== -1) return found;
    nodes.push({ x: p.x, z: p.z });
    return nodes.length - 1;
  };
  for (const { path, halfWidth } of roads) {
    for (let i = 1; i < path.length; i++) {
      const a = nodeAt(path[i - 1]), b = nodeAt(path[i]);
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      if (a === b || joined.has(key)) continue;
      joined.add(key);
      segments.push({ a, b, halfWidth, length: Math.hypot(nodes[b].x - nodes[a].x, nodes[b].z - nodes[a].z) });
    }
  }
  const degree = new Array(nodes.length).fill(0);
  for (const { a, b } of segments) {
    degree[a]++;
    degree[b]++;
  }
  return { nodes, segments, degree };
}

const isBack = (a, b) => a.seg === b.seg && a.sign !== b.sign;

// Connects lane a to lane b at their shared node. A straight junction needs no points between the two lane ends.
// A U-turn at a dead end is an arc about the midpoint of the two ends, through the road's end; its points lie between
// the ends. Returns those points, or null when the connector leaves the plate or meets an obstacle.
function connector(a, b, bounds, obstacles) {
  const via = [];
  if (isBack(a, b)) {
    const c = { x: (a.end.x + b.start.x) / 2, z: (a.end.z + b.start.z) / 2 };
    const theta = Math.atan2(a.end.z - c.z, a.end.x - c.x);
    for (let i = 1; i < TURN_STEPS; i++) {
      const t = theta + Math.PI * i / TURN_STEPS;
      via.push({ x: c.x + a.offset * Math.cos(t), z: c.z + a.offset * Math.sin(t) });
    }
  }
  const chain = [a.end, ...via, b.start];
  for (let i = 0; i + 1 < chain.length; i++) {
    if (!inside(chain[i], bounds)) return null;
    if (obstacles.some((rect) => crosses(chain[i], chain[i + 1], rect))) return null;
  }
  return via;
}

// The directed lanes of one kind of mover, each with the lanes it may continue onto (`succ`). A lane is offset to the
// right of its own travel by the kind's offset. At a dead end the lane is pulled back, so the U-turn stays on the plate.
function lanesOf({ nodes, segments, degree }, config, bounds, footprints) {
  const clear = config.radius + PAD;
  const safe = inset(bounds, clear);
  const obstacles = footprints.map((rect) => inset(rect, -clear));
  const lanes = [];
  segments.forEach(({ a, b, halfWidth, length }, seg) => {
    const k = config.lane(halfWidth);
    if (k < 0) return;
    const ux = (nodes[b].x - nodes[a].x) / length, uz = (nodes[b].z - nodes[a].z) / length;
    for (const [from, to, sign] of [[a, b, 1], [b, a, -1]]) {
      const dir = { x: sign * ux, z: sign * uz };
      const side = { x: dir.z * k, z: -dir.x * k };
      const pull = k + config.radius;
      const start = {
        x: nodes[from].x + side.x + (degree[from] === 1 ? dir.x * pull : 0),
        z: nodes[from].z + side.z + (degree[from] === 1 ? dir.z * pull : 0),
      };
      const end = {
        x: nodes[to].x + side.x - (degree[to] === 1 ? dir.x * pull : 0),
        z: nodes[to].z + side.z - (degree[to] === 1 ? dir.z * pull : 0),
      };
      const len = Math.hypot(end.x - start.x, end.z - start.z);
      if (len < MIN_LANE || !inside(start, safe) || !inside(end, safe)) continue;
      if (obstacles.some((rect) => crosses(start, end, rect))) continue;
      lanes.push({ from, to, seg, sign, start, end, offset: k, length: len, succ: [] });
    }
  });
  const leaving = new Map();
  lanes.forEach((lane, i) => leaving.set(lane.from, [...(leaving.get(lane.from) ?? []), i]));
  for (const lane of lanes) {
    const options = leaving.get(lane.to) ?? [];
    // A U-turn is the only way on only where nothing else leaves the node.
    const onward = options.filter((j) => !isBack(lane, lanes[j]));
    for (const j of onward.length ? onward : options) {
      const via = connector(lane, lanes[j], bounds, obstacles);
      if (via) lane.succ.push({ to: j, via });
    }
  }
  return lanes;
}

// The lanes of a closed loop back to `first`, found by breadth-first search through unclaimed lanes. Empty when the
// walk already closes; null when no unclaimed way back exists.
function closeLoop(lanes, last, first, claimed) {
  const closes = (i) => lanes[i].succ.some(({ to }) => to === first);
  if (closes(last)) return [];
  const parent = new Map(), queue = [];
  const visit = (i, from) => {
    if (claimed[i] || parent.has(i)) return;
    parent.set(i, from);
    queue.push(i);
  };
  for (const { to } of lanes[last].succ) visit(to, -1);
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    if (closes(i)) {
      const path = [];
      for (let j = i; j !== -1; j = parent.get(j)) path.unshift(j);
      return path;
    }
    for (const { to } of lanes[i].succ) visit(to, i);
  }
  return null;
}

// Plans the loops: a random walk claims unclaimed lanes from a random start, and closes back to it. Deterministic for
// a given random function.
function loopsOf(lanes, minLoop, random) {
  const claimed = new Uint8Array(lanes.length), loops = [];
  if (!lanes.length) return loops;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    const first = Math.floor(random() * lanes.length);
    if (claimed[first]) continue;
    const walk = [first];
    claimed[first] = 1;
    let last = first, length = lanes[first].length;
    while (length < minLoop) {
      const options = lanes[last].succ.filter(({ to }) => !claimed[to]);
      if (!options.length) break;
      last = options[Math.floor(random() * options.length)].to;
      claimed[last] = 1;
      walk.push(last);
      length += lanes[last].length;
    }
    const back = closeLoop(lanes, last, first, claimed);
    if (!back) {
      for (const i of walk) claimed[i] = 0;
      continue;
    }
    for (const i of back) claimed[i] = 1;
    loops.push([...walk, ...back]);
  }
  return loops;
}

// One loop as a closed polyline with its cumulative length: each lane runs start to end, then its connector.
function routeOf(lanes, loop) {
  const raw = [];
  loop.forEach((i, n) => {
    const lane = lanes[i], next = loop[(n + 1) % loop.length];
    raw.push(lane.start, lane.end, ...lane.succ.find(({ to }) => to === next).via);
  });
  raw.push(raw[0]);
  const points = raw.filter((p, n) => n === 0 || p.x !== raw[n - 1].x || p.z !== raw[n - 1].z);
  const cum = [0];
  for (let n = 1; n < points.length; n++) {
    cum.push(cum[n - 1] + Math.hypot(points[n].x - points[n - 1].x, points[n].z - points[n - 1].z));
  }
  return { points, cum, length: cum.at(-1) };
}

// The pose at `distance` along a route, which wraps: the loop repeats, and its last point is its first.
// Heading is the direction of travel, so (cos, sin) of it is the forward vector in (x, z).
export function routeAt({ points, cum, length }, distance) {
  const s = ((distance % length) + length) % length;
  let lo = 0, hi = points.length - 2;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (cum[mid] <= s) lo = mid;
    else hi = mid - 1;
  }
  const a = points[lo], b = points[lo + 1], span = cum[lo + 1] - cum[lo];
  const t = span > 0 ? (s - cum[lo]) / span : 0;
  const dx = b.x - a.x, dz = b.z - a.z;
  return { x: a.x + dx * t, z: a.z + dz * t, heading: Math.atan2(dz, dx) };
}

// The movers of one kind: each loop carries as many as its length allows at `spacing`, evenly spaced, at one speed.
function moversOf(lanes, config, random) {
  const details = [];
  let budget = config.max;
  for (const loop of loopsOf(lanes, config.minLoop, random)) {
    if (budget <= 0) break;
    const route = routeOf(lanes, loop);
    const count = Math.min(budget, Math.max(1, Math.floor(route.length / config.spacing)));
    const gap = route.length / count, phase = random() * gap;
    const speed = config.speed * (0.85 + 0.3 * random());
    for (let i = 0; i < count; i++) {
      const offset = phase + i * gap;
      details.push({
        kind: config.kind, ...routeAt(route, offset), path: { route, offset, speed },
      });
    }
    budget -= count;
  }
  return details;
}

export function buildDetails({ roads }, { base: { bounds, points }, objects = [] }, random = Math.random) {
  const turns = new Map(objects.map(({ id, turn }) => [id, turn ?? 0]));
  const footprints = points.filter(({ x }) => x !== null).map((point) => boxOf(point, turns.get(point.id) ?? 0));
  const span = Math.max(1, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  const network = networkOf(roads.map(({ edge: { path }, width }) => ({ path, halfWidth: width / 2 })), span * 1e-6);
  return [CAR, PERSON].flatMap((config) => moversOf(lanesOf(network, config, bounds, footprints), config, random));
}
