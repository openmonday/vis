import { describe, expect, it } from 'vitest';
import { arrangeRegions } from '../../../../../src/client/layers/base/region/index.js';
import { FIXTURE, hardChecks } from './shared-checks.js';

hardChecks('hash-slots');

describe('hash-slots: grid', () => {
  it('puts every region on a slot of one grid, with no two on the same slot', () => {
    const centres = arrangeRegions(FIXTURE, 'hash-slots');
    const keys = new Set([...centres.values()].map((p) => `${p.x.toFixed(6)},${p.z.toFixed(6)}`));
    expect(keys.size).toBe(FIXTURE.length);
    const xs = new Set([...centres.values()].map((p) => p.x.toFixed(6)));
    const zs = new Set([...centres.values()].map((p) => p.z.toFixed(6)));
    expect(xs.size * zs.size).toBeGreaterThanOrEqual(FIXTURE.length);
  });
});
