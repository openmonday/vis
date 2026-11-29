import { describe, expect, it } from 'vitest';
import { setViewport } from '../../../../src/client/app/projection.js';
import { drawTree, makeTree } from '../../../../src/client/layers/objects/style/ink/tree.js';
import { crownsFor } from '../../../../src/client/layers/objects/crowns.js';
import { treePalette } from '../../../../src/client/layers/objects/style/ink/palette.js';
import { themeStyle } from '../../../../src/client/world/style.js';

const bounds = { minX: -8, maxX: 8, minZ: -8, maxZ: 8 };
setViewport({ width: 1200, height: 800, dpr: 2, yaw: -35, pitch: 33, target: [0, 0], bounds, zoom: 1 });
const palette = treePalette(themeStyle('Gardening'), 0.5, 3);
const base = { x: 0, z: 0, H: 2, seed: 5, m: palette.leaf, m2: palette.second };

describe('ink tree crowns', () => {
  it('builds the full crown by default, with the kit count of sprays', () => {
    expect(makeTree(1, base).sprays).toHaveLength(43);
    expect(makeTree(1, { ...base, crowns: crownsFor(10) }).sprays).toHaveLength(43);
  });

  it('builds a thinned crown with the budget count, each spray larger', () => {
    const full = makeTree(1, base), thin = makeTree(1, { ...base, crowns: crownsFor(300) });
    expect(thin.sprays).toHaveLength(16);
    const area = (t) => t.sprays.reduce((s, sp) => s + sp.r * sp.ry, 0);
    expect(area(thin) / area(full)).toBeGreaterThan(0.8);
    expect(area(thin) / area(full)).toBeLessThan(1.25);
    expect(thin.ext).toBeGreaterThan(full.ext);
  });

  it('draws a thinned crown with fewer leaf paths, and the same crown twice the same way', () => {
    const drawn = (crowns) => drawTree(makeTree(1, { ...base, crowns }), { bark: palette.bark, palette, m: palette.leaf, m2: palette.second, share: palette.share });
    const full = drawn(crownsFor(10)), thin = drawn(crownsFor(300));
    expect(thin.match(/<path/g).length).toBeLessThan(full.match(/<path/g).length);
    expect(drawn(crownsFor(300))).toEqual(thin);
  });

  it('leaves a spruce as its needle cards, whatever the budget', () => {
    const card = makeTree(18, base);
    expect(card.kind).toBe('card');
    expect(makeTree(18, { ...base, crowns: crownsFor(300) }).kind).toBe('card');
  });
});
