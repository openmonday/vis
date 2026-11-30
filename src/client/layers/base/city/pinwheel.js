// The pinwheel: a rectangle cut into a middle rectangle and four arms that turn round it like the sails of a windmill.
// Pure: no DOM, no three.js.
//
//   +-----------+-----+
//   |     N     |     |
//   +---+-------+  E  |
//   |   |  core |     |
//   | W +-------+-----+
//   |   |     S       |
//   +---+-------------+
//
// Between the core and the arms runs a band `e` wide out to the centreline of the road round it (a road, or a moat
// with its quays), and the arms are parted from it and from one another by roads `2h` wide, whose centrelines carry
// on the four sides of that ring road out to the edge, one from each corner.

// Thicknesses of the four arms (N, E, S, W) for a city W by H, so each arm has its area: each arm's length depends on
// its neighbour's thickness, so they are found together, by a fixed point.
// No arm is thinner than its `least`: an arm that asks for less ground than that gets the rest as open ground.
function thicknesses(W, H, arms, h, least) {
  let [tN, tE, tS, tW] = [0, 0, 0, 0];
  for (let k = 0; k < 80; k++) {
    const lengths = [W - tE - 2 * h, H - tS - 2 * h, W - tW - 2 * h, H - tN - 2 * h];
    if (lengths.some((length) => length <= 0)) return null;
    [tN, tE, tS, tW] = arms.map((area, i) => Math.max(least[i] ?? 0, area / lengths[i]));
  }
  return [tN, tE, tS, tW];
}

// core: the core's area; arms: the areas of the arms N, E, S, W; e: from the core's edge to the centreline of the
// ring road; h: half the width of that road (and of the joints); aspect: the city's width over its depth; least: the
// least thickness of each arm; coreSide: the least side of the core.
// Returns { W, H, core: rect, arms: [rect x4], ring: rect } in a frame centred on the origin. `ring` is the centreline
// of the road round the core.
export function solvePinwheel({ core, arms, e, h, aspect = 1.2, least = [0, 0, 0, 0], coreSide = 0 }) {
  const root = Math.sqrt(aspect);
  const measure = (s) => {
    const W = s * root, H = s / root;
    const t = thicknesses(W, H, arms, h, least);
    if (!t) return null;
    const [tN, tE, tS, tW] = t;
    const cw = W - tW - tE - 2 * (h + e), ch = H - tN - tS - 2 * (h + e);
    if (cw <= 0 || ch <= 0) return null;
    // Too narrow a core counts as too small.
    return { W, H, t, area: Math.min(cw, ch) >= coreSide ? cw * ch : 0 };
  };
  const total = core + arms.reduce((a, b) => a + b, 0);
  let lo = 0;
  let hi = Math.sqrt(total) + 4 * (h + e) + 1;
  while (!measure(hi) || measure(hi).area < core) hi *= 1.5;
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2;
    const m = measure(mid);
    if (m && m.area >= core) hi = mid;
    else lo = mid;
  }
  const { W, H, t: [tN, tE, tS, tW] } = measure(hi);
  const x0 = -W / 2, z0 = -H / 2;
  const ring = { minX: x0 + tW + h, maxX: x0 + W - tE - h, minZ: z0 + tN + h, maxZ: z0 + H - tS - h };
  const coreRect = { minX: ring.minX + e, maxX: ring.maxX - e, minZ: ring.minZ + e, maxZ: ring.maxZ - e };
  const armRects = [
    { minX: x0, maxX: ring.maxX - h, minZ: z0, maxZ: ring.minZ - h },
    { minX: ring.maxX + h, maxX: x0 + W, minZ: z0, maxZ: ring.maxZ - h },
    { minX: ring.minX + h, maxX: x0 + W, minZ: ring.maxZ + h, maxZ: z0 + H },
    { minX: x0, maxX: ring.minX - h, minZ: ring.minZ + h, maxZ: z0 + H },
  ];
  return { W, H, core: coreRect, arms: armRects, ring, city: { minX: x0, maxX: x0 + W, minZ: z0, maxZ: z0 + H } };
}

// Shares items ({ value }) out over `bins` bins, largest first into the bin with the least so far: the longest
// processing time rule. Returns the bins as lists, each in the order its items came.
export function balance(items, bins = 4) {
  const out = Array.from({ length: bins }, () => []);
  const sums = new Array(bins).fill(0);
  const order = items.map((item, i) => [item, i]).sort((a, b) => b[0].value - a[0].value || a[1] - b[1]);
  for (const [item] of order) {
    let k = 0;
    for (let i = 1; i < bins; i++) if (sums[i] < sums[k] - 1e-9) k = i;
    out[k].push(item);
    sums[k] += item.value;
  }
  return out;
}
