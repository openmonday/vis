import { describe, expect, it } from 'vitest';
import {
  checkContainment, CONTAINMENT_NAMES, containmentBounds, containmentShapes, DEFAULT_CONTAINMENT,
} from '../../../../src/client/layers/base/containment.js';

const members = [
  { x: -2, z: 1, r: 0.5 },
  { x: 1, z: -1, r: 1.5 },
  { x: 3, z: 2, r: 0.25 },
];
const centroid = { x: 0, z: 0 };

describe('the region shape switch', () => {
  it('lists the shapes, with the region circle as the default', () => {
    expect(CONTAINMENT_NAMES).toEqual(['circle', 'box']);
    expect(DEFAULT_CONTAINMENT).toBe('circle');
  });

  it('throws on an unknown shape name, and names the choices', () => {
    expect(() => checkContainment('ellipse')).toThrow(/unknown containment "ellipse"/);
    expect(() => containmentBounds({ x: 0, z: 0, radius: 1, box: {} }, 'ellipse')).toThrow(/unknown containment/);
  });
});

describe('containmentShapes', () => {
  const { radius, box } = containmentShapes(centroid, members);

  it('gives the circle that holds every member footprint', () => {
    for (const { x, z, r } of members) {
      expect(Math.hypot(x - centroid.x, z - centroid.z) + r).toBeLessThanOrEqual(radius + 1e-9);
    }
    // The farthest member edge sets the radius.
    expect(radius).toBeCloseTo(Math.hypot(3, 2) + 0.25);
  });

  it('gives the extent of the members plus their radii', () => {
    expect(box).toEqual({ minX: -2.5, maxX: 3.25, minZ: -2.5, maxZ: 2.25 });
  });
});

describe('containmentBounds', () => {
  const centroidWithShapes = { x: 1, z: -2, ...containmentShapes({ x: 1, z: -2 }, members) };

  it('turns the circle into its square extent and keeps the box as it is', () => {
    expect(containmentBounds(centroidWithShapes, 'circle')).toEqual({
      minX: 1 - centroidWithShapes.radius, maxX: 1 + centroidWithShapes.radius,
      minZ: -2 - centroidWithShapes.radius, maxZ: -2 + centroidWithShapes.radius,
    });
    expect(containmentBounds(centroidWithShapes, 'box')).toEqual(centroidWithShapes.box);
  });
});
