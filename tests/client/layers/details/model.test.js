import { describe, expect, it } from 'vitest';
import { buildDetails, routeAt } from '../../../../src/client/layers/details/model.js';
import { seededRandom } from '../../../../src/client/world/hash.js';

describe('buildDetails', () => {
  const town = {
    routes: [
      { kind: 'ped', p: [[0, 0], [10, 0], [10, 10]] },
      { kind: 'car', p: [[0, 5], [20, 5]] },
      { kind: 'tram', p: [[0, 0], [1, 1]] },
    ],
    boats: [{ x: 0, z: 0, a: 10, l: 1.2 }],
  };
  const details = buildDetails(town, seededRandom(3));

  it('sends people along the walking routes and cars along the driving ones, there and back', () => {
    const kinds = new Set(details.movers.map(({ kind }) => kind));
    expect(kinds).toEqual(new Set(['person', 'car']));
    for (const { path } of details.movers) {
      expect(path.route.points[0]).toEqual(path.route.points.at(-1));
      expect(path.route.length).toBeGreaterThan(0);
    }
  });

  it('keeps the town\'s boats', () => {
    expect(details.boats).toHaveLength(1);
  });
});

describe('routeAt', () => {
  const route = { points: [{ x: 0, z: 0 }, { x: 2, z: 0 }, { x: 0, z: 0 }], cum: [0, 2, 4], length: 4 };
  it('reads the pose along a loop, wrapping round', () => {
    expect(routeAt(route, 1)).toMatchObject({ x: 1, z: 0, heading: 0 });
    expect(routeAt(route, 5)).toMatchObject({ x: 1, z: 0 });
    expect(routeAt(route, 3).heading).toBeCloseTo(Math.PI);
  });
});
