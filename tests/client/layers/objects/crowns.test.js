import { describe, expect, it } from 'vitest';
import { FULL_SPRAYS, CROWN_BUDGET, MIN_SPRAYS, crownsFor } from '../../../../src/client/layers/objects/crowns.js';

describe('crownsFor (the crown budget)', () => {
  it('gives every crown the full spray count up to the budget', () => {
    for (const n of [0, 1, 50, CROWN_BUDGET]) expect(crownsFor(n)).toEqual({ count: FULL_SPRAYS, scale: 1 });
  });

  it('gives fewer sprays in proportion past the budget, scaled up to keep the same leaf area', () => {
    const c = crownsFor(2 * CROWN_BUDGET);
    expect(c.count).toBe(Math.round(FULL_SPRAYS / 2));
    expect(c.count * c.scale * c.scale).toBeCloseTo(FULL_SPRAYS, 0);
  });

  it('keeps at least the minimum number of sprays however many trees there are', () => {
    expect(crownsFor(300).count).toBe(16);
    expect(crownsFor(100000).count).toBe(MIN_SPRAYS);
    expect(crownsFor(100000).scale).toBeCloseTo(Math.sqrt(FULL_SPRAYS / MIN_SPRAYS));
  });

  it('is a pure function of the tree count', () => {
    expect(crownsFor(300)).toEqual(crownsFor(300));
  });
});
