import { describe, expect, it } from 'vitest';
import { townOutline } from '../../../../../src/client/layers/base/town/outline.js';

const area = (ring) => Math.abs(ring.reduce((s, p, i) => s + p[0] * ring[(i + 1) % ring.length][1] - ring[(i + 1) % ring.length][0] * p[1], 0)) / 2;
// A building in the world: a local ring turned by `turn` and moved to c, with its box.
function building(local, turn, c, L, W) {
  const [ux, uz] = [Math.cos(turn), Math.sin(turn)];
  const ring = local.map(([a, b]) => [c[0] + a * ux - b * uz, c[1] + a * uz + b * ux]);
  return { c, ax: [ux, uz], L, W, ring: [...ring, ring[0]] };
}

describe('townOutline', () => {
  it('draws a box-shaped building as its box, under a pitched roof', () => {
    const b = building([[-1, -0.5], [1, -0.5], [1, 0.5], [-1, 0.5]], 0.4, [3, 2], 2, 1);
    const { ring, form } = townOutline(b);
    expect(form).toBe('rect');
    expect(area(ring)).toBeCloseTo(2, 5);
  });

  it('snaps an L that runs square to its box, keeping its own ground, for a roof per wing', () => {
    const L = [[-1, -1], [1, -1], [1.02, 0], [0, 0.01], [0, 1], [-1, 1]];
    const { ring, form } = townOutline(building(L, -0.3, [0, 0], 2, 2));
    expect(form).toBe('wings');
    expect(ring).toHaveLength(6);
    expect(area(ring)).toBeGreaterThan(2.8);
    expect(area(ring)).toBeLessThan(3.2);
    // every wall runs along x or y
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % ring.length];
      expect(Math.min(Math.abs(p[0] - q[0]), Math.abs(p[1] - q[1]))).toBeLessThan(1e-9);
    });
  });

  it('keeps a slanted outline as it is, under a flat roof, never larger than the real ground', () => {
    const wedge = [[-1, -1], [1, -1], [0.2, 1], [-1, 1]];
    const { ring, form } = townOutline(building(wedge, 1.1, [5, 5], 2, 2));
    expect(form).toBe('flat');
    expect(area(ring)).toBeCloseTo(area(wedge), 5);
  });

  it('drops points that only wobble the walls', () => {
    const wobbly = [[-1, -0.5], [0, -0.52], [1, -0.5], [1, 0.5], [0.3, 0.49], [-0.4, 0.51], [-1, 0.5]];
    const { ring } = townOutline(building(wobbly, 0, [0, 0], 2, 1.03));
    expect(ring).toHaveLength(4);
  });
});
