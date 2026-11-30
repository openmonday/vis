import { describe, expect, it } from 'vitest';
import { assignFamilies, BUILDING_FAMILIES, mainColour, TREE_FAMILIES } from '../../../src/client/world/families.js';

describe('assignFamilies', () => {
  const themes = [
    { label: 'Tooling', type: 'building', date: '2024-03-27' },
    { label: 'Data', type: 'building', date: '2024-03-10' },
    { label: 'Browser', type: 'building', date: '2024-03-02' },
    { label: 'Writing', type: 'tree', date: '2024-03-13' },
    { label: 'Orchard', type: 'tree', date: '2024-03-16' },
  ];

  it('gives every theme of one kind its own family, from the kind\'s list', () => {
    const families = assignFamilies(themes);
    const buildings = ['Tooling', 'Data', 'Browser'].map((label) => families.get(label));
    expect(new Set(buildings).size).toBe(3);
    for (const family of buildings) expect(BUILDING_FAMILIES).toContain(family);
    for (const label of ['Writing', 'Orchard']) expect(TREE_FAMILIES).toContain(families.get(label));
    expect(families.get('Writing')).not.toBe(families.get('Orchard'));
  });

  it('keeps the older themes\' families when a new theme comes', () => {
    const before = assignFamilies(themes);
    const after = assignFamilies([...themes, { label: 'Newcomer', type: 'building', date: '2025-06-01' }]);
    for (const { label } of themes) expect(after.get(label)).toBe(before.get(label));
  });

  it('reuses the list once every family is taken', () => {
    const many = Array.from({ length: BUILDING_FAMILIES.length + 3 }, (_, i) => ({ label: `T${i}`, type: 'building', date: '2024-01-01' }));
    expect(assignFamilies(many).size).toBe(many.length);
  });
});

describe('mainColour', () => {
  it('is the first wall tone of a building family and the leaf of a tree family', () => {
    expect(mainColour(BUILDING_FAMILIES[0])).toBe(BUILDING_FAMILIES[0].walls[0]);
    expect(mainColour(TREE_FAMILIES[0])).toBe(TREE_FAMILIES[0].leaf);
  });
});
