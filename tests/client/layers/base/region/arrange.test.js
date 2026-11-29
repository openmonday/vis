import { describe, expect, it } from 'vitest';
import { arrangeRegions, DEFAULT_METHOD, METHOD_NAMES, regionRadius } from '../../../../../src/client/layers/base/region/index.js';
import { arrangeRegions as arrangeLine } from '../../../../../src/client/layers/base/region/line.js';
import { FIXTURE, hardChecks } from './shared-checks.js';

describe('arrangeRegions interface', () => {
  it('lists the methods, with line as the default and method A not yet present', () => {
    expect(METHOD_NAMES).toEqual(['line', 'force', 'hash-slots', 'sampling']);
    expect(DEFAULT_METHOD).toBe('line');
  });

  it('uses the line arrangement when no method is given', () => {
    const plain = arrangeRegions(FIXTURE);
    const line = arrangeRegions(FIXTURE, 'line');
    expect([...plain]).toEqual([...line]);
    const direct = arrangeLine(FIXTURE.map((r) => ({ label: r.label, count: r.count })));
    expect([...plain]).toEqual([...direct]);
  });

  it('throws on an unknown method name, and names the choices', () => {
    expect(() => arrangeRegions(FIXTURE, 'circle')).toThrow(/unknown arrangement method "circle"/);
  });

  it('throws when two regions share a label', () => {
    expect(() => arrangeRegions([{ label: 'A', count: 1, area: 1 }, { label: 'A', count: 2, area: 2 }])).toThrow(/twice/);
  });

  it('throws when a region has no area', () => {
    expect(() => arrangeRegions([{ label: 'A', count: 1, area: 0 }], 'force')).toThrow(/area above zero/);
  });

  it('gives a larger circle to a region with more area (scenario 5)', () => {
    expect(regionRadius(25)).toBeGreaterThan(regionRadius(4));
    expect(regionRadius(4 * Math.PI)).toBeCloseTo(2);
  });
});

hardChecks('line');
