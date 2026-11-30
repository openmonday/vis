import { buildTownDetails } from './town.js';

// Pure route planning for the moving details: the cars and people that travel the street network.
//
// The network is the ground layer's roads, each piece a two-way way. Every direction of a piece gives a directed lane:
// a car drives on the right of its travel, in the middle of its half of the carriageway; a person walks on the right
// of theirs, along the middle of the pavement (or, on a park path, a quarter of the way in). A mover follows a closed
// loop of directed lanes. It continues through junctions, and it turns back only at a dead end (a U-turn round the end
// of the road, never a reversal in the middle of one). A loop is one continuous polyline, so a mover never teleports;
// placed() in render.js only reads the pose at a time along it. Each directed lane belongs to at most one loop, and
// the movers of a loop share one speed and are spaced evenly round it, so no two movers overlap in a lane. Crossings
// at junctions between loops are not timed. All lengths are world units.
const CAR = {
  kind: 'car', max: 36, spacing: 9, minLoop: 14, speed: 1.3,
  lane: ({ cars, width, walk }) => (cars ? (width - 2 * walk) / 4 : null),
};
const PERSON = {
  kind: 'person', max: 90, spacing: 4.5, minLoop: 8, speed: 0.5,
  lane: ({ width, walk }) => (walk ? width / 2 - walk / 2 : width / 4),
};
const TURN_STEPS = 6;
const ATTEMPTS = 400;
const MIN_LANE = 0.05;

// The junctions: road ends within `tolerance` of one another are one node. Each road piece becomes a segment between
// two nodes. A pair of nodes joined twice keeps one segment, so two lanes never sit on one line.
function networkOf(roads, tolerance) {
  const nodes = [], segments = [], joined = new Set(), index = new Map();
  const cell = (v) => Math.round(v / tolerance);
  const nodeAt = (p) => {
    const key = `${cell(p.x)},${cell(p.z)}`;
    if (index.has(key)) return index.get(key);
    nodes.push({ x: p.x, z: p.z });
    index.set(key, nodes.length - 1);
    return nodes.length - 1;
  };
  for (const road of roads) {
    const { path } = road.edge;
    for (let i = 1; i < path.length; i++) {
      const a = nodeAt(path[i - 1]), b = nodeAt(path[i]);
      const key = `${Math.min(a, b)}:${Math.max(a, b)}`;
      if (a === b || joined.has(key)) continue;
      joined.add(key);
      segments.push({ a, b, road, length: Math.hypot(nodes[b].x - nodes[a].x, nodes[b].z - nodes[a].z) });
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

// Connects lane a to lane b at their shared node. A junction needs no points between the two lane ends. A U-turn at a
// dead end is an arc about the midpoint of the two ends, through the road's end; its points lie between the ends.
function connector(a, b) {
  const via = [];
  if (isBack(a, b)) {
    const c = { x: (a.end.x + b.start.x) / 2, z: (a.end.z + b.start.z) / 2 };
    const theta = Math.atan2(a.end.z - c.z, a.end.x - c.x);
    for (let i = 1; i < TURN_STEPS; i++) {
      const t = theta + Math.PI * i / TURN_STEPS;
      via.push({ x: c.x + a.offset * Math.cos(t), z: c.z + a.offset * Math.sin(t) });
    }
  }
  return via;
}

// The directed lanes of one kind of mover, each with the lanes it may continue onto (`succ`). A lane is offset to the
// right of its own travel by the kind's offset. At a dead end the lane is pulled back, so the U-turn stays on the road.
function lanesOf({ nodes, segments, degree }, config) {
  const lanes = [];
  segments.forEach(({ a, b, road, length }, seg) => {
    const k = config.lane(road);
    if (k === null || k < 0) return;
    const ux = (nodes[b].x - nodes[a].x) / length, uz = (nodes[b].z - nodes[a].z) / length;
    for (const [from, to, sign] of [[a, b, 1], [b, a, -1]]) {
      const dir = { x: sign * ux, z: sign * uz };
      const side = { x: dir.z * k, z: -dir.x * k };
      const pull = k;
      const start = {
        x: nodes[from].x + side.x + (degree[from] === 1 ? dir.x * pull : 0),
        z: nodes[from].z + side.z + (degree[from] === 1 ? dir.z * pull : 0),
      };
      const end = {
        x: nodes[to].x + side.x - (degree[to] === 1 ? dir.x * pull : 0),
        z: nodes[to].z + side.z - (degree[to] === 1 ? dir.z * pull : 0),
      };
      const len = Math.hypot(end.x - start.x, end.z - start.z);
      if (len < MIN_LANE) continue;
      lanes.push({ from, to, seg, sign, start, end, offset: k, length: len, succ: [] });
    }
  });
  const leaving = new Map();
  lanes.forEach((lane, i) => leaving.set(lane.from, [...(leaving.get(lane.from) ?? []), i]));
  for (const lane of lanes) {
    const options = leaving.get(lane.to) ?? [];
    // A U-turn is the only way on only where nothing else leaves the node.
    const onward = options.filter((j) => !isBack(lane, lanes[j]));
    for (const j of onward.length ? onward : options) lane.succ.push({ to: j, via: connector(lane, lanes[j]) });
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

// Layer L4: { movers, plantings }. The movers travel the roads (above). There are no plantings: every tree drawn
// holds a session, so a tree that is only decoration would be one the reader could not open.
export function buildDetails({ roads }, { base }, random = Math.random) {
  if (base.town) return buildTownDetails(base.town, random);
  const { bounds } = base;
  const span = Math.max(1, bounds.maxX - bounds.minX, bounds.maxZ - bounds.minZ);
  const network = networkOf(roads, span * 1e-6);
  return {
    movers: [CAR, PERSON].flatMap((config) => moversOf(lanesOf(network, config), config, random)),
    plantings: [],
  };
}
