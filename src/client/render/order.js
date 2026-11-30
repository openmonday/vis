// What stands in front of what. Pure: the camera's view direction and the projection are passed in, so this module
// has no DOM and no drawing state. Ported from the painter; the result is the same as the pairwise version it replaced.

// Two things standing on the ground whose footprints are disjoint convex polygons: the one nearer the viewer along
// the ground goes later. Only pairs that overlap on screen are compared; the result is a topological sort, and the
// deeper one wins a tie. Ordering by a single depth point puts a person beside a building behind it.
// items: [{ fp, z1, at }]; view: the camera's direction toward the viewer; project: (x, y, z) -> [X, Y] on screen.
export function orderParts(items, view, project) {
  if (items.length < 2) return items;
  const depth = (p) => p[0] * view[0] + p[1] * view[1] + p[2] * view[2];
  if (items.some((item) => !item.fp)) return items.slice().sort((a, b) => depth(a.at) - depth(b.at));
  const frame = groundFrame(view);
  const geo = items.map((item) => placeOf(item, frame, project));
  const N = items.length;
  // Sweep along screen x: items are visited by their left edge, and only those still open in x are compared.
  const byLeft = Array.from({ length: N }, (_, i) => i).sort((a, b) => geo[a].sb[0] - geo[b].sb[0] || a - b);
  const after = Array.from({ length: N }, () => []), indeg = new Array(N).fill(0);
  let open = [], spare = [];
  for (const b of byLeft) {
    const B = geo[b];
    // Drop the items that end before this one starts: later items start even further right.
    spare.length = 0;
    for (const a of open) if (geo[a].sb[2] >= B.sb[0]) spare.push(a);
    [open, spare] = [spare, open];
    for (const a of open) {
      // Pairs are always taken in index order, as the pairwise comparison did.
      const i = Math.min(a, b), j = Math.max(a, b);
      const side = nearer(geo[i], geo[j]);
      if (side > 0) { after[i].push(j); indeg[j]++; } else if (side < 0) { after[j].push(i); indeg[i]++; }
    }
    open.push(b);
  }
  return topoOrder(items, geo, after, indeg);
}

// The ground frame of a view direction: pp runs across the screen, g toward the viewer.
export function groundFrame(view) {
  const g = norm([view[0], view[1], 0]);
  return { g, pp: [-g[1], g[0]] };
}

// What the order needs to know of one item: its footprint in the ground frame, its extent across the screen, its mean
// depth, and its box on the screen (sb).
export function placeOf(item, { g, pp }, project) {
  const pg = item.fp.map((q) => [q[0] * pp[0] + q[1] * pp[1], q[0] * g[0] + q[1] * g[1]]);
  let p0 = Infinity, p1 = -Infinity;
  for (const q of pg) { if (q[0] < p0) p0 = q[0]; if (q[0] > p1) p1 = q[0]; }
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const q of item.fp) for (const z of [0, item.z1]) {
    const [X, Y] = project(q[0], q[1], z);
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  return { pg, p0, p1, dep: pg.reduce((a, q) => a + q[1], 0) / pg.length, sb: [x0, y0, x1, y1] };
}

// 1 when b stands in front of a (b is drawn later), -1 when a stands in front of b, 0 when neither hides the other.
export function nearer(A, B) {
  if (A.sb[3] < B.sb[1] || B.sb[3] < A.sb[1] || A.sb[2] < B.sb[0] || B.sb[2] < A.sb[0]) return 0;
  const lo = Math.max(A.p0, B.p0), hi = Math.min(A.p1, B.p1);
  if (hi - lo < 1e-4) return 0;
  const pm = (lo + hi) / 2, ga = gAt(A.pg, pm), gb = gAt(B.pg, pm);
  if (Math.abs(ga - gb) < 1e-6) return 0;
  return ga < gb ? 1 : -1;
}

function norm(a) { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); }

// Where the ground line of a footprint crosses the screen line pm, averaged over the crossings.
function gAt(pg, pm) {
  let lo = 1e9, hi = -1e9;
  const n = pg.length;
  for (let i = 0; i < n; i++) {
    const a = pg[i], c = pg[i + 1 === n ? 0 : i + 1];
    const p1 = a[0], g1 = a[1], p2 = c[0], g2 = c[1];
    if ((p1 - pm) * (p2 - pm) <= 0 && p1 !== p2) {
      const gg = g1 + (g2 - g1) * (pm - p1) / (p2 - p1);
      if (gg < lo) lo = gg;
      if (gg > hi) hi = gg;
    }
  }
  return lo > hi ? pg.reduce((s, q) => s + q[1], 0) / n : (lo + hi) / 2;
}

// Takes the nearest ready item each time (ties: the lower index). When a cycle leaves nothing ready, the nearest
// remaining item goes next. Two heaps keyed by (depth, index) make each step logarithmic.
function topoOrder(items, geo, after, indeg) {
  const N = items.length;
  const dep = geo.map((g) => g.dep);
  const less = (a, b) => dep[a] < dep[b] || (dep[a] === dep[b] && a < b);
  const ready = new Heap(less), all = new Heap(less);
  for (let i = 0; i < N; i++) {
    all.push(i);
    if (indeg[i] === 0) ready.push(i);
  }
  const done = new Array(N).fill(false), out = [];
  for (let n = 0; n < N; n++) {
    let best = -1;
    while (ready.size && done[ready.top()]) ready.pop();
    if (ready.size) best = ready.pop();
    else {
      while (done[all.top()]) all.pop(); // a cycle: nearest last
      best = all.pop();
    }
    done[best] = true; out.push(items[best]);
    for (const j of after[best]) if (--indeg[j] === 0 && !done[j]) ready.push(j);
  }
  return out;
}

// A binary heap of item indices under `less`.
class Heap {
  constructor(less) { this.less = less; this.a = []; this.size = 0; }
  top() { return this.a[0]; }
  push(x) {
    const a = this.a, less = this.less;
    let k = this.size++;
    a[k] = x;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (!less(x, a[p])) break;
      a[k] = a[p]; k = p;
    }
    a[k] = x;
  }
  pop() {
    const a = this.a, less = this.less, top = a[0], last = a[--this.size];
    const n = this.size;
    let k = 0;
    while (true) {
      const l = 2 * k + 1, r = l + 1;
      let m = l < n ? l : -1;
      if (r < n && less(a[r], a[l])) m = r;
      if (m < 0 || !less(a[m], last)) break;
      a[k] = a[m]; k = m;
    }
    if (n > 0) a[k] = last;
    return top;
  }
}
