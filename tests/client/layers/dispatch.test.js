import { describe, expect, it } from 'vitest';
import { setViewport } from '../../../src/client/app/projection.js';
import { buildStage, paintCard } from '../../../src/client/layers/dispatch.js';

const outline = {
  label: 'Writing', polygon: [{ x: 0, z: 0 }, { x: 3, z: 1 }, { x: 2, z: 5 }],
};
const bounds = { minX: 0, maxX: 3, minZ: 0, maxZ: 5 };
const results = {
  base: {
    points: [{ id: 'session', x: 1, z: 1, tier: 1, colour: '#888888', footprint: { w: 1, d: 1 } }],
    centroids: [{ label: 'Writing', x: 2, z: 2, radius: 1,
      box: { minX: 1, maxX: 3, minZ: 1, maxZ: 3 } }],
    cells: [outline],
    bounds,
    containment: 'circle',
  },
  boundaries: { outlines: [outline] },
  objects: [{ id: 'session', type: 'tree', height: 1.8, shade: 0.5, x: 1, z: 1,
    style: { hue: 40, saturation: 0.6, lightRange: { dark: 0.55, light: 0.88 }, layers: 3, cutJitter: 0.03 } }],
  ground: { regionColours: new Map([['Writing', '#dad9b7']]), roads: [] },
  details: [
    { kind: 'car', x: 1, z: 1, heading: 0,
      path: { route: { points: [{ x: 0, z: 1 }, { x: 2, z: 1 }], cum: [0, 2], length: 2 }, offset: 0.5, speed: 1 } },
    { kind: 'person', x: 2, z: 3, heading: Math.PI / 2,
      path: { route: { points: [{ x: 2, z: 2 }, { x: 2, z: 4 }], cum: [0, 2], length: 2 }, offset: 0.5, speed: 1 } },
  ],
};
setViewport({ width: 1200, height: 800, dpr: 2, yaw: -35, pitch: 33, target: [1.5, 2.5], bounds, zoom: 1 });

describe('layer render dispatch', () => {
  it('rejects an unknown layer instead of silently skipping it', () => {
    expect(() => buildStage({ visible: ['unknown'], results })).toThrow(/unknown layer/);
  });

  it('draws the base card first, so the world always stands on the plot', () => {
    const stage = buildStage({ visible: ['objects'], results });
    expect(stage.flat[0]).toBe(paintCard(bounds));
    expect(stage.flat[0]).toContain('rgba(87,78,91,.03)');
  });

  it('puts the ground print under the Objects, whatever order the layers are listed in', () => {
    const stage = buildStage({ visible: ['objects', 'ground', 'base'], results });
    const ground = stage.flat.join('');
    expect(ground).toContain('#dad9b7');
    expect(ground).not.toContain('stroke-dasharray="6 5"'); // the Voronoi cells are hidden by the ground
    expect(stage.standers).toHaveLength(1);
    expect(stage.standers[0].key).toBe('object:session');
  });

  it('keeps the explanatory layers while there is no ground print', () => {
    const stage = buildStage({ visible: ['base', 'boundaries'], results });
    expect(stage.flat.join('')).toContain('stroke-dasharray="6 5"');
    expect(stage.standers).toEqual([]);
  });

  it('puts the details in the same depth-sorted list as the Objects, and every mover stays live', () => {
    const stage = buildStage({ visible: ['objects', 'details'], results });
    expect(stage.standers.map((part) => part.key)).toEqual([
      'object:session', 'detail:car:0', 'detail:person:1',
    ]);
    expect(stage.standers.map((part) => Boolean(part.live))).toEqual([false, true, true]);
  });
});
