import { describe, expect, it } from 'vitest';
import { arrangeRegions } from '../../../../../src/client/layers/base/region/index.js';
import { FIXTURE, hardChecks } from './shared-checks.js';

hardChecks('force');

describe('force: centring', () => {
  it('keeps the cluster around the origin, not drifting off', () => {
    const centres = arrangeRegions(FIXTURE, 'force');
    let sx = 0;
    let sz = 0;
    for (const p of centres.values()) { sx += p.x; sz += p.z; }
    expect(Math.hypot(sx, sz) / FIXTURE.length).toBeLessThan(3);
  });
});
