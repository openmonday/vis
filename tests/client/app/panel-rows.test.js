import { describe, expect, it } from 'vitest';
import { layerRows, themeRows, themeSwatch } from '../../../src/client/app/panel-rows.js';
import { BUILDING_COLOURS, TREE_COLOURS, mainColour } from '../../../src/client/world/palette.js';

describe('layerRows', () => {
  const order = ['base', 'boundaries', 'objects', 'ground', 'details'];

  it('lists every layer in order, includes every layer up to the top one, and selects the top one', () => {
    const rows = layerRows('objects', order);
    expect(rows.map((r) => r.id)).toEqual(order);
    expect(rows.filter((r) => r.included).map((r) => r.id)).toEqual(['base', 'boundaries', 'objects']);
    expect(rows.filter((r) => r.selected).map((r) => r.id)).toEqual(['objects']);
  });

  it('names every layer from the glossary', () => {
    const rows = layerRows('details', order);
    expect(rows.map((r) => r.name)).toEqual(['Base', 'Boundaries', 'Objects', 'Ground', 'Details']);
  });
});

describe('themeSwatch', () => {
  it('is round for trees and square for buildings, in the family\'s main colour', () => {
    expect(themeSwatch(TREE_COLOURS[0], 'tree')).toEqual({ colour: mainColour(TREE_COLOURS[0]), shape: 'round' });
    expect(themeSwatch(BUILDING_COLOURS[0], 'building')).toEqual({ colour: mainColour(BUILDING_COLOURS[0]), shape: 'square' });
  });

  it('is grey for a theme with no family', () => {
    expect(themeSwatch(undefined, null).colour).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe('themeRows', () => {
  const points = [
    { theme: 'Gardening', type: 'tree', family: TREE_COLOURS[1] },
    { theme: 'Gardening', type: 'tree', family: TREE_COLOURS[1] },
    { theme: 'Cooking', type: null },
    { theme: 'Books', type: 'building', family: BUILDING_COLOURS[2] },
  ];
  const centroids = [
    { label: 'Cooking', count: 1, x: 0, z: 0 },
    { label: 'Gardening', count: 2, x: 0, z: 0 },
    { label: 'Books', count: 1, x: 0, z: 0 },
  ];
  const districts = [
    { label: 'Cooking', rect: { minX: 0, maxX: 4, minZ: 0, maxZ: 2 } },
    { label: 'Gardening', rect: { minX: 4, maxX: 8, minZ: 0, maxZ: 2 } },
    { label: 'Books', rect: { minX: -4, maxX: 0, minZ: 2, maxZ: 6 } },
  ];

  it('sorts by session count, most first, and then by name', () => {
    expect(themeRows({ points, centroids, districts }).map((r) => r.label)).toEqual(['Gardening', 'Books', 'Cooking']);
  });

  it('gives each row its count, swatch and district', () => {
    const [gardening] = themeRows({ points, centroids, districts });
    expect(gardening).toEqual({
      label: 'Gardening', count: 2, swatch: themeSwatch(TREE_COLOURS[1], 'tree'), rect: { minX: 4, maxX: 8, minZ: 0, maxZ: 2 },
    });
  });
});
