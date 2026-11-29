import { describe, expect, it } from 'vitest';
import { areaOf, footprintOf } from '../../../../src/client/layers/base/footprint.js';
import { buildingParams, treeParams, variantFor } from '../../../../src/client/world/size.js';

describe('footprintOf', () => {
  it('is the tree width square for a tree, from the same size function as the page', () => {
    const v = variantFor('pi-1');
    const fp = footprintOf('tree', 2, 'pi-1');
    expect(fp.w).toBeCloseTo(treeParams(2 * v.scale, v).w);
    expect(fp.d).toBe(fp.w);
  });

  it('uses the building width and depth for a building', () => {
    const v = variantFor('pi-2');
    const fp = footprintOf('building', 2, 'pi-2');
    const { w, d } = buildingParams(2 * v.scale, v);
    expect(fp).toEqual({ w, d });
  });

  it('gives the placeholder box for a theme with no usable type', () => {
    expect(footprintOf(null, 2, 'x')).toEqual({ w: 0.6, d: 0.6 });
  });

  it('grows with the height of the Object', () => {
    expect(areaOf(footprintOf('tree', 2.5, 'x'))).toBeGreaterThan(areaOf(footprintOf('tree', 1, 'x')));
  });
});

describe('areaOf', () => {
  it('is width times depth', () => {
    expect(areaOf({ w: 2, d: 3 })).toBe(6);
  });
});
