import { describe, expect, it } from 'vitest';
import { packLayout } from '../../../../../src/client/layers/base/layout/pack.js';
import { layout } from '../../../../../src/client/layers/base/layout/index.js';
import { buildBase } from '../../../../../src/client/layers/base/model.js';
import { seededRandom } from '../../../../../src/client/world/hash.js';
import { areaOf } from '../../../../../src/client/layers/base/footprint.js';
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

describe('packLayout', () => {
  it('gives the same positions on every run', () => {
    expect(packLayout(byId)).toEqual(packLayout(byId));
  });

  it('gives the same positions whatever order the switch receives the nodes in', () => {
    expect(layout('pack', nodes)).toEqual(layout('pack', nodes));
    expect(layout('pack', byId)).toEqual(layout('pack', nodes));
    expect(layout('pack', byId)).toEqual(layout('pack', [...nodes].reverse()));
  });

  it('places every node, with finite positions', () => {
    const positions = packLayout(byId);
    expect(positions.size).toBe(nodes.length);
    for (const { id } of nodes) {
      const p = positions.get(id);
      expect(Number.isFinite(p.x) && Number.isFinite(p.z), id).toBe(true);
    }
  });

  it('keeps every pair of footprints apart, across themes too', () => {
    expectApart(packLayout(byId));
  });

  it('keeps the themes in one block: each theme centroid lies within the block radius of the others', () => {
    const positions = packLayout(byId);
    const centroids = ['Data', 'Orchard', 'Tooling', 'Writing'].map((theme) => {
      const members = byId.filter((node) => node.theme === theme).map(({ id }) => positions.get(id));
      const x = members.reduce((sum, p) => sum + p.x, 0) / members.length;
      const z = members.reduce((sum, p) => sum + p.z, 0) / members.length;
      return { x, z };
    });
    const spread = Math.max(...centroids.map((c) => Math.hypot(c.x, c.z)));
    expect(spread).toBeLessThan(6);
  });

  it('finishes immediately for no nodes', () => {
    expect(packLayout([]).size).toBe(0);
  });

  it('fills the plate more densely than the force layout on many themes', () => {
    const random = seededRandom(7);
    const summaries = [];
    let n = 0;
    for (let t = 0; t < 14; t++) {
      const count = Math.max(2, Math.round(60 / (t + 1) ** 0.9));
      for (let i = 0; i < count; i++) {
        summaries.push({ id: `s${String(n++).padStart(4, '0')}`, theme: `theme-${t}`, date: '2025-01-01',
          impact: 1 + Math.floor(random() * 5) });
      }
    }
    const mapping = { types: ['building', 'tree'], themes: Object.fromEntries(Array.from({ length: 14 }, (_, t) => [`theme-${t}`, t % 2 ? 'tree' : 'building'])) };
    const fill = (name) => {
      const { points, bounds } = buildBase(summaries, mapping, name);
      const area = points.reduce((sum, p) => sum + areaOf(p.footprint), 0);
      return area / ((bounds.maxX - bounds.minX) * (bounds.maxZ - bounds.minZ));
    };
    // Measured: force 0.080, pack 0.107 on this data. Inside each disc the density is the same for both.
    expect(fill('pack')).toBeGreaterThan(fill('force') * 1.2);
  });
});
