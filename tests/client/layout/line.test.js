import { describe, expect, it } from 'vitest';
import { HEIGHT_MAX } from '../../../src/client/object/details.js';
import { buildingParams, treeParams } from '../../../src/client/object/forms.js';
import { arrangeRegions, placeInRegion, REGION_GAP, SPACING } from '../../../src/client/layout/line.js';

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

describe('placeInRegion', () => {
  const sessions = [
    { id: 'c', date: '2026-01-03' },
    { id: 'b', date: '2026-01-01' },
    { id: 'a', date: '2026-01-03' },
    { id: 'd', date: '2026-01-02' },
  ];

  it('orders Objects by date, then by ID, on one line', () => {
    const positions = placeInRegion(sessions, { x: 0, z: 0 });
    const ordered = [...positions].sort((p, q) => p[1].x - q[1].x).map(([id]) => id);
    expect(ordered).toEqual(['b', 'd', 'a', 'c']);
    for (const { z } of positions.values()) expect(z).toBe(0);
  });

  it('spaces Objects by SPACING and centres them on the region', () => {
    const positions = [...placeInRegion(sessions, { x: 5, z: 1 }).values()];
    const xs = positions.map((p) => p.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeCloseTo(SPACING);
    expect((xs[0] + xs[xs.length - 1]) / 2).toBeCloseTo(5);
    for (const p of positions) expect(p.z).toBe(1);
  });

  it('spaces Objects wider than the widest Object, so they do not overlap', () => {
    // The widest Object: the largest tree or building at the top of the height range, at the largest scale and
    // width ratio, turned by the largest spin (variantFor: scale up to 1.08, widthRatio up to 1.10, spin up to 0.15 rad).
    const height = HEIGHT_MAX * 1.08;
    const widthRatio = 1.1;
    const tree = treeParams(height, { widthRatio, tiers: 5 }).w;
    const b = buildingParams(height, { widthRatio });
    const buildingReach = b.w * Math.cos(0.15) + b.d * Math.sin(0.15);
    expect(SPACING).toBeGreaterThan(Math.max(tree, buildingReach));
  });
});
