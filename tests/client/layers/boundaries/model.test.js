import { describe, expect, it } from 'vitest';
import { buildBoundaries } from '../../../../src/client/layers/boundaries/model.js';

// The boundaries layer draws one lot per block the base layer plans, and one street in each corridor between two
// blocks that face each other. Blocks are rectangles on the ground plane.
const block = (label, minX, maxX, minZ, maxZ) => ({ label, minX, maxX, minZ, maxZ });
const bounds = { minX: -20, maxX: 20, minZ: -20, maxZ: 20 };
const plate = (blocks, points = []) => ({ points, blocks, bounds });

function contains(loop, { x, z }) {
  let inside = false;
  for (let i = 0, j = loop.length - 1; i < loop.length; j = i++) {
    const a = loop[i], b = loop[j];
    if ((a.z > z) !== (b.z > z) && x < a.x + (b.x - a.x) * (z - a.z) / (b.z - a.z)) inside = !inside;
  }
  return inside;
}

describe('buildBoundaries', () => {
  it('returns nothing for a plate with no blocks', () => {
    expect(buildBoundaries(plate([]))).toEqual({ outlines: [], edges: [] });
  });

  it('draws one closed lot per block that covers the block', () => {
    const blocks = [block('A', -1, 1, -1, 1), block('B', 5, 7, -1, 1)];
    const { outlines } = buildBoundaries(plate(blocks));
    expect(outlines.map(({ label }) => label)).toEqual(['A', 'B']);
    for (const { label, polygon } of outlines) {
      const b = blocks.find((item) => item.label === label);
      expect(polygon.length).toBeGreaterThan(4);
      expect(contains(polygon, { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 })).toBe(true);
      expect(contains(polygon, { x: b.maxX + 0.2, z: (b.minZ + b.maxZ) / 2 })).toBe(true);
    }
  });

  it('puts a street in the corridor between two facing blocks, labelled with both themes', () => {
    // Gap 2.2 between the blocks: inside the street range.
    const { edges } = buildBoundaries(plate([block('B', 2.2, 6, -2, 2), block('A', -2, 0, -2, 2)]));
    expect(edges).toHaveLength(1);
    expect(edges[0].labels).toEqual(['A', 'B']);
    for (const { x } of edges[0].path) expect(x).toBeCloseTo(1.1, 6);
  });

  it('draws no street for a gap that is too narrow (a party wall) or too wide (open ground)', () => {
    expect(buildBoundaries(plate([block('A', -2, 0, -2, 2), block('B', 0.3, 4, -2, 2)])).edges).toEqual([]);
    expect(buildBoundaries(plate([block('A', -2, 0, -2, 2), block('B', 8, 12, -2, 2)])).edges).toEqual([]);
  });

  it('is deterministic for the same blocks', () => {
    const blocks = [block('A', -2, 0, -2, 2), block('B', 2.2, 6, -2, 2), block('C', -2, 6, 4.2, 8)];
    expect(buildBoundaries(plate(blocks))).toEqual(buildBoundaries(plate(blocks)));
  });

  it('never moves a session out of its own lot', () => {
    const blocks = [block('A', -2, 0, -2, 2), block('B', 2.2, 6, -2, 2)];
    const points = [{ id: 'a', theme: 'A', x: -1, z: 0 }, { id: 'b', theme: 'B', x: 4, z: 0 }];
    const { outlines } = buildBoundaries(plate(blocks, points));
    for (const p of points) {
      const owners = outlines.filter(({ polygon }) => contains(polygon, p)).map(({ label }) => label);
      expect(owners).toEqual([p.theme]);
    }
  });
});
