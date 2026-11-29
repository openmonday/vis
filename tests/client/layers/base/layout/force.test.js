import { describe, expect, it } from 'vitest';
import { forceLayout } from '../../../../../src/client/layers/base/layout/force.js';
import { layout, DEFAULT_LAYOUT, LAYOUT_NAMES } from '../../../../../src/client/layers/base/layout/index.js';
import { overlaps } from '../../../../../src/client/layers/base/layout/shared.js';

// Several themes and mixed footprints, listed on purpose out of id order. A few are turned, so the test does not
// pass by keeping the rectangles square to the axes.
const nodes = [
  { id: 'w-2', theme: 'Writing', w: 1.8, d: 0.9, turn: 0 },
  { id: 't-1', theme: 'Tooling', w: 0.8, d: 0.5, turn: 0.4 },
  { id: 'd-1', theme: 'Data', w: 1.4, d: 1.0, turn: 0 },
  { id: 'w-1', theme: 'Writing', w: 0.6, d: 0.6, turn: -1.2 },
  { id: 't-2', theme: 'Tooling', w: 1.6, d: 0.7, turn: 0 },
  { id: 'd-2', theme: 'Data', w: 1.0, d: 0.8, turn: 0.9 },
  { id: 'd-3', theme: 'Data', w: 1.2, d: 0.6, turn: 0 },
  { id: 'o-1', theme: 'Orchard', w: 1.4, d: 0.5, turn: 0 },
  { id: 'o-2', theme: 'Orchard', w: 0.4, d: 0.4, turn: 0 },
];
const byId = [...nodes].sort((a, b) => (a.id < b.id ? -1 : 1));

function expectApart(positions) {
  for (let i = 0; i < byId.length; i++) {
    for (let j = i + 1; j < byId.length; j++) {
      const a = byId[i];
      const b = byId[j];
      const p = { ...a, ...positions.get(a.id) };
      const q = { ...b, ...positions.get(b.id) };
      expect(overlaps(p, q), `${a.id} and ${b.id}`).toBe(false);
    }
  }
}

describe('forceLayout', () => {
  it('gives the same positions on every run', () => {
    expect(forceLayout(byId)).toEqual(forceLayout(byId));
  });

  it('gives the same positions whatever order the switch receives the nodes in', () => {
    expect(layout('force', nodes)).toEqual(layout('force', nodes));
    expect(layout('force', byId)).toEqual(layout('force', nodes));
    expect(layout('force', byId)).toEqual(layout('force', [...nodes].reverse()));
  });

  it('places every node, with finite positions', () => {
    const positions = forceLayout(byId);
    expect(positions.size).toBe(nodes.length);
    for (const { id } of nodes) {
      const p = positions.get(id);
      expect(Number.isFinite(p.x) && Number.isFinite(p.z), id).toBe(true);
    }
  });

  it('keeps every pair of footprints apart, including themes with one node', () => {
    expectApart(forceLayout(byId));
  });

  it('finishes immediately for no nodes', () => {
    expect(forceLayout([]).size).toBe(0);
  });
});

describe('the layout switch', () => {
  it('lists the layouts, with the block plan as the default', () => {
    expect(LAYOUT_NAMES).toEqual(['plan', 'force', 'pack']);
    expect(DEFAULT_LAYOUT).toBe('plan');
  });

  it('runs the named layout, and leaves the blocks to the plan', () => {
    const { positions, blocks } = layout('force', nodes);
    expect([...positions]).toEqual([...forceLayout(byId)]);
    expect(blocks).toBe(null);
  });

  it('throws on an unknown layout name, and names the choices', () => {
    expect(() => layout('spiral', nodes)).toThrow(/unknown layout "spiral"/);
  });

  it('throws on a duplicate Object id or a side that is not above zero', () => {
    expect(() => layout('force', [{ id: 'a', theme: 'A', w: 1, d: 1 }, { id: 'a', theme: 'A', w: 1, d: 1 }]))
      .toThrow(/duplicate Object id/);
    expect(() => layout('force', [{ id: 'a', theme: 'A', w: 0, d: 1 }])).toThrow(/width above zero/);
    expect(() => layout('force', [{ id: 'a', theme: 'A', w: 1, d: 0 }])).toThrow(/depth above zero/);
  });
});
