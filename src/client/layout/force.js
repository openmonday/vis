// Placement (B): force-directed layout. Within each theme region, Objects start on a spiral and are moved by a
// fixed number of ticks: a pull toward the region's centre, a collision push that keeps circles apart, and a clamp
// that keeps every Object inside its region. Written by the project, with no dependency. The structure follows
// d3-force: a spiral start, a cooling factor (alpha) that falls from 1 to ALPHA_MIN, and a fixed tick count.
// There is no timer, so the result is the same on every run. Pure: no DOM, no three.js.

import { EPS, distance, fitsRegion, hashId, overlaps, radiusOf, sessionsByTheme } from './placement.js';

export const TICKS = 300;        // fixed, so the layout is the same on every run
export const ALPHA_MIN = 0.001;  // alpha falls geometrically from 1 to this over TICKS (as in d3-force)
export const PULL = 0.1;         // pull toward the region centre per tick, scaled by alpha
export const LEGALIZE_PASSES = 10000; // collision-only passes after the ticks
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// Moves p back inside the disc an Object of radius r may occupy in region.
function clamp(p, r, region) {
  const dx = p.x - region.x;
  const dz = p.z - region.z;
  const d = Math.hypot(dx, dz);
  const max = region.radius - r;
  if (d <= max) return;
  p.x = region.x + (dx / d) * max;
  p.z = region.z + (dz / d) * max;
}

// One pass over every pair: pushes overlapping pairs apart by half the overlap each. Returns the largest overlap
// found before the push. Mutates the positions in items.
function collide(items, region) {
  let worst = 0;
  const n = items.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const a = items[i];
      const b = items[j];
      const min = a.r + b.r;
      const d = distance(a.p, b.p);
      if (d >= min) continue;
      worst = Math.max(worst, min - d);
      // Two Objects on the same point are pushed along the x axis, which is the same on every run.
      const ux = d > 0 ? (a.p.x - b.p.x) / d : 1;
      const uz = d > 0 ? (a.p.z - b.p.z) / d : 0;
      const push = (min - d) / 2;
      a.p.x += ux * push; a.p.z += uz * push;
      b.p.x -= ux * push; b.p.z -= uz * push;
    }
  }
  for (const it of items) clamp(it.p, it.r, region);
  return worst;
}

// One region. items: [{ id, r, p }] in ID order. Mutates the positions in items.
function settle(items, region, theme) {
  const n = items.length;
  // Start on a spiral (Vogel's sunflower layout). The turn offset comes from the theme label, so regions start differently.
  const offset = (hashId(theme) / 2 ** 32) * 2 * Math.PI;
  items.forEach((it, i) => {
    const rad = region.radius * 0.8 * Math.sqrt((i + 0.5) / n);
    const angle = i * GOLDEN_ANGLE + offset;
    it.p = { x: region.x + rad * Math.cos(angle), z: region.z + rad * Math.sin(angle) };
    clamp(it.p, it.r, region);
  });

  // The ticks: pull toward the centre, then the collision push. The pull fades with alpha.
  const decay = ALPHA_MIN ** (1 / TICKS);
  let alpha = 1;
  for (let t = 0; t < TICKS; t++) {
    alpha *= decay;
    for (const it of items) {
      it.p.x += (region.x - it.p.x) * PULL * alpha;
      it.p.z += (region.z - it.p.z) * PULL * alpha;
    }
    collide(items, region);
  }

  // The pull leaves a small overlap at the end. Legalize with collisions only, until none is left or the pass
  // limit is reached. Any overlap still left is caught by the check in forceLayout.
  for (let pass = 0; pass < LEGALIZE_PASSES; pass++) {
    if (collide(items, region) <= EPS) break;
  }
}

export function forceLayout(sessions, regions, footprints) {
  const positions = new Map();
  const problems = [];

  for (const { theme, sessions: group } of sessionsByTheme(sessions)) {
    const region = regions.get(theme);
    const items = [];
    for (const s of group) {
      const r = radiusOf(footprints.get(s.id));
      if (r > region.radius + EPS) problems.push({ id: s.id, problem: 'footprint does not fit in its region' });
      else items.push({ id: s.id, r, p: null });
    }
    if (items.length === 0) continue;
    settle(items, region, theme);

    // The ticks may leave a small overlap. Keep each Object only if it fits and clears the ones kept before it,
    // in ID order; report the rest.
    const kept = [];
    for (const it of items) {
      if (!fitsRegion(it.p, it.r, region)) {
        problems.push({ id: it.id, problem: 'footprint does not fit in its region' });
      } else if (kept.some((k) => overlaps(it.p, it.r, k.p, k.r))) {
        problems.push({ id: it.id, problem: 'overlaps another Object after settling' });
      } else {
        kept.push(it);
        positions.set(it.id, { x: it.p.x, z: it.p.z });
      }
    }
  }
  return { positions, problems };
}
