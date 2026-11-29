import { describe, expect, it } from 'vitest';
import { setViewport } from '../../../../src/client/app/projection.js';
import { DEFAULT_STYLE, STYLE_NAMES, objectStyle } from '../../../../src/client/layers/objects/style/index.js';
import { inkObject } from '../../../../src/client/layers/objects/style/ink/index.js';
import { themeStyle } from '../../../../src/client/world/style.js';

const style = themeStyle('Gardening');
const bounds = { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };
setViewport({ width: 1200, height: 800, dpr: 2, yaw: -35, pitch: 33, target: [0, 0], bounds, zoom: 1 });

const record = (over = {}) => ({ id: 'pi-1', type: 'tree', style, height: 2, shade: 0.5, x: 1, z: 2, ...over });

describe('Object styles', () => {
  it('is one named style with a default, so the drawing can be swapped without touching the layer', () => {
    expect(STYLE_NAMES).toContain(DEFAULT_STYLE);
    expect(objectStyle().id).toBe(DEFAULT_STYLE);
    expect(() => objectStyle('nope')).toThrow(/unknown Object style/);
  });

  it('draws a tree, a building and a placeholder as markup, each with the spot it stands on', () => {
    for (const type of ['tree', 'building', null]) {
      const part = inkObject(record({ type }));
      expect(part.key).toBe('object:pi-1');
      expect(part.at.filter((v) => Number.isFinite(v))).toHaveLength(3);
      const markup = part.build();
      expect(markup).toMatch(/<path d="M/);
      if (type === 'tree') {
        // a crown is lobed leaf sprays, each one filled, not inked cards
        expect(markup).toMatch(/<path d="M[^"]*Q[^"]*Z" fill="#/);
      } else {
        // every shape is inked: the marker stroke is what the painter turns into a line derived from the fill
        expect(markup).toContain('stroke="#231e16"');
      }
    }
  });

  it('gives a tree and a building different drawings', () => {
    expect(inkObject(record({ type: 'tree' })).build()).not.toEqual(inkObject(record({ type: 'building' })).build());
  });

  it('turns the date shade into a different building tone', () => {
    const early = inkObject(record({ type: 'building', id: 'a', shade: 0 })).build();
    const late = inkObject(record({ type: 'building', id: 'a', shade: 1 })).build();
    expect(early).not.toEqual(late);
  });
});
