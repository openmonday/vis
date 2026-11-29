import { describe, expect, it } from 'vitest';
import { SPACING } from '../../../../../src/client/layers/base/placement/line.js';
import { arrangeRegions, REGION_GAP } from '../../../../../src/client/layers/base/region/line.js';

describe('arrangeRegions', () => {
  it('puts every region on one line, ordered by label, whatever the input order', () => {
    const centres = arrangeRegions([{ label: 'Writing', count: 2 }, { label: 'Data', count: 5 }, { label: 'Browser', count: 1 }]);
    const labels = ['Browser', 'Data', 'Writing'];
    for (const label of labels) expect(centres.get(label).z).toBe(0);
    const xs = labels.map((l) => centres.get(l).x);
    expect(xs[0]).toBeLessThan(xs[1]);
    expect(xs[1]).toBeLessThan(xs[2]);
  });

  it('centres the whole line on x = 0', () => {
    const centres = arrangeRegions([{ label: 'A', count: 3 }, { label: 'B', count: 7 }]);
    const left = centres.get('A').x - ((3 - 1) * SPACING) / 2;
    const right = centres.get('B').x + ((7 - 1) * SPACING) / 2;
    expect(left + right).toBeCloseTo(0);
  });

  it('keeps regions apart by the region gap', () => {
    const centres = arrangeRegions([{ label: 'A', count: 4 }, { label: 'B', count: 2 }]);
    const aRight = centres.get('A').x + ((4 - 1) * SPACING) / 2;
    const bLeft = centres.get('B').x - ((2 - 1) * SPACING) / 2;
    expect(bLeft - aRight).toBeCloseTo(REGION_GAP);
  });
});
