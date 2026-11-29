import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { buildObject } from '../../../../src/client/layers/objects/forms/index.js';
import { themeStyle } from '../../../../src/client/world/style.js';

// The printing needs a browser canvas, so these tests cover the placeholder.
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
