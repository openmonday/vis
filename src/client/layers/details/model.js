// The details: people and cars that go up and down the town's own walking and driving routes, and the boats in its
// harbour. None of them is a session: every building and tree drawn holds one, so nothing that only decorates may
// look like one. Pure: no DOM, no three.js. render.js draws the movers at their pose for the time of each paint.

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

const KINDS = {
  ped: { kind: 'person', spacing: 4.2, speed: 0.5, max: 110 },
  bike: { kind: 'person', spacing: 6, speed: 0.6, max: 20 },
  car: { kind: 'car', spacing: 6.5, speed: 1.2, max: 24 },
};

// A route walked there and back: one closed polyline with its cumulative length.
function returnRoute(points) {
  const there = points.map(([x, z]) => ({ x, z }));
  const all = [...there, ...there.slice(0, -1).reverse()];
  const cum = [0];
  for (let i = 1; i < all.length; i++) cum.push(cum[i - 1] + Math.hypot(all[i].x - all[i - 1].x, all[i].z - all[i - 1].z));
  return { points: all, cum, length: cum.at(-1) };
}

// town: the town's routes and boats (base/town/fit.js). Returns { movers, boats }.
export function buildDetails(town, random = Math.random) {
  const movers = [];
  const budget = Object.fromEntries(Object.keys(KINDS).map((k) => [k, KINDS[k].max]));
  for (const { kind, p } of town.routes ?? []) {
    const config = KINDS[kind];
    if (!config || p.length < 2 || budget[kind] <= 0) continue;
    const route = returnRoute(p);
    if (route.length < 1) continue;
    const count = Math.min(budget[kind], Math.max(1, Math.floor(route.length / config.spacing)));
    budget[kind] -= count;
    const gap = route.length / count, phase = random() * gap, speed = config.speed * (0.85 + 0.3 * random());
    for (let i = 0; i < count; i++) {
      const offset = phase + i * gap;
      movers.push({ kind: config.kind, ...routeAt(route, offset), path: { route, offset, speed } });
    }
  }
  return { movers, boats: town.boats ?? [] };
}
