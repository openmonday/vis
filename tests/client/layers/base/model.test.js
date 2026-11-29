import { describe, expect, it } from 'vitest';
import { buildBase, GROUND_MARGIN, POINT_RADII } from '../../../../src/client/layers/base/model.js';
import { CONTAINMENT_NAMES, containmentBounds } from '../../../../src/client/layers/base/containment.js';
import { radiusOf, overlaps } from '../../../../src/client/layers/base/layout/shared.js';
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
const radius = (point) => radiusOf(point.footprint);

describe('buildBase', () => {
  it('outputs deterministic plain data, with one point per summary and one cell and centroid per theme', () => {
    const base = buildBase(summaries, mapping);
    expect(base).toEqual(buildBase(summaries, mapping));
    expect(base).toEqual(JSON.parse(JSON.stringify(base)));
    expect(base.points.map(({ id }) => id)).toEqual(['o-1', 'p-1', 't-1', 't-2', 'w-1']);
    expect(base.centroids.map(({ label }) => label)).toEqual(['Orchard', 'Planning', 'Tooling', 'Writing']);
    expect(base.cells.map(({ label }) => label)).toEqual(base.centroids.map(({ label }) => label));
    expect(base.containment).toBe('circle');
    for (const point of base.points) expect(point).not.toHaveProperty('problem');
    // A theme with no Object type keeps its error; only the placement problem is gone.
    expect(base.points.find(({ id }) => id === 'p-1').error).toMatch(/no Object type/);
    for (const centroid of base.centroids) {
      expect(centroid.radius, centroid.label).toBeGreaterThan(0);
      expect(Object.keys(centroid.box).sort(), centroid.label).toEqual(['maxX', 'maxZ', 'minX', 'minZ']);
    }
  });

  it('gives the same result whatever order the sessions are listed in', () => {
    expect(buildBase([...summaries].reverse(), mapping)).toEqual(buildBase(summaries, mapping));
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

  it('keeps the same placements and centroids whichever containment is selected', () => {
    const circle = buildBase(summaries, mapping, 'force', 'circle');
    const box = buildBase(summaries, mapping, 'force', 'box');
    expect(box.points).toEqual(circle.points);
    expect(box.centroids).toEqual(circle.centroids);
    expect(box.containment).toBe('box');
  });

  it('defaults to the force layout and the region circle', () => {
    const base = buildBase(summaries, mapping);
    expect(base).toEqual(buildBase(summaries, mapping, 'force', 'circle'));
    expect(base.points.every(({ x, z }) => Number.isFinite(x) && Number.isFinite(z))).toBe(true);
  });

  it('places every Object, and no two footprints overlap', () => {
    const { points } = buildBase(summaries, mapping);
    expect(points).toHaveLength(summaries.length);
    for (const point of points) expect(Number.isFinite(point.x) && Number.isFinite(point.z), point.id).toBe(true);
    for (let i = 0; i < points.length; i++) {
      for (let j = i + 1; j < points.length; j++) {
        const a = points[i];
        const b = points[j];
        // buildBase places every Object square to the axes; the objects layer turns it later.
        const body = (point) => ({ ...point.footprint, x: point.x, z: point.z, turn: 0 });
        expect(overlaps(body(a), body(b)), `${a.id} and ${b.id}`).toBe(false);
      }
    }
  });

  it.each(CONTAINMENT_NAMES)('keeps every member footprint inside its %s containment', (containment) => {
    const { points, centroids } = buildBase(summaries, mapping, 'force', containment);
    for (const centroid of centroids) {
      for (const point of points.filter(({ theme }) => theme === centroid.label)) {
        const r = radius(point);
        if (containment === 'box') {
          expect(point.x - r, point.id).toBeGreaterThanOrEqual(centroid.box.minX - 1e-9);
          expect(point.x + r, point.id).toBeLessThanOrEqual(centroid.box.maxX + 1e-9);
          expect(point.z - r, point.id).toBeGreaterThanOrEqual(centroid.box.minZ - 1e-9);
          expect(point.z + r, point.id).toBeLessThanOrEqual(centroid.box.maxZ + 1e-9);
        } else {
          expect(Math.hypot(point.x - centroid.x, point.z - centroid.z) + r, point.id)
            .toBeLessThanOrEqual(centroid.radius + 1e-9);
        }
      }
    }
  });

  it.each(CONTAINMENT_NAMES)('sizes the bounds to every footprint and every %s containment, plus the margin', (containment) => {
    const { points, centroids, bounds } = buildBase(summaries, mapping, 'force', containment);
    const inside = ({ minX, maxX, minZ, maxZ }, id) => {
      expect(minX, id).toBeGreaterThanOrEqual(bounds.minX - 1e-9);
      expect(maxX, id).toBeLessThanOrEqual(bounds.maxX + 1e-9);
      expect(minZ, id).toBeGreaterThanOrEqual(bounds.minZ - 1e-9);
      expect(maxZ, id).toBeLessThanOrEqual(bounds.maxZ + 1e-9);
    };
    for (const point of points) {
      const { w, d } = point.footprint;
      inside({ minX: point.x - w / 2, maxX: point.x + w / 2, minZ: point.z - d / 2, maxZ: point.z + d / 2 }, point.id);
    }
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const centroid of centroids) {
      const shape = containmentBounds(centroid, containment);
      inside(shape, centroid.label);
      minX = Math.min(minX, shape.minX); maxX = Math.max(maxX, shape.maxX);
      minZ = Math.min(minZ, shape.minZ); maxZ = Math.max(maxZ, shape.maxZ);
    }
    for (const point of points) {
      const { w, d } = point.footprint;
      minX = Math.min(minX, point.x - w / 2); maxX = Math.max(maxX, point.x + w / 2);
      minZ = Math.min(minZ, point.z - d / 2); maxZ = Math.max(maxZ, point.z + d / 2);
    }
    expect(bounds.minX).toBeCloseTo(minX - GROUND_MARGIN, 9);
    expect(bounds.maxX).toBeCloseTo(maxX + GROUND_MARGIN, 9);
    expect(bounds.minZ).toBeCloseTo(minZ - GROUND_MARGIN, 9);
    expect(bounds.maxZ).toBeCloseTo(maxZ + GROUND_MARGIN, 9);
  });

  it.each(CONTAINMENT_NAMES)('partitions the %s-clipped extent by nearest centroid', (containment) => {
    const { cells, centroids, bounds } = buildBase(summaries, mapping, 'force', containment);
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
  });

  it('gives a single-session theme a centroid on its Object, and both shapes at its own radius', () => {
    const { points, centroids, cells, bounds: { minX, maxX, minZ, maxZ } } = buildBase([summaries[2]], mapping);
    expect(centroids).toHaveLength(1);
    expect(centroids[0]).toMatchObject({ label: 'Writing', count: 1, x: points[0].x, z: points[0].z });
    expect(centroids[0].radius).toBeCloseTo(radius(points[0]));
    expect(centroids[0].box).toEqual({
      minX: points[0].x - radius(points[0]), maxX: points[0].x + radius(points[0]),
      minZ: points[0].z - radius(points[0]), maxZ: points[0].z + radius(points[0]),
    });
    expect(cells).toEqual([{ label: 'Writing', polygon: [
      { x: minX, z: minZ }, { x: maxX, z: minZ }, { x: maxX, z: maxZ }, { x: minX, z: maxZ },
    ] }]);
  });

  it('has no points, centroids or cells when there are no summaries', () => {
    const base = buildBase([], mapping);
    expect(base).toMatchObject({ points: [], centroids: [], cells: [] });
    expect(base.bounds.minX).toBeLessThan(base.bounds.maxX);
  });

  it('uses the existing errors for an invalid impact or an unknown switch value', () => {
    expect(() => buildBase([session('bad-impact', 'Writing', 6)], mapping))
      .toThrow('impact must be an integer from 1 to 5, got 6');
    expect(() => buildBase(summaries, mapping, 'spiral')).toThrow(/unknown layout/);
    expect(() => buildBase(summaries, mapping, 'force', 'spiral')).toThrow(/unknown containment/);
  });
});
