import { describe, expect, it } from 'vitest';
import { buildGround } from '../../../../src/client/layers/ground/model.js';

const path = [{ x: 1, z: -2 }, { x: 0.8, z: 1 }, { x: 2.4, z: 3 }];
const sharedEdge = (labels) => ({ labels, path });

function groundForPair(a, b, labels = ['first', 'second']) {
  const edge = sharedEdge(labels);
  const ground = buildGround([
    { theme: 'first', type: a }, { theme: 'second', type: b },
  ], { outlines: [], edges: [edge] });
  expect(ground.roads).toHaveLength(1);
  expect(ground.roads[0].edge).toBe(edge);
  return ground.roads[0];
}

describe('buildGround', () => {
  it('sets one repeatable theme colour per outline, including themes without placed Objects', () => {
    const boundaries = { outlines: [{ label: 'Writing' }, { label: 'Design' }, { label: 'Review' }], edges: [] };
    const objects = [
      { theme: 'Writing', type: 'tree', x: 1, z: 2, shade: 1, style: { hue: 5 } },
      { theme: 'Writing', type: 'tree', x: 3, z: 4, shade: 0, style: { hue: 190 } },
      { theme: 'Design', type: 'building', x: null, z: null },
    ];
    const ground = buildGround(objects, boundaries);
    const colours = ground.regionColours;
    expect([...colours.keys()]).toEqual(['Writing', 'Design', 'Review']);
    expect([...colours.values()].every((colour) => /^#[0-9a-f]{6}$/.test(colour))).toBe(true);
    expect(new Set(colours.values()).size).toBe(3);
    expect(buildGround([], boundaries)).toEqual(ground);
  });

  it.each([
    ['building', 'building', 'asphalt'],
    ['building', 'tree', 'brick'],
    ['tree', 'tree', 'earth'],
    ['tree', 'unlisted', 'gravel'],
    [null, 'building', 'gravel'],
    [undefined, null, 'gravel'],
  ])('uses %s / %s → %s regardless of seam order', (a, b, expected) => {
    const { type, width } = groundForPair(a, b);
    expect(type).toBe(expected);
    expect(Number.isFinite(width) && width > 0).toBe(true);
    expect(groundForPair(a, b, ['second', 'first'])).toMatchObject({ type, width });
  });

  it('keeps one road for each input edge, including a seam with an absent theme', () => {
    const edges = Object.freeze([
      Object.freeze(sharedEdge(['A', 'B'])),
      Object.freeze(sharedEdge(['B', 'C'])),
    ]);
    const objects = Object.freeze([
      Object.freeze({ theme: 'A', type: 'building', x: 1, z: 1 }),
      Object.freeze({ theme: 'B', type: 'tree', x: null, z: null }),
    ]);
    const { roads } = buildGround(objects, { outlines: [], edges });
    expect(roads.map(({ type }) => type)).toEqual(['brick', 'gravel']);
    for (const [index, road] of roads.entries()) expect(road.edge).toBe(edges[index]);
    expect(buildGround([], { outlines: [], edges: [] })).toEqual({ regionColours: new Map(), roads: [] });
  });
});
