import { describe, expect, it } from 'vitest';
import { describeWorld, GROUND_MARGIN, groundBounds } from '../../src/client/world.js';
import { buildBase } from '../../src/client/layers/base.js';
import { heightFor } from '../../src/client/object/details.js';

// The records of describeWorld. The regions are checked in the tests that need them.
const recordsOf = (...args) => describeWorld(...args).records;

const session = (id, theme, { date = '2026-01-05', impact = 3 } = {}) => ({
  id, date, summary: 's', source: { app: 'pi' }, qa: [], theme, impact, images: [],
});

const mapping = {
  types: ['tree', 'building'],
  themes: { Tooling: 'building', Writing: 'tree', Orchard: 'tree' },
};

const summaries = [
  session('t-1', 'Tooling', { date: '2026-01-01', impact: 5 }),
  session('t-2', 'Tooling', { date: '2026-01-09', impact: 1 }),
  session('w-1', 'Writing', { date: '2026-02-01' }),
  session('o-1', 'Orchard', { date: '2026-03-01' }),
  session('p-1', 'Planning', { date: '2026-03-02' }),
];

describe('describeWorld', () => {
  it('gives one record per session, with the Object type of its theme', () => {
    const records = recordsOf(summaries, mapping);
    expect(records.map((r) => r.id).sort()).toEqual(['o-1', 'p-1', 't-1', 't-2', 'w-1']);
    expect(records.find((r) => r.id === 't-1').type).toBe('building');
    expect(records.find((r) => r.id === 'w-1').type).toBe('tree');
  });

  it('gives a theme with no entry type null and the error from typeFor, and keeps the session', () => {
    const planning = recordsOf(summaries, mapping).find((r) => r.id === 'p-1');
    expect(planning.type).toBeNull();
    expect(planning.error).toMatch(/Planning/);
    expect(planning.error).toMatch(/no Object type/);
  });

  it('gives a type that is not in types the error from typeFor', () => {
    const records = recordsOf([session('x-1', 'Writing')], { types: ['building'], themes: { Writing: 'tree' } });
    expect(records[0].type).toBeNull();
    expect(records[0].error).toMatch(/not in types/);
  });

  it('makes a higher impact a taller Object', () => {
    const records = recordsOf(summaries, mapping);
    const high = records.find((r) => r.id === 't-1');
    const low = records.find((r) => r.id === 't-2');
    expect(high.height).toBe(heightFor(5));
    expect(low.height).toBe(heightFor(1));
    expect(high.height).toBeGreaterThan(low.height);
  });

  it('gives a session the date shade of its theme region: earliest lightest, latest darkest', () => {
    const records = recordsOf(summaries, mapping);
    expect(records.find((r) => r.id === 't-1').shade).toBe(0);
    expect(records.find((r) => r.id === 't-2').shade).toBe(1);
  });

  it('adapts the base regions, positions and problems without changing placements', () => {
    const { points, centroids } = buildBase(summaries, mapping, 'force', 'lot-grid');
    const { regions, records } = describeWorld(summaries, mapping, 'force', 'lot-grid');
    expect(regions).toEqual(centroids);
    expect(records.map(({ id, position, problem }) => ({ id, position, problem })))
      .toEqual(points.map(({ id, x, z, problem }) => ({ id, position: x === null ? null : { x, z }, problem })));
  });

  it('gives the same records for the same input, on every run', () => {
    expect(recordsOf(summaries, mapping)).toEqual(recordsOf(summaries, mapping));
  });

  it('gives no records for an empty folder', () => {
    expect(describeWorld([], mapping)).toEqual({ regions: [], records: [] });
  });
});

describe('groundBounds', () => {
  it('covers every position with the margin', () => {
    const records = recordsOf(summaries, mapping);
    const b = groundBounds(records);
    for (const r of records) {
      expect(r.position.x).toBeGreaterThanOrEqual(b.minX + GROUND_MARGIN);
      expect(r.position.x).toBeLessThanOrEqual(b.maxX - GROUND_MARGIN);
      expect(r.position.z).toBeGreaterThanOrEqual(b.minZ + GROUND_MARGIN);
      expect(r.position.z).toBeLessThanOrEqual(b.maxZ - GROUND_MARGIN);
    }
  });

  it('gives a square around the origin when there are no sessions', () => {
    expect(groundBounds([])).toEqual({
      minX: -GROUND_MARGIN, maxX: GROUND_MARGIN, minZ: -GROUND_MARGIN, maxZ: GROUND_MARGIN,
    });
  });
});
