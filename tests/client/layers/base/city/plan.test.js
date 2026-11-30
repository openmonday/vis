import { describe, expect, it } from 'vitest';
import { planCity, RING_AT } from '../../../../../src/client/layers/base/city/index.js';

// Themes of buildings and trees with a spread of sizes and scores.
function nodesOf(themes) {
  const nodes = [];
  themes.forEach(([theme, type, count], t) => {
    for (let i = 0; i < count; i++) {
      const w = type === 'tree' ? 0.9 + (i % 3) * 0.3 : 0.8 + (i % 4) * 0.25;
      nodes.push({ id: `${theme}-${String(i).padStart(2, '0')}`, theme, type, w, d: type === 'tree' ? w : w * 0.75,
        date: `2025-0${1 + (i % 9)}-1${t}`, score: ((i * 37 + t * 11) % 100) / 100 });
    }
  });
  return nodes.sort((a, b) => (a.id < b.id ? -1 : 1));
}

const overlaps = (a, b) => Math.min(a.maxX, b.maxX) > Math.max(a.minX, b.minX) + 1e-6
  && Math.min(a.maxZ, b.maxZ) > Math.max(a.minZ, b.minZ) + 1e-6;

describe('planCity', () => {
  const themes = [['Core', 'building', 10], ['Data', 'building', 6], ['Shops', 'building', 5], ['Wood', 'tree', 9],
    ['Grove', 'tree', 6], ['Field', 'tree', 4]];
  const nodes = nodesOf(themes);
  const plan = planCity(nodes);

  it('places every Object, inside its own district', () => {
    expect(themes.length).toBeGreaterThanOrEqual(RING_AT);
    expect(plan.placements.size).toBe(nodes.length);
    for (const node of nodes) {
      const { x, z } = plan.placements.get(node.id);
      const { rect } = plan.districts.find(({ label }) => label === node.theme);
      expect(x).toBeGreaterThanOrEqual(rect.minX - 1e-6);
      expect(x).toBeLessThanOrEqual(rect.maxX + 1e-6);
      expect(z).toBeGreaterThanOrEqual(rect.minZ - 1e-6);
      expect(z).toBeLessThanOrEqual(rect.maxZ + 1e-6);
    }
  });

  it('builds the city round an old town in the middle, with no two districts overlapping', () => {
    const core = plan.districts.find(({ core }) => core);
    expect(core.kind).toBe('blocks');
    const centre = { x: (core.rect.minX + core.rect.maxX) / 2, z: (core.rect.minZ + core.rect.maxZ) / 2 };
    expect(Math.hypot(centre.x - plan.focus.x, centre.z - plan.focus.z)).toBeLessThan(1e-6);
    for (let i = 0; i < plan.districts.length; i++) {
      for (let j = i + 1; j < plan.districts.length; j++) expect(overlaps(plan.districts[i].rect, plan.districts[j].rect)).toBe(false);
    }
  });

  it('is the same on every run', () => {
    expect([...planCity(nodesOf(themes)).placements]).toEqual([...plan.placements]);
  });

  it('lays out a small city as one tiled rectangle', () => {
    const small = planCity(nodesOf([['Core', 'building', 4], ['Wood', 'tree', 4]]));
    expect(small.placements.size).toBe(8);
    expect(small.districts).toHaveLength(2);
  });
});
