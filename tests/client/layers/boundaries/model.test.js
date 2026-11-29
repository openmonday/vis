import { describe, expect, it } from 'vitest';
import { buildBoundaries } from '../../../../src/client/layers/boundaries/model.js';

const point = (x, z) => ({ x, z });
const polygon = (...pairs) => pairs.map(([x, z]) => point(x, z));
const session = (theme, x, z, id = theme) => ({ id, theme, x, z });
const bounds = { minX: 0, maxX: 30, minZ: 0, maxZ: 20 };
const makeBase = (points) => ({
  points,
  bounds,
  centroids: ['A', 'B', 'C'].map((label, i) => ({ label, ...point(5 + i * 10, 10) })),
  cells: ['A', 'B', 'C'].map((label, i) => ({
    label, polygon: polygon([i * 10, 0], [(i + 1) * 10, 0], [(i + 1) * 10, 20], [i * 10, 20]),
  })),
});

function contains(loop, { x, z }) {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z)) {
      inside = !inside;
    }
  }
  return inside;
}

function area(loop) {
  return loop.reduce((sum, a, i) => {
    const b = loop[(i + 1) % loop.length];
    return sum + a.x * b.z - a.z * b.x;
  }, 0) / 2;
}

function follows(loop, path) {
  return loop.some((_, i) => path.every((p, j) => p === loop[(i + j) % loop.length]));
}

function expectPartition(result, points, neighbors = [['A', 'B'], ['B', 'C']]) {
  expect(result.edges.map(({ labels }) => labels)).toEqual(neighbors);
  const loops = new Map(result.outlines.map(({ label, polygon }) => [label, polygon]));
  expect([...loops.values()].reduce((sum, loop) => {
    expect(loop[0]).not.toEqual(loop.at(-1));
    expect(area(loop)).toBeGreaterThan(0);
    return sum + area(loop);
  }, 0)).toBeCloseTo(600, 9);
  for (const p of points.filter(({ x }) => x !== null)) {
    expect([...loops].filter(([, loop]) => contains(loop, p)).map(([label]) => label), p.id).toEqual([p.theme]);
  }
  for (const { labels: [a, b], path } of result.edges) {
    expect(follows(loops.get(a), path)).toBe(true);
    expect(follows(loops.get(b), path.toReversed())).toBe(true);
  }
}

describe('buildBoundaries', () => {
  it('builds irregular shared paths and keeps a one-session region around its point', () => {
    const base = makeBase([session('A', 5, 10), session('B', 15, 10), session('C', 25, 10)]);
    const result = buildBoundaries(base);
    expectPartition(result, base.points);
    for (const { path } of result.edges) {
      expect(path.length).toBeGreaterThan(2);
      expect(path.some(({ x }) => x !== path[0].x)).toBe(true);
    }
  });

  it('contains outliers across several cells without introducing neighbors or moving points', () => {
    const base = makeBase([
      session('A', 5, 10), session('B', 15, 10), session('C', 25, 10),
      session('A', 28, 10, 'far-east'), session('C', 2, 10, 'far-west'),
      session('B', 10, 5, 'on-the-seam'), session('C', null, null, 'unplaced'),
    ]);
    const snapshot = structuredClone(base);
    const result = buildBoundaries(base);
    expectPartition(result, base.points);
    expect(base).toEqual(snapshot);
    expect(buildBoundaries(base)).toEqual(result);
  });

  it('is deterministic and responds to a placement change with the same base cells', () => {
    const base = makeBase([session('A', 5, 10), session('B', 15, 10), session('C', 25, 10)]);
    const result = buildBoundaries(base);
    expect(buildBoundaries(makeBase(base.points.toReversed()))).toEqual(result);
    const moved = makeBase([session('A', 9.9, 10), ...base.points.slice(1)]);
    expect(buildBoundaries(moved).outlines).not.toEqual(result.outlines);
    expectPartition(buildBoundaries(moved), moved.points);
  });

  it('joins a subdivided shared edge into one path, including slightly different base vertices', () => {
    const base = makeBase([session('A', 5, 10), session('B', 15, 10), session('C', 25, 10)]);
    base.cells[0].polygon.splice(2, 0, point(10, 7));
    base.cells[1].polygon = polygon([10 + 1e-12, 0], [20, 0], [20, 20], [10 + 1e-12, 20]);
    expectPartition(buildBoundaries(base), base.points);
  });

  it('reports coincident different-theme sessions and assigns a single owner', () => {
    const base = makeBase([session('A', 15, 10), session('B', 15, 10), session('C', 25, 10)]);
    const result = buildBoundaries(base);
    expect(result.conflicts).toEqual([{ x: 15, z: 10, owner: 'B', themes: ['A', 'B'], ids: ['A', 'B'] }]);
    expectPartition(result, base.points.slice(1));
  });

  it('keeps the frame closed for a single theme and has no seams in an empty world', () => {
    const frame = polygon([0, 0], [30, 0], [30, 20], [0, 20]);
    const base = makeBase([session('A', 5, 10)]);
    base.cells = [{ label: 'A', polygon: frame }];
    base.centroids = base.centroids.slice(0, 1);
    expect(buildBoundaries(base)).toEqual({ outlines: [{ label: 'A', polygon: frame }], edges: [], conflicts: [] });
    expect(buildBoundaries({ points: [], centroids: [], cells: [], bounds: null }))
      .toEqual({ outlines: [], edges: [], conflicts: [] });
  });
});
