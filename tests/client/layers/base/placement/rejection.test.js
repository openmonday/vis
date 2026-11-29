import { describe, expect, it } from 'vitest';
import { rejectionSampling, ATTEMPTS } from '../../../../../src/client/layers/base/placement/rejection.js';
import { place, radiusOf } from '../../../../../src/client/layers/base/placement/shared.js';

describe('rejectionSampling (C)', () => {
  it('draws candidates inside the region disc, so a lone session fits its region', () => {
    const regions = new Map([['Data', { x: -4, z: 5, radius: 3 }]]);
    const sessions = [{ id: 'only', theme: 'Data' }];
    const fp = new Map([['only', { w: 2, d: 2 }]]);
    const { positions, problems } = place(sessions, regions, fp, rejectionSampling);
    expect(problems).toEqual([]);
    const p = positions.get('only');
    expect(Math.hypot(p.x + 4, p.z - 5)).toBeLessThanOrEqual(3 - radiusOf({ w: 2, d: 2 }) + 1e-9);
  });

  it('gives a session the same spot on every run, because its draws come from its own seed', () => {
    const regions = new Map([['Data', { x: 0, z: 0, radius: 6 }]]);
    const sessions = [{ id: 'a', theme: 'Data' }, { id: 'b', theme: 'Data' }];
    const fp = new Map([['a', { w: 1, d: 1 }], ['b', { w: 1, d: 1 }]]);
    expect(rejectionSampling(sessions, regions, fp).positions)
      .toEqual(rejectionSampling(sessions, regions, fp).positions);
  });

  it(`reports a session that finds no free spot in ${ATTEMPTS} draws`, () => {
    // A region only one Object of radius r can fill: the second candidate almost always overlaps the first.
    const r = Math.SQRT1_2; // footprint 1 x 1
    const regions = new Map([['Data', { x: 0, z: 0, radius: 2 * r }]]);
    const sessions = [{ id: 'first', theme: 'Data' }, { id: 'second', theme: 'Data' }];
    const fp = new Map([['first', { w: 1, d: 1 }], ['second', { w: 1, d: 1 }]]);
    const { positions, problems } = place(sessions, regions, fp, rejectionSampling);
    expect(positions.size).toBe(1);
    expect(problems).toEqual([{ id: 'second', problem: `no free spot found in ${ATTEMPTS} draws` }]);
  });
});
