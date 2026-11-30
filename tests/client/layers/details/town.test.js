import { describe, expect, it } from 'vitest';
import { buildTownDetails } from '../../../../src/client/layers/details/town.js';
import { seededRandom } from '../../../../src/client/world/hash.js';

describe('buildTownDetails', () => {
  const town = {
    routes: [
      { kind: 'ped', p: [[0, 0], [10, 0], [10, 10]] },
      { kind: 'car', p: [[0, 5], [20, 5]] },
      { kind: 'tram', p: [[0, 0], [1, 1]] },
    ],
    boats: [{ x: 0, z: 0, a: 10, l: 1.2 }],
  };
  const details = buildTownDetails(town, seededRandom(3));

  it('sends people along the walking routes and cars along the driving ones, there and back', () => {
    const kinds = new Set(details.movers.map(({ kind }) => kind));
    expect(kinds).toEqual(new Set(['person', 'car']));
    for (const { path } of details.movers) {
      expect(path.route.points[0]).toEqual(path.route.points.at(-1));
      expect(path.route.length).toBeGreaterThan(0);
    }
  });

  it('keeps the town\'s boats, and no plantings: every tree of the town holds a session', () => {
    expect(details.plantings).toEqual([]);
    expect(details.boats).toHaveLength(1);
  });
});
