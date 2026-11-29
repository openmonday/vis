import { describe, expect, it } from 'vitest';
import { describeWorld, GROUND_MARGIN, groundBounds } from '../../src/client/world.js';
import { METHOD_NAMES } from '../../src/client/layout/arrange.js';
import { heightFor } from '../../src/client/object/details.js';
import { themeStyle } from '../../src/client/object/style.js';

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

  it('puts sessions of one theme in one region, and the regions do not overlap', () => {
    const records = recordsOf(summaries, mapping);
    const extent = new Map();
    for (const r of records) {
      const key = JSON.stringify(themeStyle(themeOf(r.id)));
      const e = extent.get(key) ?? { min: Infinity, max: -Infinity };
      e.min = Math.min(e.min, r.position.x);
      e.max = Math.max(e.max, r.position.x);
      extent.set(key, e);
    }
    const spans = [...extent.values()].sort((a, b) => a.min - b.min);
    for (let i = 1; i < spans.length; i++) expect(spans[i].min).toBeGreaterThan(spans[i - 1].max);
  });

  it('gives the same records for the same input, on every run', () => {
    expect(recordsOf(summaries, mapping)).toEqual(recordsOf(summaries, mapping));
  });

  it('gives no records for an empty folder', () => {
    expect(describeWorld([], mapping)).toEqual({ regions: [], records: [] });
  });

  it('gives one region per theme, with its circle from the summed footprints', () => {
    const { regions } = describeWorld(summaries, mapping);
    expect(regions.map((r) => r.label)).toEqual(['Orchard', 'Planning', 'Tooling', 'Writing']);
    const tooling = regions.find((r) => r.label === 'Tooling');
    expect(tooling.count).toBe(2);
    expect(tooling.radius).toBeGreaterThan(0);
  });

  it('gives every Object inside its own region circle under the non-line placements', () => {
    for (const placement of ['lot-grid', 'object-force', 'rejection']) {
      const { regions, records } = describeWorld(summaries, mapping, 'line', placement);
      const byLabel = new Map(regions.map((r) => [r.label, r]));
      for (const r of records) {
        if (!r.position) continue;
        const region = byLabel.get(summaries.find((s) => s.id === r.id).theme);
        const d = Math.hypot(r.position.x - region.x, r.position.z - region.z);
        expect(d, `${placement} ${r.id}`).toBeLessThanOrEqual(region.radius);
      }
    }
  });

});

// The theme of a session in the fixture, for the region test.
function themeOf(id) {
  return summaries.find((s) => s.id === id).theme;
}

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

describe('describeWorld arrangement method', () => {
  const positionsOf = (records) => records.map((r) => [r.id, r.position]).sort(([a], [b]) => (a < b ? -1 : 1));

  it('uses the line arrangement when no method is given', () => {
    expect(positionsOf(recordsOf(summaries, mapping))).toEqual(positionsOf(recordsOf(summaries, mapping, 'line')));
  });

  it('gives every session a position under every method', () => {
    for (const method of METHOD_NAMES) {
      const records = recordsOf(summaries, mapping, method);
      expect(records.length, method).toBe(summaries.length);
      for (const r of records) expect(Number.isFinite(r.position.x) && Number.isFinite(r.position.z), method).toBe(true);
    }
  });

  it('changes only the positions when the method changes, not the type, height or style', () => {
    const line = recordsOf(summaries, mapping, 'line');
    for (const method of ['force', 'hash-slots', 'sampling']) {
      const other = recordsOf(summaries, mapping, method);
      for (let i = 0; i < line.length; i++) {
        const a = line.find((r) => r.id === other[i].id);
        expect({ ...other[i], position: null }).toEqual({ ...a, position: null });
      }
    }
  });

  it('rejects an unknown method', () => {
    expect(() => recordsOf(summaries, mapping, 'circle')).toThrow(/unknown arrangement method/);
  });

  it('rejects an unknown placement method', () => {
    expect(() => recordsOf(summaries, mapping, 'line', 'spiral')).toThrow(/unknown placement method/);
  });
});
