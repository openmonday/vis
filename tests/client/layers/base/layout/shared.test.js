import { describe, expect, it } from 'vitest';
import { collide, distance, overlaps, penetration, radiusOf } from '../../../../../src/client/layers/base/layout/shared.js';

const body = (x, z, w, d, turn = 0) => ({ x, z, w, d, turn });

describe('penetration', () => {
  it('finds nothing between rectangles that are apart', () => {
    expect(penetration(body(0, 0, 1, 1), body(3, 0, 1, 1))).toBeNull();
    expect(penetration(body(0, 0, 1, 1), body(0, 3, 1, 1))).toBeNull();
  });

  it('treats rectangles that only touch as apart', () => {
    expect(penetration(body(0, 0, 1, 1), body(1, 0, 1, 1))).toBeNull();
  });

  it('pushes along the shallower side of an overlap', () => {
    // Overlapping by 0.2 in x and 0.8 in z: the shorter way out is along x.
    const hit = penetration(body(0, 0, 1, 1), body(0.8, 0.2, 1, 1));
    expect(hit.depth).toBeCloseTo(0.2);
    expect(Math.abs(hit.ux)).toBeCloseTo(1);
    expect(Math.abs(hit.uz)).toBeCloseTo(0);
    // The direction points from the first body to the second, so pushing each half apart separates them.
    expect(Math.sign(hit.ux)).toBe(1);
  });

  it('gives a coincident pair the x axis to separate along', () => {
    const hit = penetration(body(0, 0, 1, 1), body(0, 0, 1, 1));
    expect([hit.ux, hit.uz]).toEqual([1, 0]);
    expect(hit.depth).toBeCloseTo(1);
  });

  it('sees a turned rectangle as turned: the bounding circles touch but the bodies do not', () => {
    const long = body(0, 0, 3, 0.2, Math.PI / 4);
    const small = body(1.15, 0.6, 0.4, 0.4);
    expect(distance(long, small)).toBeLessThan(radiusOf(long) + radiusOf(small));
    expect(penetration(long, small)).toBeNull();
  });

  it('reports an overlap for a turned rectangle that does cover the other body', () => {
    expect(penetration(body(0, 0, 3, 0.2, Math.PI / 4), body(1.1, 1.1, 0.4, 0.4))).not.toBeNull();
  });
});

describe('overlaps', () => {
  it('is the penetration test as a question', () => {
    expect(overlaps(body(0, 0, 1, 1), body(3, 0, 1, 1))).toBe(false);
    expect(overlaps(body(0, 0, 1, 1), body(0.5, 0, 1, 1))).toBe(true);
  });
});

describe('collide', () => {
  it('separates every overlapping pair in one pass of pushes', () => {
    const nodes = [body(0, 0, 1.4, 1), body(0.3, 0.1, 1.2, 0.8, 0.6), body(0.5, -0.2, 1, 1)];
    let moved = true;
    for (let pass = 0; pass < 500 && moved; pass++) moved = collide(nodes);
    expect(moved).toBe(false);
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) expect(overlaps(nodes[i], nodes[j])).toBe(false);
    }
  });

  it('leaves bodies that are already apart where they are', () => {
    const nodes = [body(0, 0, 1, 1), body(5, 0, 1, 1)];
    expect(collide(nodes)).toBe(false);
    expect(nodes.map(({ x, z }) => [x, z])).toEqual([[0, 0], [5, 0]]);
  });
});
