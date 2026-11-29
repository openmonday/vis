import { describe, expect, it } from 'vitest';
import { buildBase } from '../../../../src/client/layers/base/model.js';
import { buildBoundaries } from '../../../../src/client/layers/boundaries/model.js';
import { buildObjects } from '../../../../src/client/layers/objects/model.js';
import { METHOD_NAMES } from '../../../../src/client/layers/base/region/index.js';
import { PLACEMENT_NAMES } from '../../../../src/client/layers/base/placement/index.js';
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
const layouts = METHOD_NAMES.flatMap((method) => PLACEMENT_NAMES.map((placement) => [method, placement]));

function forLayout(method, placement, sessions = summaries) {
  const base = buildBase(sessions, mapping, method, placement);
  return { base, objects: buildObjects(buildBoundaries(base), { base }) };
}

describe('buildObjects', () => {
  it.each(layouts)('keeps every base point with %s arrangement and %s placement', (method, placement) => {
    const { base, objects } = forLayout(method, placement);
    const resolved = ({ id, type, error, problem, x, z }) => ({ id, type, error, problem, x, z });
    expect(objects.map(resolved)).toEqual(base.points.map(resolved));
  });

  it('preserves the Object type, theme style, height and per-theme date shade', () => {
    const { objects } = forLayout('line', 'line');
    expect(objects.map(({ id, type, height, shade, style }) => ({ id, type, height, shade, style }))).toEqual([
      { id: 'tree', type: 'tree', height: 1.8, shade: 0.5, style: themeStyle('Orchard') },
      { id: 'missing-type', type: null, height: 1.8, shade: 0.5, style: themeStyle('Planning') },
      { id: 'late', type: 'building', height: 1, shade: 1, style: themeStyle('Tooling') },
      { id: 'early', type: 'building', height: 2.6, shade: 0, style: themeStyle('Tooling') },
      { id: 'middle', type: 'building', height: 1.4, shade: 0.25, style: themeStyle('Tooling') },
      { id: 'invalid-type', type: null, height: 2.2, shade: 0.5, style: themeStyle('Writing') },
    ]);
  });

  it('retains the existing errors on placeholder records', () => {
    const { objects } = forLayout('line', 'line');
    expect(objects.filter(({ error }) => error).map(({ id, type, error }) => ({ id, type, error }))).toEqual([
      { id: 'missing-type', type: null, error: 'theme "Planning" has no Object type in the mapping file' },
      { id: 'invalid-type', type: null, error: 'theme "Writing" maps to "flower", which is not in types' },
    ]);
  });

  it('keeps unplaced sessions and counts their dates in the theme range', () => {
    const { objects } = forLayout('line', 'lot-grid');
    expect(objects.find(({ id }) => id === 'early')).toMatchObject({
      x: null, z: null, problem: 'footprint does not fit in its region', shade: 0,
    });
    const latest = objects.find(({ id }) => id === 'late');
    expect(latest).toMatchObject({ problem: null, shade: 1 });
    expect(latest.x).not.toBeNull();
    expect(latest.z).not.toBeNull();
  });

  it('returns deterministic plain data, including an empty list when there are no sessions', () => {
    const { objects } = forLayout('line', 'line');
    expect(objects).toEqual(forLayout('line', 'line').objects);
    expect(objects).toEqual(JSON.parse(JSON.stringify(objects)));
    expect(forLayout('line', 'line', []).objects).toEqual([]);
  });
});
