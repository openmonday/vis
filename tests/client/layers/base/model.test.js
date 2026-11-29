import { describe, expect, it } from 'vitest';
import { buildBase, GROUND_MARGIN, POINT_RADII } from '../../../../src/client/layers/base/model.js';
import { METHOD_NAMES } from '../../../../src/client/layers/base/region/index.js';
import { PLACEMENT_NAMES } from '../../../../src/client/layers/base/placement/index.js';
import { themeStyle } from '../../../../src/client/world/style.js';

const session = (id, theme, impact = 3) => ({ id, theme, impact, date: '2026-01-05' });
const mapping = {
  types: ['tree', 'building'],
  themes: { Tooling: 'building', Writing: 'tree', Orchard: 'tree' },
};
const summaries = [
  session('t-1', 'Tooling', 5),
  session('t-2', 'Tooling', 1),
  session('w-1', 'Writing'),
  session('o-1', 'Orchard'),
  session('p-1', 'Planning'),
];

const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2;
function areaOfPolygon(polygon) {
  return Math.abs(polygon.reduce((sum, { x, z }, i) => {
    const next = polygon[(i + 1) % polygon.length];
    return sum + x * next.z - z * next.x;
  }, 0)) / 2;
}

function positionOf({ x, z }) { return { x, z }; }
function withoutPlacement({ x, z, problem, ...point }) { return point; }

describe('buildBase', () => {
  it('outputs deterministic plain data, with one point per summary and one cell and centroid per theme', () => {
    const base = buildBase(summaries, mapping);
    expect(base).toEqual(buildBase(summaries, mapping));
    expect(base).toEqual(JSON.parse(JSON.stringify(base)));
    expect(base.points.map(({ id }) => id)).toEqual(['o-1', 'p-1', 't-1', 't-2', 'w-1']);
    expect(base.centroids.map(({ label }) => label)).toEqual(['Orchard', 'Planning', 'Tooling', 'Writing']);
    expect(base.cells.map(({ label }) => label)).toEqual(base.centroids.map(({ label }) => label));
    expect(base.centroids.find(({ label }) => label === 'Tooling')).toMatchObject({
      count: 2, radius: expect.closeTo(0.6532020333093134),
    });
  });

  it('uses each theme’s hue and saturation at one lightness, regardless of impact', () => {
    const { points } = buildBase(summaries, mapping);
    const byTheme = new Map();
    const lightnesses = new Set();
    for (const point of points) {
      const { hue, saturation } = themeStyle(point.theme);
      const [, h, s, lightness] = /^hsl\((\d+), ([\d.]+)%, ([\d.]+)%\)$/.exec(point.colour);
      expect(Number(h)).toBe(hue);
      expect(Number(s)).toBeCloseTo(saturation * 100);
      if (byTheme.has(point.theme)) expect(point.colour).toBe(byTheme.get(point.theme));
      byTheme.set(point.theme, point.colour);
      lightnesses.add(lightness);
    }
    expect(lightnesses.size).toBe(1);
    expect(new Set(byTheme.values()).size).toBe(byTheme.size);
  });

  it('assigns each impact a tier, with five strictly increasing world sizes', () => {
    const impacts = [1, 2, 3, 4, 5];
    const { points } = buildBase(impacts.map((impact) => session(`tier-${impact}`, 'Tooling', impact)), mapping);
    expect(points.map(({ tier }) => tier)).toEqual(impacts);
    expect(POINT_RADII).toHaveLength(5);
    expect(POINT_RADII[0]).toBeGreaterThan(0);
    for (let i = 1; i < POINT_RADII.length; i++) expect(POINT_RADII[i]).toBeGreaterThan(POINT_RADII[i - 1]);
  });

  it('preserves the legacy line positions and keeps themes in separate spans', () => {
    const base = buildBase(summaries, mapping);
    expect(base).toEqual(buildBase(summaries, mapping, 'line', 'line'));
    const xs = [-8.4, -3.6, 1.2, 3.6, 8.4];
    for (const [i, point] of base.points.entries()) {
      expect(point.x).toBeCloseTo(xs[i]);
      expect(point.z).toBe(0);
    }
    expect(base.centroids.find(({ label }) => label === 'Tooling').x).toBeCloseTo(2.4);
  });

  it('moves only layout outputs when the arrangement changes, preserving the session data', () => {
    const line = buildBase(summaries, mapping, 'line');
    for (const method of METHOD_NAMES) {
      const { points, centroids } = buildBase(summaries, mapping, method);
      expect(points.map(withoutPlacement)).toEqual(line.points.map(withoutPlacement));
      expect(points.every(({ x, z }) => Number.isFinite(x) && Number.isFinite(z))).toBe(true);
      if (method !== 'line') {
        expect(centroids.map(positionOf)).not.toEqual(line.centroids.map(positionOf));
        expect(points.map(positionOf)).not.toEqual(line.points.map(positionOf));
      }
    }
  });

  it('keeps the placement methods’ positions and failure reasons, including sessions a footprint does not fit for', () => {
    const line = buildBase(summaries, mapping, 'line');
    const expected = {
      'lot-grid': [2.4, 0],
      'object-force': [2.404450738322145, -0.00088120124261106],
      rejection: [2.2227178583722584, 0.17694545948550602],
    };
    for (const placement of PLACEMENT_NAMES.filter((name) => name !== 'line')) {
      const { points, centroids } = buildBase(summaries, mapping, 'line', placement);
      expect(points.map(withoutPlacement)).toEqual(line.points.map(withoutPlacement));
      expect(centroids).toEqual(line.centroids);
      for (const point of points) {
        if (point.id === 't-2') {
          const [x, z] = expected[placement];
          expect(point.x).toBeCloseTo(x, 10);
          expect(point.z).toBeCloseTo(z, 10);
          expect(point.problem).toBeNull();
        } else {
          expect(positionOf(point)).toEqual({ x: null, z: null });
          expect(point.problem).toBe('footprint does not fit in its region');
        }
      }
    }
  });

  it('partitions the clipped extent by nearest centroid, for both aligned and scattered regions', () => {
    for (const method of METHOD_NAMES) {
      const { cells, centroids, bounds } = buildBase(summaries, mapping, method);
      const { minX, maxX, minZ, maxZ } = bounds;
      let area = 0;
      for (const { label, polygon } of cells) {
        const own = centroids.find((c) => c.label === label);
        expect(polygon.length).toBeGreaterThanOrEqual(3);
        area += areaOfPolygon(polygon);
        for (const point of polygon) {
          expect(point.x).toBeGreaterThanOrEqual(minX - 1e-9);
          expect(point.x).toBeLessThanOrEqual(maxX + 1e-9);
          expect(point.z).toBeGreaterThanOrEqual(minZ - 1e-9);
          expect(point.z).toBeLessThanOrEqual(maxZ + 1e-9);
          for (const other of centroids) {
            expect(distanceSquared(point, own)).toBeLessThanOrEqual(distanceSquared(point, other) + 1e-9);
          }
        }
      }
      expect(area).toBeCloseTo((maxX - minX) * (maxZ - minZ), 8);
      for (const { x, z, radius } of centroids) {
        expect(minX + GROUND_MARGIN).toBeLessThanOrEqual(x - radius + 1e-9);
        expect(maxX - GROUND_MARGIN).toBeGreaterThanOrEqual(x + radius - 1e-9);
        expect(minZ + GROUND_MARGIN).toBeLessThanOrEqual(z - radius + 1e-9);
        expect(maxZ - GROUND_MARGIN).toBeGreaterThanOrEqual(z + radius - 1e-9);
      }
    }
  });

  it('gives a single-session region a centroid and the entire extent when alone', () => {
    const { points, centroids, cells, bounds: { minX, maxX, minZ, maxZ } } = buildBase([summaries[2]], mapping);
    expect(centroids).toHaveLength(1);
    expect(positionOf(centroids[0])).toEqual(positionOf(points[0]));
    expect(cells).toEqual([{ label: 'Writing', polygon: [
      { x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ },
    ] }]);
  });

  it('has no points, centroids or cells when there are no summaries', () => {
    expect(buildBase([], mapping)).toMatchObject({ points: [], centroids: [], cells: [] });
  });

  it('uses the existing error for an invalid impact or unknown method', () => {
    expect(() => buildBase([session('bad-impact', 'Writing', 6)], mapping))
      .toThrow('impact must be an integer from 1 to 5, got 6');
    expect(() => buildBase(summaries, mapping, 'circle')).toThrow(/unknown arrangement method/);
    expect(() => buildBase(summaries, mapping, 'line', 'spiral')).toThrow(/unknown placement method/);
  });
});
