import { describe, expect, it } from 'vitest';
import { distance, fitsRegion, overlaps, place, radiusOf } from '../../../../../src/client/layers/base/placement/shared.js';
import { latticeGrid } from '../../../../../src/client/layers/base/placement/lot-grid.js';
import { forceLayout } from '../../../../../src/client/layers/base/placement/force.js';
import { rejectionSampling } from '../../../../../src/client/layers/base/placement/rejection.js';

const ALGORITHMS = [['lot-grid (A)', latticeGrid], ['force (B)', forceLayout], ['rejection (C)', rejectionSampling]];

// Inline data: three themes, each with a region circle; footprints of mixed size.
const regions = new Map([
  ['Writing', { x: -10, z: 0, radius: 6 }],
  ['Data', { x: 0, z: 0, radius: 8 }],
  ['Browser', { x: 12, z: 3, radius: 5 }],
]);
const sessions = [
  { id: 'w-1', theme: 'Writing' }, { id: 'w-2', theme: 'Writing' }, { id: 'w-3', theme: 'Writing' },
  { id: 'd-1', theme: 'Data' }, { id: 'd-2', theme: 'Data' }, { id: 'd-3', theme: 'Data' },
  { id: 'd-4', theme: 'Data' }, { id: 'd-5', theme: 'Data' },
  { id: 'b-1', theme: 'Browser' }, { id: 'b-2', theme: 'Browser' },
];
const footprints = new Map(sessions.map((s, i) => [s.id, { w: 1 + (i % 3) * 0.4, d: 1 + (i % 2) * 0.5 }]));

const reversed = [...sessions].reverse();

describe.each(ALGORITHMS)('%s: shared checks', (_name, algorithm) => {
  const run = (input = sessions) => place(input, regions, footprints, algorithm);

  it('places every session inside its own theme region (scenario 1)', () => {
    const { positions, problems } = run();
    expect(problems).toEqual([]);
    expect(positions.size).toBe(sessions.length);
    for (const s of sessions) {
      expect(fitsRegion(positions.get(s.id), radiusOf(footprints.get(s.id)), regions.get(s.theme))).toBe(true);
    }
  });

  it('keeps every pair of Objects apart (scenario 2)', () => {
    const { positions } = run();
    const ids = [...positions.keys()];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const p = positions.get(ids[i]);
        const q = positions.get(ids[j]);
        expect(overlaps(p, radiusOf(footprints.get(ids[i])), q, radiusOf(footprints.get(ids[j])))).toBe(false);
      }
    }
  });

  it('gives the same positions on every run (scenario 3)', () => {
    expect(run()).toEqual(run());
  });

  it('gives the same positions whatever order the sessions are listed in (scenario 3)', () => {
    expect(run(reversed)).toEqual(run());
  });

  it('reports a session whose footprint does not fit its region and does not overfill it (scenario 6)', () => {
    const big = new Map(footprints);
    big.set('b-1', { w: 20, d: 20 });
    const { positions, problems } = place(sessions, regions, big, algorithm);
    expect(positions.has('b-1')).toBe(false);
    expect(problems).toContainEqual({ id: 'b-1', problem: 'footprint does not fit in its region' });
    expect(positions.size).toBe(sessions.length - 1);
  });

  it('reports sessions that do not fit a full region, and keeps the rest apart (scenario 6)', () => {
    const tiny = new Map([['Writing', { x: 0, z: 0, radius: 2.2 }]]);
    const many = Array.from({ length: 12 }, (_, i) => ({ id: `t-${i}`, theme: 'Writing' }));
    const fp = new Map(many.map((s) => [s.id, { w: 1.5, d: 1.5 }]));
    const { positions, problems } = place(many, tiny, fp, algorithm);
    expect(problems.length).toBeGreaterThan(0);
    expect(positions.size + problems.length).toBe(many.length);
    const ids = [...positions.keys()];
    for (const id of ids) expect(fitsRegion(positions.get(id), radiusOf(fp.get(id)), tiny.get('Writing'))).toBe(true);
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        expect(distance(positions.get(ids[i]), positions.get(ids[j]))).toBeGreaterThanOrEqual(
          radiusOf(fp.get(ids[i])) + radiusOf(fp.get(ids[j])) - 1e-9,
        );
      }
    }
  });
});

describe('place', () => {
  it('reports a session whose theme has no region, and places the rest', () => {
    const input = [...sessions, { id: 'x-1', theme: 'Unknown' }];
    const fp = new Map([...footprints, ['x-1', { w: 1, d: 1 }]]);
    const { positions, problems } = place(input, regions, fp, latticeGrid);
    expect(positions.has('x-1')).toBe(false);
    expect(problems).toContainEqual({ id: 'x-1', problem: 'theme "Unknown" has no region' });
    expect(positions.size).toBe(sessions.length);
  });

  it('throws on a duplicate session ID', () => {
    const dup = [{ id: 'a', theme: 'Data' }, { id: 'a', theme: 'Data' }];
    expect(() => place(dup, regions, new Map([['a', { w: 1, d: 1 }]]), latticeGrid)).toThrow(/duplicate/);
  });

  it('throws when a session has no footprint', () => {
    expect(() => place([{ id: 'a', theme: 'Data' }], regions, new Map(), latticeGrid)).toThrow(/footprint/);
  });

  it('throws when a region has no positive radius', () => {
    const bad = new Map([['Data', { x: 0, z: 0, radius: 0 }]]);
    expect(() => place([{ id: 'a', theme: 'Data' }], bad, new Map([['a', { w: 1, d: 1 }]]), latticeGrid)).toThrow(/radius/);
  });

  it('throws when the algorithm is not a function', () => {
    expect(() => place([], regions, new Map(), 'lot-grid')).toThrow(/algorithm/);
  });

  it('returns no positions and no problems for no sessions', () => {
    const { positions, problems } = place([], regions, new Map(), latticeGrid);
    expect(positions.size).toBe(0);
    expect(problems).toEqual([]);
  });
});
