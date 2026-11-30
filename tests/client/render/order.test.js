import { describe, expect, it } from 'vitest';
import { orderParts } from '../../../src/client/render/order.js';
import { P, camV, setViewport } from '../../../src/client/render/projection.js';

// The pairwise ordering the painter used before order.js: every pair is compared. Kept here as the reference.
function pairwiseOrder(items, V, project) {
  if (items.length < 2) return items;
  const depthOf = (p) => p[0] * V[0] + p[1] * V[1] + p[2] * V[2];
  if (items.some((item) => !item.fp)) return items.slice().sort((a, b) => depthOf(a.at) - depthOf(b.at));
  const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
  const g = norm([V[0], V[1], 0]), pp = [-g[1], g[0]], N = items.length;
  const geo = items.map((item) => {
    const pg = item.fp.map((q) => [q[0] * pp[0] + q[1] * pp[1], q[0] * g[0] + q[1] * g[1]]);
    const ps = pg.map((q) => q[0]);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (const q of item.fp) for (const z of [0, item.z1]) {
      const [X, Y] = project(q[0], q[1], z);
      x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
    }
    return { pg, p0: Math.min(...ps), p1: Math.max(...ps), dep: pg.reduce((a, q) => a + q[1], 0) / pg.length, sb: [x0, y0, x1, y1] };
  });
  const gAt = (pg, pm) => {
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < pg.length; i++) {
      const [p1, g1] = pg[i], [p2, g2] = pg[(i + 1) % pg.length];
      if ((p1 - pm) * (p2 - pm) <= 0 && p1 !== p2) {
        const gg = g1 + (g2 - g1) * (pm - p1) / (p2 - p1);
        lo = Math.min(lo, gg); hi = Math.max(hi, gg);
      }
    }
    return lo > hi ? pg.reduce((a, q) => a + q[1], 0) / pg.length : (lo + hi) / 2;
  };
  const after = Array.from({ length: N }, () => []), indeg = new Array(N).fill(0);
  for (let i = 0; i < N; i++) for (let j = i + 1; j < N; j++) {
    const A = geo[i], B = geo[j];
    if (A.sb[2] < B.sb[0] || B.sb[2] < A.sb[0] || A.sb[3] < B.sb[1] || B.sb[3] < A.sb[1]) continue;
    const lo = Math.max(A.p0, B.p0), hi = Math.min(A.p1, B.p1);
    if (hi - lo < 1e-4) continue;
    const pm = (lo + hi) / 2, ga = gAt(A.pg, pm), gb = gAt(B.pg, pm);
    if (Math.abs(ga - gb) < 1e-6) continue;
    if (ga < gb) { after[i].push(j); indeg[j]++; } else { after[j].push(i); indeg[i]++; }
  }
  const done = new Array(N).fill(false), out = [];
  for (let n = 0; n < N; n++) {
    let best = -1;
    for (let i = 0; i < N; i++) if (!done[i] && indeg[i] === 0 && (best < 0 || geo[i].dep < geo[best].dep)) best = i;
    if (best < 0) for (let i = 0; i < N; i++) if (!done[i] && (best < 0 || geo[i].dep < geo[best].dep)) best = i;
    done[best] = true; out.push(items[best]);
    for (const j of after[best]) indeg[j]--;
  }
  return out;
}

// A seeded generator, so a failure can be replayed.
function generator(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

// Random footprints: rotated rectangles and triangles on the ground, some on a half-unit grid so that ties and touching
// edges come up. `flat` sets every height to zero, which makes many depths equal.
function randomItems(rnd, n, { spread, grid, flat }) {
  const q = (v) => (grid ? Math.round(v * 2) / 2 : v);
  return Array.from({ length: n }, (_, i) => {
    const cx = q(rnd() * spread), cy = q(rnd() * spread);
    const turn = rnd() * Math.PI, hw = q(0.2 + rnd() * 1.5), hd = q(0.2 + rnd() * 1.5);
    const c = Math.cos(turn), s = Math.sin(turn);
    const corners = rnd() < 0.3
      ? [[-hw, -hd], [hw, -hd], [0, hd]]
      : [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]];
    const fp = corners.map(([a, b]) => [cx + a * c - b * s, cy + a * s + b * c]);
    const z1 = flat ? 0 : q(rnd() * 5);
    const at = [cx, cy, z1 / 2];
    return { id: i, fp, z1, at };
  });
}

const ids = (list) => list.map((item) => item.id);

describe('orderParts', () => {
  // The camera's own view and projection, as the painter uses them.
  setViewport({ width: 900, height: 600, dpr: 1, yaw: -35, pitch: 33, target: [5, 5], bounds: { minX: 0, maxX: 10, minZ: 0, maxZ: 10 }, zoom: 1 });
  const V = camV();

  it('matches the pairwise ordering on random footprints, with the real projection', () => {
    const rnd = generator(12345);
    for (let trial = 0; trial < 300; trial++) {
      const n = 2 + Math.floor(rnd() * 60);
      const items = randomItems(rnd, n, { spread: 4 + rnd() * 12, grid: trial % 3 === 0, flat: trial % 4 === 0 });
      expect(ids(orderParts(items, V, P)), `trial ${trial}`).toEqual(ids(pairwiseOrder(items, V, P)));
    }
  });

  it('matches the pairwise ordering for other view directions and a linear projection', () => {
    const rnd = generator(777);
    const project = (x, y, z) => [x * 0.8 - y * 0.6 + z * 0.1, x * 0.3 + y * 0.9 - z * 0.7];
    for (let trial = 0; trial < 200; trial++) {
      const t = rnd() * Math.PI * 2, p = 0.2 + rnd() * 1.2;
      const V = [Math.cos(t) * Math.cos(p), Math.sin(t) * Math.cos(p), Math.sin(p)];
      const items = randomItems(rnd, 2 + Math.floor(rnd() * 80), { spread: 3 + rnd() * 20, grid: trial % 2 === 0, flat: false });
      expect(ids(orderParts(items, V, project)), `trial ${trial}`).toEqual(ids(pairwiseOrder(items, V, project)));
    }
  });

  it('matches the pairwise ordering on dense sets, where many footprints overlap and cycles can form', () => {
    const rnd = generator(99);
    for (let trial = 0; trial < 40; trial++) {
      const items = randomItems(rnd, 80 + trial, { spread: 2, grid: false, flat: false });
      expect(ids(orderParts(items, V, P)), `trial ${trial}`).toEqual(ids(pairwiseOrder(items, V, P)));
    }
  });

  it('keeps the depth fallback when an item has no footprint', () => {
    const rnd = generator(5);
    const items = randomItems(rnd, 20, { spread: 8, grid: false, flat: false });
    items[7] = { id: 7, at: items[7].at, z1: 1 };
    expect(ids(orderParts(items, V, P))).toEqual(ids(pairwiseOrder(items, V, P)));
  });

  it('returns short lists as they are', () => {
    const one = [{ id: 0, fp: [[0, 0], [1, 0], [1, 1]], z1: 1, at: [0, 0, 0] }];
    expect(orderParts(one, V, P)).toBe(one);
    expect(orderParts([], V, P)).toEqual([]);
  });

  it('agrees on a tall box behind a small one that overlap on screen', () => {
    // The small one stands in front (nearer the viewer along the ground), so it must come later in the order.
    const back = { id: 'back', fp: [[0, 0], [2, 0], [2, 2], [0, 2]], z1: 4, at: [1, 1, 2] };
    const front = { id: 'front', fp: [[1.5, 1.5], [2.5, 1.5], [2.5, 2.5], [1.5, 2.5]], z1: 1, at: [2, 2, 0.5] };
    expect(ids(orderParts([front, back], V, P))).toEqual(ids(pairwiseOrder([front, back], V, P)));
  });
});
