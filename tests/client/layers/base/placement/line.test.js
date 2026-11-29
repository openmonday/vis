import { describe, expect, it } from 'vitest';
import { HEIGHT_MAX } from '../../../../../src/client/world/object-details.js';
import { SPACING, placeInRegion } from '../../../../../src/client/layers/base/placement/line.js';
import { buildingParams, treeParams } from '../../../../../src/client/world/size.js';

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
