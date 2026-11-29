import { describe, expect, it } from 'vitest';
import { outlineKind, outlineRing } from '../../../src/client/world/outline.js';

const area = (ring) => ring.reduce((s, p, i) => {
  const q = ring[(i + 1) % ring.length];
  return s + p[0] * q[1] - q[0] * p[1];
}, 0) / 2;

describe('outlineKind', () => {
  it('is stable per session and mostly rectangles', () => {
    const kinds = Array.from({ length: 400 }, (_, i) => outlineKind(`o-${i}`));
    expect(kinds).toEqual(Array.from({ length: 400 }, (_, i) => outlineKind(`o-${i}`)));
    const rect = kinds.filter((k) => k === 'rect').length;
    expect(rect / kinds.length).toBeCloseTo(0.5, 1);
    expect(new Set(kinds)).toEqual(new Set(['rect', 'L', 'notch']));
  });
});

describe('outlineRing', () => {
  it.each(['rect', 'L', 'notch'])('gives a counter-clockwise %s ring inside the width and depth', (kind) => {
    for (const seed of [0, 1, 2, 3]) {
      const ring = outlineRing(kind, 1.2, 0.9, seed);
      expect(area(ring)).toBeGreaterThan(0);
      for (const [x, y] of ring) {
        expect(Math.abs(x)).toBeLessThanOrEqual(0.6 + 1e-9);
        expect(Math.abs(y)).toBeLessThanOrEqual(0.45 + 1e-9);
      }
    }
  });

  it('cuts an L and a notch away from the full rectangle, and keeps a rectangle whole', () => {
    expect(area(outlineRing('rect', 1.2, 0.9))).toBeCloseTo(1.2 * 0.9, 9);
    expect(area(outlineRing('L', 1.2, 0.9))).toBeCloseTo(1.2 * 0.9 * 0.75, 9);
    expect(area(outlineRing('notch', 1.2, 0.9))).toBeLessThan(1.2 * 0.9);
  });
});
