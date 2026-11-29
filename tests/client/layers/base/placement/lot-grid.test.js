import { describe, expect, it } from 'vitest';
import { latticeGrid } from '../../../../../src/client/layers/base/placement/lot-grid.js';
import { hashId, place, radiusOf } from '../../../../../src/client/layers/base/placement/shared.js';

const region = { x: 3, z: -2, radius: 9 };
const regions = new Map([['Data', region]]);

describe('latticeGrid (A)', () => {
  it('puts every Object on a lattice anchored at the region centre, one cell apart', () => {
    const sessions = [{ id: 'a', theme: 'Data' }, { id: 'b', theme: 'Data' }, { id: 'c', theme: 'Data' }];
    const fp = new Map([['a', { w: 2, d: 2 }], ['b', { w: 1, d: 1 }], ['c', { w: 1.5, d: 1 }]]);
    const cell = 2 * Math.max(...sessions.map((s) => radiusOf(fp.get(s.id))));
    const { positions, problems } = place(sessions, regions, fp, latticeGrid);
    expect(problems).toEqual([]);
    for (const p of positions.values()) {
      const i = (p.x - region.x) / cell;
      const j = (p.z - region.z) / cell;
      expect(i).toBeCloseTo(Math.round(i), 9);
      expect(j).toBeCloseTo(Math.round(j), 9);
    }
  });

  it('gives a lone session the same position on every run', () => {
    const one = [{ id: 'solo', theme: 'Data' }];
    const fp = new Map([['solo', { w: 1, d: 1 }]]);
    const first = latticeGrid(one, regions, fp).positions.get('solo');
    expect(latticeGrid(one, regions, fp).positions.get('solo')).toEqual(first);
  });

  it('moves the second session to the next free cell when both hash to the same cell', () => {
    // Every Object is 1 x 1, so the cell is sqrt(2) and the usable cells are the lattice points whose centre is at
    // least one radius inside the region. Find two IDs that hash to the same start index among them.
    const r = radiusOf({ w: 1, d: 1 });
    const cell = 2 * r;
    const M = Math.ceil(region.radius / cell) + 1;
    let n = 0;
    for (let i = -M; i <= M; i++) {
      for (let j = -M; j <= M; j++) {
        if (Math.hypot(i * cell, j * cell) + r <= region.radius + 1e-9) n++;
      }
    }
    const byStart = new Map();
    let pair = null;
    for (let k = 0; k < 10000 && !pair; k++) {
      const id = `s-${k}`;
      const start = hashId(id) % n;
      if (byStart.has(start)) pair = [byStart.get(start), id];
      else byStart.set(start, id);
    }
    expect(pair).not.toBeNull();

    const fp = new Map(pair.map((id) => [id, { w: 1, d: 1 }]));
    const sessions = pair.map((id) => ({ id, theme: 'Data' }));
    const { positions, problems } = place(sessions, regions, fp, latticeGrid);
    expect(problems).toEqual([]);
    expect(positions.size).toBe(2);
    const [p, q] = pair.map((id) => positions.get(id));
    expect(p).not.toEqual(q);
  });

  it('reports a footprint that cannot fit any cell of its region', () => {
    const fp = new Map([['huge', { w: 30, d: 30 }]]);
    const { positions, problems } = latticeGrid([{ id: 'huge', theme: 'Data' }], regions, fp);
    expect(positions.size).toBe(0);
    expect(problems).toEqual([{ id: 'huge', problem: 'footprint does not fit in its region' }]);
  });

  it('sizes the cell from the Objects that fit, so one that cannot fit does not spread the others apart', () => {
    const sessions = [{ id: 'huge', theme: 'Data' }, { id: 'ok', theme: 'Data' }];
    const fp = new Map([['huge', { w: 30, d: 30 }], ['ok', { w: 1, d: 1 }]]);
    const { positions } = latticeGrid(sessions, regions, fp);
    const alone = latticeGrid([{ id: 'ok', theme: 'Data' }], regions, fp).positions.get('ok');
    expect(positions.get('ok')).toEqual(alone);
  });
});
