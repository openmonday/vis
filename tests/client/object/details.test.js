import { describe, expect, it } from 'vitest';
import {
  dateRange, dateShade, detailFor, HEIGHT_MAX, HEIGHT_MIN, heightFor, typeFor,
} from '../../../src/client/object/details.js';

describe('heightFor', () => {
  it('gives a higher height for a higher impact, inside the fixed range', () => {
    expect(heightFor(1)).toBe(HEIGHT_MIN);
    expect(heightFor(5)).toBe(HEIGHT_MAX);
    for (let i = 1; i < 5; i++) expect(heightFor(i + 1)).toBeGreaterThan(heightFor(i));
  });

  it('rejects an impact outside 1 to 5', () => {
    expect(() => heightFor(0)).toThrow();
    expect(() => heightFor(6)).toThrow();
    expect(() => heightFor(2.5)).toThrow();
  });
});

describe('dateShade', () => {
  const region = { minDate: '2026-01-01', maxDate: '2026-01-11' };

  it('gives the earliest date 0 and the latest date 1', () => {
    expect(dateShade('2026-01-01', region)).toBe(0);
    expect(dateShade('2026-01-11', region)).toBe(1);
  });

  it('places a date by its position in the region range', () => {
    expect(dateShade('2026-01-06', region)).toBeCloseTo(0.5);
    expect(dateShade('2026-01-03', region)).toBeCloseTo(0.2);
  });

  it('gives the middle shade when every session in the region has the same date', () => {
    const one = { minDate: '2026-03-14', maxDate: '2026-03-14' };
    expect(dateShade('2026-03-14', one)).toBe(0.5);
  });

  it('is not fixed to a window: the same date in a wider range gets a different shade', () => {
    const wider = { minDate: '2025-01-01', maxDate: '2026-01-11' };
    expect(dateShade('2026-01-06', wider)).not.toBeCloseTo(dateShade('2026-01-06', region));
  });
});

describe('dateRange', () => {
  it('returns the earliest and latest date of the region', () => {
    expect(dateRange(['2026-03-02', '2026-01-09', '2026-02-20'])).toEqual({
      minDate: '2026-01-09', maxDate: '2026-03-02',
    });
  });

  it('refuses an empty region', () => {
    expect(() => dateRange([])).toThrow();
  });
});

describe('detailFor', () => {
  it('gives height from impact and shade from date', () => {
    const region = { minDate: '2026-01-01', maxDate: '2026-01-03' };
    const d = detailFor({ date: '2026-01-02', impact: 5 }, region);
    expect(d).toEqual({ height: HEIGHT_MAX, shade: 0.5 });
  });
});

describe('typeFor', () => {
  const mapping = { types: ['tree', 'building'], themes: { Gardening: 'tree', Odd: 'castle' } };

  it('returns the type a theme maps to', () => {
    expect(typeFor('Gardening', mapping)).toEqual({ type: 'tree', error: null });
  });

  it('reports a theme that names a type not in types, and gives no type', () => {
    const r = typeFor('Odd', mapping);
    expect(r.type).toBeNull();
    expect(r.error).toMatch(/not in types/);
  });

  it('reports a theme with no entry, and gives no type', () => {
    const r = typeFor('Cooking', mapping);
    expect(r.type).toBeNull();
    expect(r.error).toMatch(/no Object type/);
  });
});
