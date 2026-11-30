import { describe, expect, it } from 'vitest';
import { chooseTown } from '../../../../../src/client/layers/base/town/choose.js';
import { clipLine, clipRing, cropTown } from '../../../../../src/client/layers/base/town/crop.js';

// A town of an n by n grid of buildings, 3 apart, with a ring of trees.
function grid(n, name = `grid${n}`) {
  const buildings = [];
  const start = -1.5 * (n - 1);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) buildings.push({ c: [start + 3 * i, start + 3 * j], ax: [1, 0], L: 1.6, W: 1.2, ring: [] });
  const trees = Array.from({ length: 4 * n }, (_, k) => [start + (k % n) * 3 + 1.5, start + Math.floor(k / n) * 3 + 1.5]);
  return {
    name, half: 1.5 * n + 1, buildings, trees, lawns: [], roads: [], walk: [], paths: [], water: [], sand: [], quay: [],
    quayShade: [], markings: [], centerlines: [], routes: [{ kind: 'ped', p: [[-100, 0], [100, 0]] }], boats: [],
  };
}

describe('clipRing and clipLine', () => {
  const box = { minX: 0, maxX: 2, minZ: 0, maxZ: 2 };
  it('clips a polygon to the window', () => {
    const ring = clipRing([[-1, -1], [1, -1], [1, 1], [-1, 1]], box);
    const xs = ring.map(([x]) => x), zs = ring.map(([, z]) => z);
    expect([Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)]).toEqual([0, 1, 0, 1]);
    expect(clipRing([[5, 5], [6, 5], [6, 6]], box)).toEqual([]);
  });
  it('cuts a line where it leaves the window', () => {
    expect(clipLine([[-1, 1], [3, 1]], box)).toEqual([[[0, 1], [2, 1]]]);
    expect(clipLine([[1, 1], [5, 1], [5, 1.5], [1, 1.5]], box)).toHaveLength(2);
  });
});

describe('cropTown', () => {
  it('keeps the whole buildings inside, moved so the window centre is the origin', () => {
    const town = cropTown(grid(6), { cx: 3, cz: 3, half: 4 });
    expect(town.half).toBe(4);
    expect(town.buildings.every(({ c }) => Math.abs(c[0]) <= 4 && Math.abs(c[1]) <= 4)).toBe(true);
    expect(town.routes[0].p).toEqual([[-4, -3], [4, -3]]);
  });
});

describe('chooseTown', () => {
  const demand = (buildings, trees = 0) => ({
    buildingSessions: buildings, buildingThemes: 2, naturalBuildings: Math.ceil(buildings / 2), treeSessions: trees, treeThemes: trees ? 1 : 0,
  });

  it('never picks a window with more buildings than sessions, nor fewer than themes', () => {
    const choice = chooseTown([grid(6), grid(10)], demand(30, 5));
    expect(choice.buildings).toBeLessThanOrEqual(30);
    expect(choice.buildings).toBeGreaterThanOrEqual(2);
    expect(choice.town.buildings).toHaveLength(choice.buildings);
    expect(choice.trees).toBe(5);
  });

  it('shows a whole town when it can', () => {
    const choice = chooseTown([grid(6), grid(10)], demand(200));
    expect(choice.town.half).toBe(grid(10).half);
    expect(choice.buildings).toBe(100);
  });

  it('keeps no buildings for a world with no theme of buildings', () => {
    const choice = chooseTown([grid(6)], { ...demand(0, 5), buildingThemes: 0 });
    expect(choice.buildings).toBe(0);
    expect(choice.town.buildings).toHaveLength(0);
    expect(choice.trees).toBe(5);
  });

  it('keeps only as many buildings as there are sessions, the nearest the middle, when no window has so few', () => {
    const choice = chooseTown([grid(10)], demand(3));
    expect(choice.buildings).toBe(3);
    expect(choice.town.buildings).toHaveLength(3);
  });

  it('throws when no town has trees enough for the themes of trees', () => {
    expect(() => chooseTown([grid(3)], { ...demand(6, 50), treeThemes: 50 })).toThrow(/no town has room/);
  });
});
