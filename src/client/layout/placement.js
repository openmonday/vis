// The placement interface. Every Object-position algorithm sits behind place(): it takes the sessions, the theme
// regions and the footprint of each Object, runs one algorithm, and checks the result before returning it.
// Positions are { x, z } on the ground plane, in world units. Pure: no DOM, no three.js.
//
// An Object's footprint is a rectangle { w, d } centred on its position. Algorithms use the circle that
// circumscribes it, so that a check does not depend on the Object's spin.
//
// Inputs:
//   sessions:   [{ id, theme }]. Each id is unique.
//   regions:    Map<theme, { x, z, radius }>. The circle each theme region occupies.
//   footprints: Map<id, { w, d }>. Every session needs one.
// Output: { positions: Map<id, { x, z }>, problems: [{ id, problem }] }. A session that cannot be placed is in
// problems and has no position. Positions are sorted by id, and problems too.

import { hashString } from '../object/style.js';

// Float tolerance for the fit and overlap checks.
export const EPS = 1e-9;

// Radius of the circle that contains the footprint's rectangle, whatever its rotation.
export function radiusOf({ w, d }) {
  return Math.sqrt((w / 2) ** 2 + (d / 2) ** 2);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

// True when an Object of radius r at p lies inside the region circle.
export function fitsRegion(p, r, region) {
  return distance(p, region) + r <= region.radius + EPS;
}

// True when two Objects of radius rp and rq at p and q share ground.
export function overlaps(p, rp, q, rq) {
  return distance(p, q) < rp + rq - EPS;
}

// The 32-bit FNV-1a hash of an ID or a theme label. Used by algorithms to pick a starting point.
export const hashId = hashString;

// Compares strings by code unit, so the same input always gives the same order.
export const compareText = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

// Checks the inputs. Programmer errors throw. A session whose theme has no region is not an error: it is reported.
function checkInputs(sessions, regions, footprints) {
  const ids = new Set();
  for (const s of sessions) {
    if (ids.has(s.id)) throw new Error(`duplicate session id "${s.id}"`);
    ids.add(s.id);
    const f = footprints.get(s.id);
    if (!f || !(f.w > 0) || !(f.d > 0) || !Number.isFinite(f.w) || !Number.isFinite(f.d)) {
      throw new Error(`session "${s.id}" needs a footprint { w, d } with positive sizes`);
    }
  }
  for (const [theme, r] of regions) {
    if (!(r.radius > 0) || !Number.isFinite(r.radius) || !Number.isFinite(r.x) || !Number.isFinite(r.z)) {
      throw new Error(`region "${theme}" needs { x, z, radius } with a positive radius`);
    }
  }
}

// Runs one algorithm and checks its result. algorithm: (sessions, regions, footprints) => { positions, problems }.
// Sessions whose theme has no region are reported and never reach the algorithm.
export function place(sessions, regions, footprints, algorithm) {
  if (typeof algorithm !== 'function') throw new Error('place needs an algorithm function');
  checkInputs(sessions, regions, footprints);

  const problems = [];
  const eligible = [];
  for (const s of sessions) {
    if (regions.has(s.theme)) eligible.push(s);
    else problems.push({ id: s.id, problem: `theme "${s.theme}" has no region` });
  }

  const result = algorithm(eligible, regions, footprints);
  const radius = (id) => radiusOf(footprints.get(id));
  const themeOf = new Map(sessions.map((s) => [s.id, s.theme]));
  const region = (id) => regions.get(themeOf.get(id));

  // Check the result: every position must fit its region, and no two may overlap.
  // A position that breaks a rule is moved to problems, so an algorithm cannot hide a bad placement.
  const checked = new Map();
  const ordered = [...result.positions.keys()].sort(compareText);
  for (const id of ordered) {
    const p = result.positions.get(id);
    if (!fitsRegion(p, radius(id), region(id))) {
      problems.push({ id, problem: 'footprint does not fit in its region' });
      continue;
    }
    const clash = [...checked].find(([other, q]) => overlaps(p, radius(id), q, radius(other)));
    if (clash) {
      problems.push({ id, problem: `overlaps the Object of session "${clash[0]}"` });
      continue;
    }
    checked.set(id, p);
  }
  for (const pr of result.problems) problems.push(pr);

  return {
    positions: new Map([...checked].sort(([a], [b]) => compareText(a, b))),
    problems: problems.sort((a, b) => compareText(a.id, b.id) || compareText(a.problem, b.problem)),
  };
}

// Groups sessions by theme, with labels and IDs in code-unit order. Shared by the algorithms.
export function sessionsByTheme(sessions) {
  const byTheme = new Map();
  for (const s of sessions) {
    if (!byTheme.has(s.theme)) byTheme.set(s.theme, []);
    byTheme.get(s.theme).push(s);
  }
  return [...byTheme.keys()].sort(compareText).map((theme) => ({
    theme,
    sessions: byTheme.get(theme).sort((a, b) => compareText(a.id, b.id)),
  }));
}
