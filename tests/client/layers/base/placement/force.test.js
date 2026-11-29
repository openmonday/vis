import { describe, expect, it } from 'vitest';
import { forceLayout } from '../../../../../src/client/layers/base/placement/force.js';
import { place, radiusOf } from '../../../../../src/client/layers/base/placement/shared.js';

const regions = new Map([['Writing', { x: 0, z: 0, radius: 7 }]]);

describe('forceLayout (B)', () => {
  it('settles a lone session at the region centre', () => {
    const sessions = [{ id: 'solo', theme: 'Writing' }];
    const fp = new Map([['solo', { w: 1, d: 1 }]]);
    const { positions } = place(sessions, regions, fp, forceLayout);
    const p = positions.get('solo');
    expect(p.x).toBeCloseTo(0, 1);
    expect(p.z).toBeCloseTo(0, 1);
  });

  it('pushes apart Objects that start on the same spiral point', () => {
    const sessions = [{ id: 'p', theme: 'Writing' }, { id: 'q', theme: 'Writing' }];
    const fp = new Map([['p', { w: 2, d: 2 }], ['q', { w: 2, d: 2 }]]);
    const { positions, problems } = place(sessions, regions, fp, forceLayout);
    expect(problems).toEqual([]);
    const gap = Math.hypot(positions.get('p').x - positions.get('q').x, positions.get('p').z - positions.get('q').z);
    expect(gap).toBeGreaterThanOrEqual(radiusOf({ w: 2, d: 2 }) * 2 - 1e-9);
  });

  it('reports a footprint larger than its region without moving the others', () => {
    const sessions = [{ id: 'big', theme: 'Writing' }, { id: 'ok', theme: 'Writing' }];
    const fp = new Map([['big', { w: 40, d: 40 }], ['ok', { w: 1, d: 1 }]]);
    const { positions, problems } = place(sessions, regions, fp, forceLayout);
    expect(problems).toEqual([{ id: 'big', problem: 'footprint does not fit in its region' }]);
    expect(positions.has('ok')).toBe(true);
  });
});
