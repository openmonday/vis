import { describe, expect, it, vi } from 'vitest';
import { Group } from 'three';
import { drawLayer, usesPaperRig } from '../../../src/client/layers/dispatch.js';
import { makeCard } from '../../../src/client/paper/paperkit-3d.js';

vi.mock('../../../src/client/paper/paperkit-3d.js', () => ({ makeCard: vi.fn(() => new Group()) }));

const outline = {
  label: 'Writing', polygon: [{ x: 0, z: 0 }, { x: 3, z: 1 }, { x: 2, z: 5 }],
};
const results = {
  base: {
    points: [{ id: 'session', x: 1, z: 1, tier: 1, colour: '#888888' }],
    centroids: [{ label: 'Writing', x: 2, z: 2 }],
    cells: [outline],
    bounds: { minX: 0, maxX: 3, minZ: 0, maxZ: 5 },
  },
  boundaries: { outlines: [outline] },
  objects: [],
  ground: { regionColours: new Map([['Writing', '#dad9b7']]), roads: [] },
  details: [
    { kind: 'grass', surface: 'ground', x: 1, z: 1, heading: 0 },
    { kind: 'grass', surface: 'ground', x: 2, z: 2, heading: 0 },
    { kind: 'flower', surface: 'ground', x: 1, z: 2, heading: 0 },
    { kind: 'person', surface: 'road', x: 2, z: 3, heading: 0,
      path: { from: { x: 2, z: 2 }, to: { x: 2, z: 4 }, speed: 1, phase: 0.5 } },
  ],
};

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
    const { children } = drawLayer('boundaries', results.boundaries, {});
    expect(children).toHaveLength(1);
    const [loop] = children;
    expect(loop).toMatchObject({ isLineLoop: true, name: 'outline:Writing' });
    expect(loop.material.toneMapped).toBe(false);
    const positions = loop.geometry.getAttribute('position');
    expect([positions.getX(1), positions.getZ(1), positions.count]).toEqual([3, 1, 3]);
  });

  it.each([
    ['objects'],
    ['ground'],
    ['details'],
    ['base', 'boundaries', 'objects', 'ground'],
    ['base', 'boundaries', 'objects', 'ground', 'details'],
  ].map((visible) => ({ visible })))('prints one bottom card for $visible', ({ visible }) => {
    const paper = { fixture: 'rig paper' };
    vi.mocked(makeCard).mockClear();
    expect(usesPaperRig(visible)).toBe(true);
    const world = new Group();
    for (const id of visible) world.add(drawLayer(id, results[id], { paper }, { results, visible }));
    expect(makeCard).toHaveBeenCalledExactlyOnceWith(expect.any(Array), expect.objectContaining({ paper }));
    const [card] = vi.mocked(makeCard).mock.results;
    const firstNonEmpty = world.children.find((group) => group.children.length);
    expect(firstNonEmpty.children[0]).toBe(card.value);

    const painter = { fill: vi.fn(), draw: vi.fn() };
    const [, { paint }] = vi.mocked(makeCard).mock.lastCall;
    paint(painter);
    expect(painter.fill).toHaveBeenCalledOnce();
    expect(painter.draw).toHaveBeenCalledTimes(visible.includes('ground') ? 1 : 0);
  });

  it('batches details by kind on the isolated card and registers animation separately', () => {
    const registerAnimation = vi.fn();
    const group = drawLayer('details', results.details, { paper: {} }, {
      results, visible: ['details'], registerAnimation,
    });
    expect(group.children.slice(1).map(({ name, count, isInstancedMesh }) => [name, count, isInstancedMesh]))
      .toEqual([['details:grass', 2, true], ['details:flower', 1, true], ['details:person', 1, true]]);
    expect(registerAnimation).toHaveBeenCalledExactlyOnceWith(expect.any(Function));
  });

  it('replaces guides only while Ground is visible', () => {
    const diagnostic = { results, visible: ['base', 'boundaries', 'objects'] };
    const terrain = { results, visible: [...diagnostic.visible, 'ground'] };
    expect(drawLayer('base', results.base, {}, diagnostic).children.map(({ name }) => name))
      .toEqual(['voronoi:Writing', 'point:session', 'centroid:Writing']);
    expect(drawLayer('boundaries', results.boundaries, {}, diagnostic).children).toHaveLength(1);
    expect(drawLayer('base', results.base, {}, terrain).children).toHaveLength(0);
    expect(drawLayer('boundaries', results.boundaries, {}, terrain).children).toHaveLength(0);
  });
});
