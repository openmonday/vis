import { describe, expect, it } from 'vitest';
import { drawLayer, usesPaperRig } from '../../../src/client/render/layers.js';

describe('layer render dispatch', () => {
  it('keeps the explanatory base and an empty scene out of the paper lens', () => {
    expect(usesPaperRig(['base'])).toBe(false);
    expect(usesPaperRig([])).toBe(false);
  });
  it('rejects an unknown layer instead of silently skipping it', () => {
    expect(() => drawLayer('unknown', {}, {})).toThrow(/unknown layer/);
  });

  it('accepts the base layer without paper textures or a renderer', () => {
    expect(drawLayer('base', { points: [], centroids: [], cells: [] }, {})).toMatchObject({ isGroup: true });
  });
});
