import { describe, expect, it } from 'vitest';
import { PLACEMENT_NAMES, placeObjects } from '../../../../../src/client/layers/base/placement/index.js';
import { placeInRegion } from '../../../../../src/client/layers/base/placement/line.js';
import { fitsRegion, overlaps, radiusOf } from '../../../../../src/client/layers/base/placement/shared.js';

// Two regions, well apart, with Objects of different footprints.
const sessions = [
  { id: 'a-1', theme: 'A', date: '2026-01-02' },
  { id: 'a-2', theme: 'A', date: '2026-01-01' },
  { id: 'a-3', theme: 'A', date: '2026-01-03' },
  { id: 'b-1', theme: 'B', date: '2026-02-01' },
  { id: 'b-2', theme: 'B', date: '2026-02-02' },
];
const regions = new Map([
  ['A', { x: 0, z: 0, radius: 4 }],
  ['B', { x: 20, z: 0, radius: 3 }],
]);
const footprints = new Map(sessions.map((s, i) => [s.id, { w: 0.6 + 0.2 * (i % 3), d: 0.6 }]));

describe('placeObjects', () => {
  it('names the line placement and the three object-position algorithms', () => {
    expect(PLACEMENT_NAMES).toEqual(['line', 'lot-grid', 'object-force', 'rejection']);
  });

  it('line gives the same positions as placeInRegion, one region at a time', () => {
    const { positions, problems } = placeObjects('line', sessions, regions, footprints);
    expect(problems).toEqual([]);
    const expected = placeInRegion(sessions.filter((s) => s.theme === 'A'), regions.get('A'));
    for (const [id, p] of expected) expect(positions.get(id)).toEqual(p);
  });

  it.each(['lot-grid', 'object-force', 'rejection'])('%s keeps every Object inside its region and apart from the others', (method) => {
    const { positions, problems } = placeObjects(method, sessions, regions, footprints);
    const placed = sessions.filter((s) => positions.has(s.id));
    expect(placed.length + problems.length).toBe(sessions.length);
    for (const s of placed) {
      expect(fitsRegion(positions.get(s.id), radiusOf(footprints.get(s.id)), regions.get(s.theme))).toBe(true);
    }
    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i];
        const b = placed[j];
        expect(overlaps(positions.get(a.id), radiusOf(footprints.get(a.id)),
          positions.get(b.id), radiusOf(footprints.get(b.id)))).toBe(false);
      }
    }
  });

  it('throws on an unknown method', () => {
    expect(() => placeObjects('spiral', sessions, regions, footprints)).toThrow(/unknown placement method/);
  });

  it('reports an Object too big for its region, and does not place it', () => {
    const big = new Map(footprints);
    big.set('a-1', { w: 20, d: 20 });
    for (const method of ['lot-grid', 'object-force', 'rejection']) {
      const { positions, problems } = placeObjects(method, sessions, regions, big);
      expect(positions.has('a-1'), method).toBe(false);
      expect(problems.find((p) => p.id === 'a-1'), method).toBeDefined();
    }
  });
});
