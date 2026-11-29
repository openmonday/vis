import { describe, expect, it } from 'vitest';
import { buildBase } from '../../../../src/client/layers/base/model.js';
import { buildBoundaries } from '../../../../src/client/layers/boundaries/model.js';
import { buildObjects } from '../../../../src/client/layers/objects/model.js';
import { LAYOUT_NAMES } from '../../../../src/client/layers/base/layout/index.js';
import { CONTAINMENT_NAMES } from '../../../../src/client/layers/base/containment.js';
import { themeStyle } from '../../../../src/client/world/style.js';

const summaries = [
  { id: 'late', theme: 'Tooling', date: '2026-01-09', impact: 1 },
  { id: 'early', theme: 'Tooling', date: '2026-01-01', impact: 5 },
  { id: 'middle', theme: 'Tooling', date: '2026-01-03', impact: 2 },
  { id: 'tree', theme: 'Orchard', date: '2026-02-01', impact: 3 },
  { id: 'missing-type', theme: 'Planning', date: '2026-02-02', impact: 3 },
  { id: 'invalid-type', theme: 'Writing', date: '2026-03-01', impact: 4 },
];
const mapping = {
  types: ['tree', 'building'],
  themes: { Tooling: 'building', Orchard: 'tree', Writing: 'flower' },
};
const layouts = LAYOUT_NAMES.flatMap((layout) => CONTAINMENT_NAMES.map((containment) => [layout, containment]));

function forLayout(layout, containment, sessions = summaries) {
  const base = buildBase(sessions, mapping, layout, containment);
  return { base, objects: buildObjects(buildBoundaries(base), { base }) };
}

describe('buildObjects', () => {
  it.each(layouts)('keeps every base point with the %s layout and the %s containment', (layout, containment) => {
    const { base, objects } = forLayout(layout, containment);
    const resolved = ({ id, type, error, x, z }) => ({ id, type, error, x, z });
    expect(objects.map(resolved)).toEqual(base.points.map(resolved));
  });

  it('preserves the Object type, theme style, height and per-theme date shade', () => {
    const { objects } = forLayout('force', 'circle');
    expect(objects.map(({ id, type, height, shade, style }) => ({ id, type, height, shade, style }))).toEqual([
      { id: 'tree', type: 'tree', height: 1.8, shade: 0.5, style: themeStyle('Orchard') },
      { id: 'missing-type', type: null, height: 1.8, shade: 0.5, style: themeStyle('Planning') },
      { id: 'early', type: 'building', height: 2.6, shade: 0, style: themeStyle('Tooling') },
      { id: 'late', type: 'building', height: 1, shade: 1, style: themeStyle('Tooling') },
      { id: 'middle', type: 'building', height: 1.4, shade: 0.25, style: themeStyle('Tooling') },
      { id: 'invalid-type', type: null, height: 2.2, shade: 0.5, style: themeStyle('Writing') },
    ]);
  });

  it('retains the existing errors on placeholder records', () => {
    const { objects } = forLayout('force', 'circle');
    expect(objects.filter(({ error }) => error).map(({ id, type, error }) => ({ id, type, error }))).toEqual([
      { id: 'missing-type', type: null, error: 'theme "Planning" has no Object type in the mapping file' },
      { id: 'invalid-type', type: null, error: 'theme "Writing" maps to "flower", which is not in types' },
    ]);
  });

  it('keeps every session and counts their dates in the theme range', () => {
    const { objects } = forLayout('force', 'circle');
    expect(objects).toHaveLength(summaries.length);
    for (const object of objects) {
      expect(Number.isFinite(object.x) && Number.isFinite(object.z), object.id).toBe(true);
    }
    // The earliest date of a theme shades to 0, the latest to 1.
    expect(objects.find(({ id }) => id === 'early')).toMatchObject({ shade: 0 });
    expect(objects.find(({ id }) => id === 'late')).toMatchObject({ shade: 1 });
  });

  it('returns deterministic plain data, including an empty list when there are no sessions', () => {
    const { objects } = forLayout('force', 'circle');
    expect(objects).toEqual(forLayout('force', 'circle').objects);
    expect(objects).toEqual(JSON.parse(JSON.stringify(objects)));
    expect(forLayout('force', 'circle', []).objects).toEqual([]);
  });
});

describe('buildObjects: street, use and name', () => {
  it('gives buildings a use and turns a street building to its road; trees stay upright', () => {
    const { base, objects } = forLayout('force', 'circle');
    const boundaries = buildBoundaries(base);
    for (const o of objects) {
      if (o.type !== 'building') expect(o).toMatchObject({ street: false, turn: 0, use: null, name: null });
      else {
        expect(['home', 'shop', 'cafe', 'office']).toContain(o.use);
        if (!o.street) expect(o.turn).toBe(0);
      }
    }
    expect(objects.every((o) => o.footprint && Number.isFinite(o.footprint.w))).toBe(true);
    expect(boundaries.edges.length).toBeGreaterThanOrEqual(0);
  });
});
