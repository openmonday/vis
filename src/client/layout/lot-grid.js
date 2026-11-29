// Placement (A): the position grid. Each session hashes its ID to one cell of a lattice inside its theme region,
// and takes the next free cell if that one is taken. Pure: no DOM, no three.js.
//
// The lattice is anchored at the region's centre. Its cell is twice the largest footprint radius of the input,
// so any two cells are far enough apart for any two Objects not to overlap. A cell is usable by an Object when the
// Object's circle fits inside the region from that cell's centre.

import { EPS, hashId, radiusOf, sessionsByTheme } from './placement.js';

// Returns the usable cells of one region for an Object of radius r, nearest to the centre first.
// Ties are broken by lattice index, so the order is the same on every run.
function usableCells(region, r, cell) {
  const M = Math.ceil(region.radius / cell) + 1;
  const cells = [];
  for (let i = -M; i <= M; i++) {
    for (let j = -M; j <= M; j++) {
      const dx = i * cell;
      const dz = j * cell;
      const d = Math.hypot(dx, dz);
      if (d + r <= region.radius + EPS) cells.push({ i, j, d, x: region.x + dx, z: region.z + dz });
    }
  }
  cells.sort((a, b) => a.d - b.d || a.i - b.i || a.j - b.j);
  return cells;
}

export function latticeGrid(sessions, regions, footprints) {
  const positions = new Map();
  const problems = [];
  if (sessions.length === 0) return { positions, problems };

  const radii = new Map(sessions.map((s) => [s.id, radiusOf(footprints.get(s.id))]));
  // The cell is sized from the Objects that fit their region, so one that cannot fit does not make every cell too big.
  const fitting = sessions.filter((s) => radii.get(s.id) <= regions.get(s.theme).radius + EPS);
  const cell = 2 * Math.max(0, ...fitting.map((s) => radii.get(s.id)));

  for (const { theme, sessions: group } of sessionsByTheme(sessions)) {
    const region = regions.get(theme);
    const taken = new Set();
    for (const s of group) {
      const r = radii.get(s.id);
      if (r > region.radius + EPS) {
        problems.push({ id: s.id, problem: 'footprint does not fit in its region' });
        continue;
      }
      const cells = usableCells(region, r, cell);
      if (cells.length === 0) {
        problems.push({ id: s.id, problem: 'footprint does not fit in its region' });
        continue;
      }
      const start = hashId(s.id) % cells.length;
      let placed = null;
      for (let k = 0; k < cells.length && !placed; k++) {
        const c = cells[(start + k) % cells.length];
        const key = `${c.i},${c.j}`;
        if (!taken.has(key)) {
          taken.add(key);
          placed = { x: c.x, z: c.z };
        }
      }
      if (placed) positions.set(s.id, placed);
      else problems.push({ id: s.id, problem: 'no free cell in its region' });
    }
  }
  return { positions, problems };
}
