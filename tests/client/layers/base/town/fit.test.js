import { describe, expect, it } from 'vitest';
import { planTown } from '../../../../../src/client/layers/base/town/fit.js';

// A made-up town: a 6 by 6 grid of buildings round a square, with a road through the middle and a ring of trees.
function townOf() {
  const buildings = [];
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 6; j++) {
      const c = [-7.5 + i * 3, -7.5 + j * 3];
      buildings.push({ c, ax: [1, 0], L: 1.6 + (i === 2 && j === 2 ? 0.8 : 0), W: 1.2, ring: [] });
    }
  }
  const trees = Array.from({ length: 40 }, (_, k) => {
    const a = (k / 40) * Math.PI * 2;
    return [Math.cos(a) * 13, Math.sin(a) * 13];
  });
  const road = [[[-12, -0.3], [12, -0.3], [12, 0.3], [-12, 0.3]]];
  return {
    name: 'test', half: 15, buildings, trees, lawns: [], roads: [road], walk: [], paths: [], water: [], sand: [], quay: [],
    quayShade: [], markings: [], centerlines: [], routes: [], boats: [], focus: [0, 0],
  };
}

const node = (id, theme, type, score, extra = {}) => ({ id, theme, type, score, height: 1.5, w: 1, ...extra });

describe('planTown', () => {
  const nodes = [
    ...Array.from({ length: 6 }, (_, i) => node(`a${i}`, 'Core', 'building', 0.9 - i * 0.05)),
    ...Array.from({ length: 5 }, (_, i) => node(`b${i}`, 'Side', 'building', 0.4 - i * 0.05)),
    ...Array.from({ length: 4 }, (_, i) => node(`t${i}`, 'Park', 'tree', 0.5 - i * 0.1)),
  ];
  const plan = planTown(nodes, townOf());

  it('places every Object on one of the town\'s places, each place used once', () => {
    expect(plan).not.toBeNull();
    expect(plan.placements.size).toBe(nodes.length);
    const spots = [...plan.placements.values()].map(({ x, z }) => `${x},${z}`);
    expect(new Set(spots).size).toBe(spots.length);
  });

  it('gives the heaviest theme of buildings the middle of the town, and each theme one compact region', () => {
    const at = (prefix) => nodes.filter(({ id, type }) => id.startsWith(prefix) && type !== 'tree').map(({ id }) => plan.placements.get(id));
    const middle = (list) => [list.reduce((s, p) => s + p.x, 0) / list.length, list.reduce((s, p) => s + p.z, 0) / list.length];
    const [core, side] = [middle(at('a')), middle(at('b'))];
    expect(Math.hypot(...core)).toBeLessThan(Math.hypot(...side));
    // compact: each building is nearer its own theme's middle than the other's, nearly always
    const own = [...at('a').map((p) => [p, core, side]), ...at('b').map((p) => [p, side, core])]
      .filter(([p, mine, other]) => Math.hypot(p.x - mine[0], p.z - mine[1]) <= Math.hypot(p.x - other[0], p.z - other[1]));
    expect(own.length).toBeGreaterThanOrEqual(0.9 * (at('a').length + at('b').length));
  });

  it('gives the most important Objects of a theme its largest buildings', () => {
    const side = nodes.filter(({ id, type }) => id.startsWith('b') && type !== 'tree').sort((a, b) => b.height - a.height);
    const area = (id) => { const { footprint } = plan.placements.get(id); return footprint.w * footprint.d; };
    expect(area(side[0].id)).toBeGreaterThanOrEqual(area(side.at(-1).id));
  });

  it('names a district for each theme, the heaviest theme of buildings the core', () => {
    expect(plan.districts.map(({ label }) => label)).toEqual(['Core', 'Park', 'Side']);
    expect(plan.districts.find(({ label }) => label === 'Core').core).toBe(true);
  });

  it('thins the trees evenly and lets a tree with room round it grow', () => {
    const trees = nodes.filter(({ type }) => type === 'tree').map(({ id }) => plan.placements.get(id));
    for (const tree of trees) expect(tree.grow).toBeGreaterThanOrEqual(1);
    const gaps = trees.map((a) => Math.min(...trees.filter((b) => b !== a).map((b) => Math.hypot(a.x - b.x, a.z - b.z))));
    expect(Math.min(...gaps)).toBeGreaterThan(10);
  });

  it('gives a building the footprint and the turn of the town\'s building, facing its street', () => {
    const placement = plan.placements.get('a0');
    expect(placement.footprint.w).toBeGreaterThan(1);
    expect(placement.turn).toBe(0);
    expect(Math.hypot(placement.toRoad.x, placement.toRoad.z)).toBeCloseTo(1, 6);
  });

  it('is the same on every run', () => {
    expect([...planTown(nodes, townOf()).placements]).toEqual([...plan.placements]);
  });

  it('gives up when the town has too few buildings', () => {
    const many = Array.from({ length: 40 }, (_, i) => node(`x${i}`, 'Core', 'building', 0.5));
    expect(planTown(many, townOf())).toBeNull();
  });
});
