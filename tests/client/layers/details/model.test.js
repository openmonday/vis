import { describe, expect, it } from 'vitest';
import { buildDetails } from '../../../../src/client/layers/details/model.js';

const point = (x, z) => ({ x, z });
const box = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const rectangle = ({ minX, maxX, minZ, maxZ }) => [
  point(minX, minZ), point(maxX, minZ), point(maxX, maxZ), point(minX, maxZ),
];
const road = (a, b, width = 1.36) => ({ edge: { labels: ['A', 'B'], path: [a, b] }, type: 'asphalt', width });
const object = (x, z, w, d) => ({ x, z, footprint: { w, d } });
const fixture = (bounds, roads, points = [], polygon = rectangle(bounds)) => [
  { roads }, { base: { bounds, points }, boundaries: { outlines: [{ label: 'A', polygon }] } },
];

function rng(state = 8675309) {
  return () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}

function freeze(data) {
  for (const value of Object.values(data)) if (value && typeof value === 'object') freeze(value);
  return Object.freeze(data);
}

const ordinary = fixture(box(-22, 22, -16, 16), [road(point(-22, 0), point(22, 0))], [
  object(0, 0, 5, 6), object(7, -5, 5, 3), object(-7, 5, 3, 6), object(null, null, 100, 100),
]);
const sample = ({ path, x, z }, t) => path
  ? point(path.from.x * (1 - t) + path.to.x * t, path.from.z * (1 - t) + path.to.z * t)
  : point(x, z);

// Independent intersection check: endpoints plus every intersection with the four sides of the box.
function crosses(from, to, { minX, maxX, minZ, maxZ }) {
  const inRange = (p, low, high) => low <= p && p <= high;
  if ([from, to].some(({ x, z }) => inRange(x, minX, maxX) && inRange(z, minZ, maxZ))) return true;
  const { x, z } = from, dx = to.x - x, dz = to.z - z;
  return (dx !== 0 && [minX, maxX].some((side) => {
    const t = (side - x) / dx;
    return inRange(t, 0, 1) && inRange(z + dz * t, minZ, maxZ);
  })) || (dz !== 0 && [minZ, maxZ].some((side) => {
    const t = (side - z) / dz;
    return inRange(t, 0, 1) && inRange(x + dx * t, minX, maxX);
  }));
}

describe('the details layer', () => {
  it('builds plain records with all four kinds and people in both places, without mutating lower layers', () => {
    const [ground, lower] = freeze(ordinary);
    const details = buildDetails(ground, lower, rng());
    expect(new Set(details.map(({ kind, surface }) => `${kind}:${surface}`)))
      .toEqual(new Set(['grass:ground', 'flower:ground', 'person:ground', 'person:road', 'car:road']));
    expect(JSON.parse(JSON.stringify(details))).toEqual(details);
    expect(buildDetails(ground, lower, rng())).toEqual(details);
    expect(buildDetails(ground, lower, rng(42))).not.toEqual(details);
  });

  it('checks complete sweeps against inflated placed footprints, card edges and the full printed width', () => {
    const [ground, lower] = ordinary;
    const { bounds, points } = lower.base;
    for (const detail of buildDetails(ground, lower, rng())) {
      const { kind, surface, path, x, z } = detail;
      expect(!!path).toBe(kind === 'person' || kind === 'car');
      if (path) {
        expect(path.speed).toBeGreaterThan(0);
        expect(path.to).not.toEqual(path.from);
        expect(x).toBeCloseTo(sample(detail, path.phase).x);
        expect(z).toBeCloseTo(sample(detail, path.phase).z);
      }
      const radius = kind === 'car' ? 0.48 : 0.16;
      const from = sample(detail, 0), to = sample(detail, 1);
      for (const p of points.filter(({ x }) => x !== null)) {
        expect(crosses(from, to, box(
          p.x - p.footprint.w / 2 - radius, p.x + p.footprint.w / 2 + radius,
          p.z - p.footprint.d / 2 - radius, p.z + p.footprint.d / 2 + radius,
        ))).toBe(false);
      }
      for (const p of [from, to]) {
        expect(p.x).toBeGreaterThan(bounds.minX + radius);
        expect(p.x).toBeLessThan(bounds.maxX - radius);
        expect(p.z).toBeGreaterThan(bounds.minZ + radius);
        expect(p.z).toBeLessThan(bounds.maxZ - radius);
      }
      const halfWidth = ground.roads[0].width / 2;
      if (surface === 'road') {
        expect(Math.max(Math.abs(from.z), Math.abs(to.z))).toBeLessThan(halfWidth);
      } else {
        expect(from.z * to.z).toBeGreaterThan(0);
        expect(Math.min(Math.abs(from.z), Math.abs(to.z))).toBeGreaterThan(halfWidth + radius);
      }
    }
  });

  it('omits road traffic if there are no roads or only disconnected slivers on an obstructed road', () => {
    const bounds = box(-2.3, 2.3, -10, 10);
    const roads = [road(point(-2.3, 0), point(2.3, 0))];
    for (const args of [fixture(bounds, []), fixture(bounds, roads, [object(0, 0, 2.8, 3)])]) {
      const details = buildDetails(...args, rng());
      expect(details.some(({ kind }) => kind === 'person')).toBe(true);
      expect(details.every(({ surface }) => surface === 'ground')).toBe(true);
    }
  });

  it('does not send cars down a road too narrow for their body', () => {
    const args = fixture(box(-22, 22, -16, 16), [road(point(-22, 0), point(22, 0), 0.30)]);
    expect(buildDetails(...args, rng()).some(({ kind }) => kind === 'car')).toBe(false);
  });

  it('treats the last side of a ground outline as closed and does not fill the surrounding card', () => {
    const area = box(-2, 2, -8, 8);
    const args = fixture(box(-10, 10, -10, 10), [], [], rectangle(area));
    const details = buildDetails(...args, rng());
    expect(details.length).toBeGreaterThan(0);
    for (const detail of details) for (const p of [sample(detail, 0), sample(detail, 1)]) {
      expect(p.x).toBeGreaterThan(area.minX + 0.16);
      expect(p.x).toBeLessThan(area.maxX - 0.16);
      expect(p.z).toBeGreaterThan(area.minZ + 0.16);
      expect(p.z).toBeLessThan(area.maxZ - 0.16);
    }
  });
});
