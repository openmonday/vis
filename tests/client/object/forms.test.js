import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import {
  buildingParams, buildObject, hslToHex, treeParams, variantFor,
} from '../../../src/client/object/forms.js';
import { themeStyle } from '../../../src/client/object/style.js';

// The printing needs a browser canvas, so these tests cover the parameter functions and the placeholder.
describe('variantFor', () => {
  it('gives the same session ID the same variant', () => {
    expect(variantFor('pi-1')).toEqual(variantFor('pi-1'));
  });

  it('gives different session IDs different variants', () => {
    expect(variantFor('pi-1')).not.toEqual(variantFor('pi-2'));
  });

  it('keeps every value inside its bounded range', () => {
    for (const id of ['pi-1', 'pi-2', 'claude-code-9', 'x', 'synthetic-foo', 'ünï']) {
      const v = variantFor(id);
      expect(v.scale).toBeGreaterThanOrEqual(0.92);
      expect(v.scale).toBeLessThanOrEqual(1.08);
      expect(v.widthRatio).toBeGreaterThanOrEqual(0.85);
      expect(v.widthRatio).toBeLessThanOrEqual(1.1);
      expect(v.tiers).toBeGreaterThanOrEqual(3);
      expect(v.tiers).toBeLessThanOrEqual(5);
      expect([2, 3]).toContain(v.cols);
    }
  });
});

describe('treeParams', () => {
  it('makes the tree narrower than it is tall, with the variant\'s tier count', () => {
    const v = variantFor('pi-1');
    const p = treeParams(2, v);
    expect(p.w).toBeLessThan(p.h);
    expect(p.h).toBe(2);
    expect(p.tiers).toBe(v.tiers);
  });
});

describe('buildingParams', () => {
  it('makes the walls and the roof add up to the full height', () => {
    const p = buildingParams(2, variantFor('pi-1'));
    expect(p.wallH + p.roofH).toBeCloseTo(2);
    expect(p.d).toBeCloseTo(p.w * 0.75);
  });
});

describe('hslToHex', () => {
  it('converts the primary colours', () => {
    expect(hslToHex(0, 1, 0.5)).toBe('#ff0000');
    expect(hslToHex(120, 1, 0.5)).toBe('#00ff00');
    expect(hslToHex(240, 1, 0.5)).toBe('#0000ff');
  });

  it('gives white at lightness 1 and black at lightness 0', () => {
    expect(hslToHex(40, 0.3, 1)).toBe('#ffffff');
    expect(hslToHex(40, 0.3, 0)).toBe('#000000');
  });
});

describe('buildObject', () => {
  const style = themeStyle('Gardening');

  it('draws an Object with no type as a placeholder block, not as a tree or building', () => {
    const obj = buildObject(null, style, 'pi-1', 2, 0.5);
    expect(obj).toBeInstanceOf(THREE.Group);
    expect(obj.userData).toEqual({ type: null, id: 'pi-1' });
    let meshes = 0;
    obj.traverse((c) => { if (c.isMesh) meshes++; });
    expect(meshes).toBe(1);
  });

  it('refuses a tree or building without a paper texture set', () => {
    expect(() => buildObject('tree', style, 'pi-1', 2, 0.5)).toThrow(/paperTextures/);
    expect(() => buildObject('building', style, 'pi-1', 2, 0.5)).toThrow(/paperTextures/);
  });
});
