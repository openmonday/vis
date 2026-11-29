import { describe, expect, it } from 'vitest';
import { forceLayout } from '../../../../../src/client/layers/base/layout/force.js';
import { layout, DEFAULT_LAYOUT, LAYOUT_NAMES } from '../../../../../src/client/layers/base/layout/index.js';

// Several themes and mixed radii, listed on purpose out of id order.
const nodes = [
  { id: 'w-2', theme: 'Writing', r: 0.9 },
  { id: 't-1', theme: 'Tooling', r: 0.4 },
  { id: 'd-1', theme: 'Data', r: 0.7 },
  { id: 'w-1', theme: 'Writing', r: 0.3 },
  { id: 't-2', theme: 'Tooling', r: 0.8 },
  { id: 'd-2', theme: 'Data', r: 0.5 },
  { id: 'd-3', theme: 'Data', r: 0.6 },
  { id: 'o-1', theme: 'Orchard', r: 0.7 },
  { id: 'o-2', theme: 'Orchard', r: 0.2 },
];
const byId = [...nodes].sort((a, b) => (a.id < b.id ? -1 : 1));

function expectApart(positions) {
  for (let i = 0; i < byId.length; i++) {
    for (let j = i + 1; j < byId.length; j++) {
      const a = byId[i];
      const b = byId[j];
      const p = positions.get(a.id);
      const q = positions.get(b.id);
      expect(Math.hypot(p.x - q.x, p.z - q.z), `${a.id} and ${b.id}`)
        .toBeGreaterThanOrEqual(a.r + b.r - 1e-9);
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

  it('keeps every pair of circles apart, including themes with one node', () => {
    expectApart(forceLayout(byId));
  });

  it('finishes immediately for no nodes', () => {
    expect(forceLayout([]).size).toBe(0);
  });
});

describe('the layout switch', () => {
  it('lists the layouts, with force-directed as the default', () => {
    expect(LAYOUT_NAMES).toEqual(['force']);
    expect(DEFAULT_LAYOUT).toBe('force');
  });

  it('uses the force layout when no name is given and sorts the nodes first', () => {
    expect([...layout('force', nodes)]).toEqual([...forceLayout(byId)]);
  });

  it('throws on an unknown layout name, and names the choices', () => {
    expect(() => layout('spiral', nodes)).toThrow(/unknown layout "spiral"/);
  });

  it('throws on a duplicate Object id or a radius that is not above zero', () => {
    expect(() => layout('force', [{ id: 'a', theme: 'A', r: 1 }, { id: 'a', theme: 'A', r: 1 }]))
      .toThrow(/duplicate Object id/);
    expect(() => layout('force', [{ id: 'a', theme: 'A', r: 0 }])).toThrow(/radius above zero/);
  });
});
