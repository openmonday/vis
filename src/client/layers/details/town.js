// The details of a world laid out on a real town (base/town/fit.js): people and cars that go up and down the town's
// own walking and driving routes, and the boats in its harbour. None of them is a session. Pure: no DOM, no three.js.
import { routeAt } from './model.js';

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

export function buildTownDetails(town, random = Math.random) {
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
  // Every tree of the town holds a session (base/town/fit.js): there are no plantings.
  return { movers, plantings: [], boats: town.boats ?? [] };
}
