import { describe, expect, it } from 'vitest';
import {
  dateRange, dateShade, encodeObjects, HEIGHT_MAX, HEIGHT_MIN, heightFor, middleDate,
} from '../../../src/client/core/encode.js';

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

describe('middleDate', () => {
  it('is the mean of the sessions\' dates', () => {
    expect(middleDate([{ date: '2026-01-01' }, { date: '2026-01-05' }])).toBe('2026-01-03');
  });
});

describe('encodeObjects', () => {
  const object = (id, theme, date, impact, count = 1) => ({
    id, theme, date, impact, count, weight: impact * count,
    sessions: Array.from({ length: count }, () => ({ date })),
  });
  const objects = [object('a', 'Code', '2026-01-01', 5, 3), object('b', 'Code', '2026-03-01', 1), object('t', 'Garden', '2026-02-01', 3)];
  const palettes = new Map([['Code', { name: 'c', hue: 40, chroma: 0.1, turn: 0 }], ['Garden', { name: 'g', hue: 140, chroma: 0.1, turn: 0 }]]);
  const encoded = new Map(encodeObjects(objects, (theme) => (theme === 'Garden' ? 'tree' : 'building'), palettes).map((o) => [o.id, o]));

  it('gives the height from importance, and the shade from the date on one scale for the whole world', () => {
    expect(encoded.get('a').height).toBeGreaterThan(encoded.get('b').height);
    expect(encoded.get('a').shade).toBe(0);
    expect(encoded.get('b').shade).toBe(1);
    expect(encoded.get('t').shade).toBeCloseTo(31 / 59);
  });

  it('gives each Object its theme\'s palette entry and type, and makes the most prominent building a landmark', () => {
    expect(encoded.get('t')).toMatchObject({ type: 'tree', palette: palettes.get('Garden') });
    expect(encoded.get('a').landmark).toBe(true);
    expect(encoded.get('b').landmark).toBe(false);
  });
});
