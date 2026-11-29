import { describe, expect, it } from 'vitest';
import { setViewport } from '../../../../src/client/app/projection.js';
import { paintObjects } from '../../../../src/client/layers/objects/render.js';
import { themeStyle } from '../../../../src/client/world/style.js';

const style = themeStyle('Writing');
const bounds = { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };
setViewport({ width: 1200, height: 800, dpr: 2, yaw: -35, pitch: 33, target: [0, 0], bounds, zoom: 1 });

describe('Objects layer drawing', () => {
  it('draws one Object per placed record and skips the ones that were not placed', () => {
    const parts = paintObjects([
      { id: 'placed', type: 'tree', style, height: 1.8, shade: 0.25, x: 0, z: 3 },
      { id: 'unplaced', type: 'tree', style, height: 2.6, shade: 0, x: null, z: null },
      { id: 'placeholder', type: null, style, height: 1.4, shade: 0.5, x: -2, z: 0 },
    ]);
    expect(parts.map((part) => part.key)).toEqual(['object:placed', 'object:placeholder']);
    for (const part of parts) expect(typeof part.build).toBe('function');
  });

  it('refuses an unknown Object style instead of drawing nothing', () => {
    expect(() => paintObjects([], 'nope')).toThrow(/unknown Object style/);
  });
});
