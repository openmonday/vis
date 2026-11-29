import { describe, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { buildObject } from '../../../../src/client/layers/objects/forms/index.js';
import { themeStyle } from '../../../../src/client/world/style.js';
import { drawLayer, usesPaperRig } from '../../../../src/client/layers/dispatch.js';

vi.mock(import('../../../../src/client/layers/objects/forms/index.js'), async (importOriginal) => ({
  ...await importOriginal(), buildObject: vi.fn(),
}));
vi.mock('../../../../src/client/paper/paperkit-3d.js', () => ({ makeCard: () => new Group() }));

describe('Objects layer drawing', () => {
  it('opts into the paper rig in either mode', () => {
    expect(usesPaperRig(['base', 'boundaries', 'objects'])).toBe(true);
    expect(usesPaperRig(['objects'])).toBe(true);
  });

  it('forwards the Object parameters and draws only placed records, including the placeholder', () => {
    const paper = { fixture: 'rig paper' };
    const style = themeStyle('Writing');
    const placed = new Group();
    const placeholder = new Group();
    vi.mocked(buildObject).mockReturnValueOnce(placed).mockReturnValueOnce(placeholder);
    const group = drawLayer('objects', [
      { id: 'placed', type: 'tree', style, height: 1.8, shade: 0.25, x: 0, z: 3 },
      { id: 'unplaced', type: 'tree', style, height: 2.6, shade: 0, x: null, z: null },
      { id: 'placeholder', type: null, style, height: 1.4, shade: 0.5, x: -2, z: 0 },
    ], { paper }, {
      results: { base: { bounds: { minX: -6, maxX: 4, minZ: -4, maxZ: 7 } } },
      visible: ['objects'],
    });
    expect(buildObject.mock.calls).toEqual([
      ['tree', style, 'placed', 1.8, 0.25, { paper }],
      [null, style, 'placeholder', 1.4, 0.5, { paper }],
    ]);
    expect(placed.parent).toBe(group);
    expect(placed.position.toArray()).toEqual([0, 0, 3]);
    expect(placeholder.parent).toBe(group);
    expect(placeholder.position.toArray()).toEqual([-2, 0, 0]);
  });
});
