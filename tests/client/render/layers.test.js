import { describe, expect, it } from 'vitest';
import { drawLayer, usesPaperRig } from '../../../src/client/render/layers.js';

describe('layer render dispatch', () => {
  it('keeps the explanatory base and an empty scene out of the paper lens', () => {
    expect(usesPaperRig(['base', 'boundaries'])).toBe(false);
    expect(usesPaperRig(['boundaries'])).toBe(false);
    expect(usesPaperRig([])).toBe(false);
  });
  it('rejects an unknown layer instead of silently skipping it', () => {
    expect(() => drawLayer('unknown', {}, {})).toThrow(/unknown layer/);
  });

  it('accepts the base layer without paper textures or a renderer', () => {
    expect(drawLayer('base', { points: [], centroids: [], cells: [] }, {})).toMatchObject({ isGroup: true });
  });

  it('draws each boundaries outline as a flat, closed line loop', () => {
    const { children } = drawLayer('boundaries', {
      outlines: [{ label: 'Writing', polygon: [{ x: 0, z: 0 }, { x: 3, z: 1 }, { x: 2, z: 5 }] }],
    }, {});
    expect(children).toHaveLength(1);
    const [loop] = children;
    expect(loop).toMatchObject({ isLineLoop: true, name: 'outline:Writing' });
    expect(loop.material.toneMapped).toBe(false);
    const positions = loop.geometry.getAttribute('position');
    expect([positions.getX(1), positions.getZ(1), positions.count]).toEqual([3, 1, 3]);
  });
});
