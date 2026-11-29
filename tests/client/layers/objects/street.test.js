import { describe, expect, it } from 'vitest';
import { ROAD_REACH, nearestRoad, streetOf } from '../../../../src/client/layers/objects/street.js';

const road = { labels: ['a', 'b'], path: [{ x: -5, z: 0 }, { x: 5, z: 0 }] };

describe('nearestRoad', () => {
  it('finds the closest point on the closest road, and the heading of its segment', () => {
    const found = nearestRoad({ x: 1, z: 2 }, [road]);
    expect(found.distance).toBeCloseTo(2);
    expect(found.toward).toEqual({ x: 1, z: 0 });
    expect(found.heading).toBeCloseTo(0);
  });

  it('returns null without roads', () => {
    expect(nearestRoad({ x: 0, z: 0 }, [])).toBeNull();
  });
});

describe('streetOf', () => {
  it('turns a building along a road that runs past its front', () => {
    const fact = streetOf({ x: 0, z: 0.4 }, 0.3, [road]);
    expect(fact.street).toBe(true);
    expect(fact.turn).toBeCloseTo(0);
    expect(fact.toRoad.x).toBeCloseTo(0);
    expect(fact.toRoad.z).toBeCloseTo(-1);
  });

  it('leaves a building off the street when the road is out of reach', () => {
    const far = { x: 0, z: 0.3 + ROAD_REACH + 0.5 };
    expect(streetOf(far, 0.3, [road])).toEqual({ street: false, turn: 0, toRoad: null });
  });
});
