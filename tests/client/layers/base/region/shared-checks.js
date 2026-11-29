// The hard checks every arrangement method must pass (spec scenarios 1, 2, 3 and 6). Each methods/*.test.js calls
// hardChecks with its method name. Inline data only.
import { describe, expect, it } from 'vitest';
import { arrangeRegions, regionRadius } from '../../../../../src/client/layers/base/region/index.js';

export const FIXTURE = [
  { label: 'Writing', count: 2, area: 4 },
  { label: 'Tooling', count: 5, area: 11 },
  { label: 'Orchard', count: 1, area: 0.9 },
  { label: 'Browser', count: 9, area: 25 },
  { label: 'Planning', count: 3, area: 6 },
  { label: 'Data', count: 1, area: 1.5 },
];

const EPS = 1e-9;

// Every pair of region circles keeps its distance: centre distance is at least the sum of the two radii.
function expectNoOverlap(regions, centres) {
  for (let i = 0; i < regions.length; i++) {
    for (let j = i + 1; j < regions.length; j++) {
      const a = regions[i];
      const b = regions[j];
      const p = centres.get(a.label);
      const q = centres.get(b.label);
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      const sum = regionRadius(a.area) + regionRadius(b.area);
      expect(d, `${a.label} and ${b.label}`).toBeGreaterThanOrEqual(sum - EPS);
    }
  }
}

export function hardChecks(method) {
  describe(`${method}: hard checks`, () => {
    it('gives no overlap between regions (scenario 1)', () => {
      expectNoOverlap(FIXTURE, arrangeRegions(FIXTURE, method));
    });

    it('gives the same positions on every run (scenario 2)', () => {
      const first = [...arrangeRegions(FIXTURE, method)];
      const second = [...arrangeRegions(FIXTURE, method)];
      expect(second).toEqual(first);
    });

    it('gives the same positions whatever order the regions are listed in (scenario 3)', () => {
      const forward = [...arrangeRegions(FIXTURE, method)];
      const reversed = [...arrangeRegions([...FIXTURE].reverse(), method)];
      expect(reversed).toEqual(forward);
    });

    it('gives a position for every region, including one-session regions (scenario 6)', () => {
      const centres = arrangeRegions(FIXTURE, method);
      expect(centres.size).toBe(FIXTURE.length);
      for (const r of FIXTURE) {
        const p = centres.get(r.label);
        expect(Number.isFinite(p.x) && Number.isFinite(p.z), r.label).toBe(true);
      }
    });

    it('places a single region', () => {
      const centres = arrangeRegions([{ label: 'Solo', count: 1, area: 1 }], method);
      expect(centres.get('Solo')).toBeDefined();
    });
  });
}
