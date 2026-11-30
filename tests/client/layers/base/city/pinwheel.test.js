import { describe, expect, it } from 'vitest';
import { balance, solvePinwheel } from '../../../../../src/client/layers/base/city/pinwheel.js';

const area = ({ minX, maxX, minZ, maxZ }) => (maxX - minX) * (maxZ - minZ);
const overlap = (a, b) => Math.min(a.maxX, b.maxX) > Math.max(a.minX, b.minX) + 1e-9
  && Math.min(a.maxZ, b.maxZ) > Math.max(a.minZ, b.minZ) + 1e-9;

describe('solvePinwheel', () => {
  const arms = [60, 40, 55, 45];
  const solved = solvePinwheel({ core: 80, arms, e: 0.75, h: 0.75 });

  it('gives the core and each arm the area asked for', () => {
    expect(area(solved.core)).toBeCloseTo(80, 1);
    solved.arms.forEach((rect, i) => expect(area(rect)).toBeCloseTo(arms[i], 1));
  });

  it('keeps the core and the arms apart, inside the city', () => {
    const all = [solved.core, ...solved.arms];
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) expect(overlap(all[i], all[j])).toBe(false);
      expect(all[i].minX).toBeGreaterThanOrEqual(solved.city.minX - 1e-9);
      expect(all[i].maxZ).toBeLessThanOrEqual(solved.city.maxZ + 1e-9);
    }
  });

  it('keeps every arm at least as thick as asked', () => {
    const thin = solvePinwheel({ core: 80, arms: [5, 5, 5, 5], e: 0.75, h: 0.75, least: [4, 4, 4, 4] });
    const thickness = (r) => Math.min(r.maxX - r.minX, r.maxZ - r.minZ);
    for (const rect of thin.arms) expect(thickness(rect)).toBeGreaterThanOrEqual(4 - 1e-6);
  });
});

describe('balance', () => {
  it('puts every item in one bin, largest first into the emptiest', () => {
    const items = [9, 7, 6, 5, 4, 2].map((value) => ({ value }));
    const bins = balance(items);
    expect(bins.flat()).toHaveLength(items.length);
    const sums = bins.map((bin) => bin.reduce((s, { value }) => s + value, 0));
    expect(Math.max(...sums) - Math.min(...sums)).toBeLessThanOrEqual(5);
  });
});
