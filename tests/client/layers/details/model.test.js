import { describe, expect, it } from 'vitest';
import { buildDetails, routeAt } from '../../../../src/client/layers/details/model.js';
import { placed } from '../../../../src/client/layers/details/render.js';

const point = (x, z) => ({ x, z });
const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const rectangle = ({ minX, maxX, minZ, maxZ }) => [
  point(minX, minZ), point(maxX, minZ), point(maxX, maxZ), point(minX, maxZ),
];
const road = (path, width = 1.36) => ({ edge: { labels: ['A', 'B'], path }, type: 'asphalt', width });
// A seam from a to b, sampled every `step` like the boundaries layer's seams.
const seam = (a, b, step = 1) => {
  const n = Math.max(1, Math.round(Math.hypot(b.x - a.x, b.z - a.z) / step));
  return Array.from({ length: n + 1 }, (_, i) => point(a.x + (b.x - a.x) * i / n, a.z + (b.z - a.z) * i / n));
};
const object = (id, x, z, w, d) => ({ id, x, z, footprint: { w, d } });
const fixture = (bounds, roads, points = []) => [
  { roads },
  { base: { bounds, points }, boundaries: { outlines: [{ label: 'A', polygon: rectangle(bounds) }] }, objects: [] },
];

function rng(state = 8675309) {
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function freeze(data) {
  for (const value of Object.values(data)) if (value && typeof value === 'object') freeze(value);
  return Object.freeze(data);
}

const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angleGap = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const period = (detail) => detail.path.route.length / detail.path.speed;
const DT = 0.05;

// The pose of a moving detail at each step of `seconds`, read through the render layer's placed().
function track(detail, seconds, dt = DT) {
  const out = [];
  for (let t = 0; t <= seconds + 1e-9; t += dt) out.push({ t, ...placed(detail, t) });
  return out;
}

function pointToSegment(p, a, b) {
  const dx = b.x - a.x, dz = b.z - a.z, len2 = dx * dx + dz * dz;
  const t = len2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2)) : 0;
  return Math.hypot(p.x - a.x - t * dx, p.z - a.z - t * dz);
}

// The road centrelines and the junction points of a network.
function network(roads) {
  const segments = roads.flatMap(({ edge: { path }, width }) => path.slice(1).map((p, i) => ({
    a: path[i], b: p, halfWidth: width / 2,
  })));
  const nodes = roads.flatMap(({ edge: { path } }) => path);
  return { segments, nodes };
}

const near = (p, nodes, reach) => nodes.some((n) => dist(p, n) <= reach);

const open = fixture(box(-22, 22, -16, 16), [road(seam(point(-22, 0), point(22, 0)))]);

// Buildings beside the road: the cars find their way round, but a pavement blocked at a dead end gets no people.
const ordinary = fixture(box(-22, 22, -16, 16), [
  road(seam(point(-22, 0), point(22, 0))),
], [object(1, 0, 0, 5, 6), object(2, 7, -5, 5, 3), object(3, -7, 5, 3, 6), object(4, null, null, 100, 100)]);

const square = fixture(box(-16, 16, -16, 16), [
  road(seam(point(-10, -8), point(10, -8))),
  road(seam(point(10, -8), point(10, 8))),
  road(seam(point(10, 8), point(-10, 8))),
  road(seam(point(-10, 8), point(-10, -8))),
]);

const tee = fixture(box(-22, 22, -16, 16), [
  road(seam(point(-20, 0), point(0, 0))),
  road(seam(point(0, 0), point(20, 0))),
  road(seam(point(0, 0), point(0, 14))),
]);

const obstructed = fixture(box(-22, 22, -16, 16), [road(seam(point(-22, 0), point(22, 0)))],
  [object(1, 0, 0, 5, 6)]);

describe('the details layer', () => {
  it('builds plain records for cars and people on the network, and no ground details', () => {
    const [ground, lower] = freeze(open);
    const details = buildDetails(ground, lower, rng());
    expect(new Set(details.map(({ kind }) => kind))).toEqual(new Set(['car', 'person']));
    expect(details.every(({ path }) => path)).toBe(true);
    expect(JSON.parse(JSON.stringify(details))).toEqual(details);
    expect(buildDetails(ground, lower, rng())).toEqual(details);
    expect(buildDetails(ground, lower, rng(42))).not.toEqual(details);
  });

  it('keeps every detail on its loop: continuous in time, through the wrap, at the mover\'s own speed', () => {
    for (const [ground, lower] of [ordinary, square, tee, obstructed]) {
      for (const detail of buildDetails(ground, lower, rng())) {
        const steps = track(detail, 2 * period(detail));
        for (let i = 1; i < steps.length; i++) {
          expect(dist(steps[i], steps[i - 1])).toBeLessThanOrEqual(detail.path.speed * DT + 1e-9);
        }
      }
    }
  });

  it('never reverses in place: each step moves forward along the heading, and turns only near a junction or a dead end', () => {
    for (const [ground, lower] of [ordinary, square, tee, obstructed]) {
      const { nodes } = network(ground.roads);
      for (const detail of buildDetails(ground, lower, rng())) {
        const steps = track(detail, 2 * period(detail));
        for (let i = 1; i < steps.length; i++) {
          const { x, z, heading } = steps[i];
          const moved = { x: steps[i].x - steps[i - 1].x, z: steps[i].z - steps[i - 1].z };
          // A step may clip a corner and point a little astern, but only at a junction or a dead end.
          const forward = moved.x * Math.cos(heading) + moved.z * Math.sin(heading);
          if (forward < -1e-9) expect(near({ x, z }, nodes, 1.5)).toBe(true);
          if (angleGap(heading, steps[i - 1].heading) > 0.3) expect(near({ x, z }, nodes, 1.5)).toBe(true);
        }
      }
    }
  });

  it('turns round at the end of a dead-end road rather than passing through it', () => {
    const [ground, lower] = ordinary;
    const cars = buildDetails(ground, lower, rng()).filter(({ kind }) => kind === 'car');
    expect(cars.length).toBeGreaterThan(0);
    for (const car of cars) {
      const steps = track(car, period(car));
      const turned = steps.some((s, i) => i >= 20 && angleGap(s.heading, steps[i - 20].heading) > 2.5
        && Math.abs(s.x) > 20);
      expect(turned).toBe(true);
    }
  });

  it('keeps cars in the road lane and people on the pavement beside it, away from junctions', () => {
    for (const [ground, lower] of [ordinary, square, tee, obstructed]) {
      const { segments, nodes } = network(ground.roads);
      const distanceToRoad = (p) => Math.min(...segments.map(({ a, b }) => pointToSegment(p, a, b)));
      for (const detail of buildDetails(ground, lower, rng())) {
        for (const { x, z } of track(detail, period(detail))) {
          const p = { x, z };
          if (near(p, nodes, 1.5)) continue;
          const side = distanceToRoad(p);
          if (detail.kind === 'car') expect(side).toBeLessThanOrEqual(ground.roads[0].width / 2);
          else expect(side).toBeGreaterThanOrEqual(ground.roads[0].width / 2);
        }
      }
    }
  });

  it('keeps every detail on the plate and clear of building footprints', () => {
    for (const [ground, lower] of [ordinary, square, tee, obstructed]) {
      const { bounds, points } = lower.base;
      const solid = points.filter(({ x }) => x !== null);
      for (const detail of buildDetails(ground, lower, rng())) {
        const radius = detail.kind === 'car' ? 0.4 : 0.16;
        for (const { x, z } of track(detail, 2 * period(detail))) {
          expect(x).toBeGreaterThan(bounds.minX + radius);
          expect(x).toBeLessThan(bounds.maxX - radius);
          expect(z).toBeGreaterThan(bounds.minZ + radius);
          expect(z).toBeLessThan(bounds.maxZ - radius);
          for (const { x: cx, z: cz, footprint: { w, d } } of solid) {
            const inside = Math.abs(x - cx) <= w / 2 + radius && Math.abs(z - cz) <= d / 2 + radius;
            expect(inside).toBe(false);
          }
        }
      }
    }
  });

  it('never puts two cars on top of one another, in one lane or across the two lanes of a road', () => {
    for (const [ground, lower] of [ordinary, square, tee]) {
      const details = buildDetails(ground, lower, rng()).filter(({ kind }) => kind === 'car');
      const byLoop = new Map();
      for (const car of details) byLoop.set(car.path.route, [...(byLoop.get(car.path.route) ?? []), car]);
      const horizon = Math.max(...details.map(period));
      for (const cars of byLoop.values()) {
        for (let t = 0; t <= horizon; t += 0.25) {
          const at = cars.map((car) => placed(car, t));
          for (let i = 0; i < at.length; i++) {
            for (let j = i + 1; j < at.length; j++) expect(dist(at[i], at[j])).toBeGreaterThan(0.5);
          }
        }
      }
    }
  });

  it('omits road traffic when there are no roads, and no cars on a road too narrow for their body', () => {
    expect(buildDetails(...fixture(box(-2.3, 2.3, -10, 10), []), rng())).toEqual([]);
    const narrow = fixture(box(-22, 22, -16, 16), [road(seam(point(-22, 0), point(22, 0)), 0.30)]);
    const details = buildDetails(...narrow, rng());
    expect(details.some(({ kind }) => kind === 'car')).toBe(false);
    expect(details.some(({ kind }) => kind === 'person')).toBe(true);
  });

  it('routes round a building in the middle of a road rather than through it', () => {
    const [ground, lower] = obstructed;
    const details = buildDetails(ground, lower, rng());
    expect(details.some(({ kind }) => kind === 'car')).toBe(true);
    for (const detail of details) {
      const radius = detail.kind === 'car' ? 0.4 : 0.16;
      for (const { x, z } of track(detail, period(detail))) {
        expect(Math.abs(x) <= 2.5 + radius && Math.abs(z) <= 3 + radius).toBe(false);
      }
    }
  });

  it('wraps a route: the pose after one period is the pose at the start', () => {
    const [ground, lower] = square;
    for (const detail of buildDetails(ground, lower, rng())) {
      const start = placed(detail, 0), again = placed(detail, period(detail));
      expect(dist(start, again)).toBeLessThan(1e-6);
    }
  });

  it('routeAt reads the pose along a closed polyline and wraps the distance', () => {
    const route = { points: [point(0, 0), point(2, 0), point(2, 2)], cum: [0, 2, 4], length: 4 };
    expect(routeAt(route, 1)).toEqual({ x: 1, z: 0, heading: 0 });
    expect(routeAt(route, 3)).toEqual({ x: 2, z: 1, heading: Math.PI / 2 });
    expect(routeAt(route, 5)).toEqual(routeAt(route, 1));
    expect(routeAt(route, -1)).toEqual(routeAt(route, 3));
  });
});
