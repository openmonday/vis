import { describe, expect, it } from 'vitest';
import { dealByRank, partition } from '../../../../../src/client/layers/base/town/regions.js';

// A 10 by 10 grid of places, 1 apart, round the origin.
const grid = Array.from({ length: 100 }, (_, k) => ({ key: `p${String(k).padStart(3, '0')}`, at: [(k % 10) - 4.5, Math.floor(k / 10) - 4.5], size: 1 }));

describe('partition', () => {
  const groups = [{ label: 'Big', count: 40 }, { label: 'A', count: 20 }, { label: 'B', count: 20 }, { label: 'C', count: 20 }];
  const parts = partition(grid, groups, [0, 0]);

  it('gives each theme exactly its count of places, each place once', () => {
    expect(groups.map(({ label }) => parts.get(label).length)).toEqual([40, 20, 20, 20]);
    expect(new Set([...parts.values()].flat()).size).toBe(100);
  });

  it('keeps each region in one piece: hardly a place without a neighbour of its own region', () => {
    const owner = new Map([...parts].flatMap(([label, list]) => list.map((p) => [p.at.join(','), label])));
    const alone = [...owner].filter(([at, label]) => {
      const [x, z] = at.split(',').map(Number);
      return ![[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => owner.get(`${x + dx},${z + dz}`) === label);
    });
    expect(alone.length).toBeLessThanOrEqual(2);
  });

  it('puts the heaviest theme at the centre', () => {
    const middle = (list) => Math.hypot(list.reduce((s, p) => s + p.at[0], 0) / list.length, list.reduce((s, p) => s + p.at[1], 0) / list.length);
    for (const label of ['A', 'B', 'C']) expect(middle(parts.get('Big'))).toBeLessThan(middle(parts.get(label)));
  });
});

describe('dealByRank', () => {
  it('gives the first item the largest place near the middle, the last a small place at the edge', () => {
    const places = [
      { key: 'edge-small', at: [5, 0], size: 1 },
      { key: 'mid-large', at: [0, 0], size: 4 },
      { key: 'mid-small', at: [0.5, 0], size: 1 },
      { key: 'edge-large', at: [-5, 0], size: 4 },
    ];
    const got = dealByRank([{ id: 'first' }, { id: 'second' }, { id: 'third' }, { id: 'last' }], places);
    expect(got.get('first').key).toBe('mid-large');
    expect(got.get('last').key).toBe('edge-small');
  });
});
