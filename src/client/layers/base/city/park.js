// A district of trees: a park. A path winds through it from road to road (two cross in a big one), a big park keeps a
// pond, and the trees stand in one dense wood grown out from the middle, so the open lawn is left at the edges. Trunks
// never share ground; crowns may touch. Pure: no DOM, no three.js.
import { seededRandom } from '../../../world/hash.js';
import { PARK_PATH_MIN, ROADS, TREE_SPACING } from './dimensions.js';

const EPS = 1e-9;
const RANDOM_TRIES = 24;    // random candidate spots per tree, on top of the spots beside the trees already standing
const RING_STEPS = 10;      // spots tried round each standing tree
const POND_AREA = 70;       // a park at least this big keeps a pond
const STEP = 0.6;           // sample spacing along a winding path
const FRONTIER = 40;        // the trees placed last, round which the next one is tried

function distanceToSegment(p, a, b) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = dx * dx + dz * dz;
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / length)) : 0;
  return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
}

export function distanceToPath(p, path) {
  let best = Infinity;
  for (let i = 1; i < path.length; i++) best = Math.min(best, distanceToSegment(p, path[i - 1], path[i]));
  return best;
}

// A gentle S through the park along one axis, running on at both ends to the roads beyond. along: 'x' or 'z'.
function windingPath(rect, sides, along, swing) {
  const [lo, hi] = along === 'x' ? [rect.minX, rect.maxX] : [rect.minZ, rect.maxZ];
  const [crossLo, crossHi] = along === 'x' ? [rect.minZ, rect.maxZ] : [rect.minX, rect.maxX];
  const [before, after] = along === 'x' ? [sides.minX.reach, sides.maxX.reach] : [sides.minZ.reach, sides.maxZ.reach];
  const middle = (crossLo + crossHi) / 2;
  const length = hi - lo;
  const point = (s, c) => (along === 'x' ? { x: s, z: c } : { x: c, z: s });
  const path = [point(lo - before, middle)];
  const steps = Math.max(2, Math.ceil(length / STEP));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    path.push(point(lo + length * t, middle + swing * Math.sin(2 * Math.PI * t)));
  }
  path.push(point(hi + after, middle));
  return path;
}

// A pond: an irregular round, on the side of the main path where its swing leaves the most room.
function pondOf(rect, along, swing, random) {
  const lengthU = along === 'x' ? rect.maxX - rect.minX : rect.maxZ - rect.minZ;
  const lengthV = along === 'x' ? rect.maxZ - rect.minZ : rect.maxX - rect.minX;
  const rv = Math.min(lengthV * 0.17, 2.2);
  const ru = Math.min(rv * 1.5, lengthU * 0.16);
  // A quarter of the way along, the path has swung out to the middle + swing; the pond sits in the wider ground below.
  const u = lengthU * 0.25;
  const v = (lengthV / 2 + swing) / 2;
  const centre = along === 'x'
    ? { x: rect.minX + u, z: rect.minZ + v } : { x: rect.minX + v, z: rect.minZ + u };
  const [rx, rz] = along === 'x' ? [ru, rv] : [rv, ru];
  const ring = [];
  const wobble = Array.from({ length: 3 }, () => random() * Math.PI * 2);
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const k = 1 + 0.07 * Math.sin(2 * a + wobble[0]) + 0.05 * Math.sin(3 * a + wobble[1]) + 0.03 * Math.sin(5 * a + wobble[2]);
    ring.push({ x: centre.x + Math.cos(a) * rx * k, z: centre.z + Math.sin(a) * rz * k });
  }
  return { centre, rx: rx * 1.16, rz: rz * 1.16, ring };
}

// A grid of cells, so a candidate spot only meets the trees near it.
function spatialGrid(cell) {
  const cells = new Map();
  const key = (i, j) => `${i},${j}`;
  return {
    add(tree) {
      const k = key(Math.floor(tree.x / cell), Math.floor(tree.z / cell));
      if (!cells.has(k)) cells.set(k, []);
      cells.get(k).push(tree);
    },
    near(x, z) {
      const i = Math.floor(x / cell);
      const j = Math.floor(z / cell);
      const out = [];
      for (let a = i - 1; a <= i + 1; a++) for (let b = j - 1; b <= j + 1; b++) out.push(...(cells.get(key(a, b)) ?? []));
      return out;
    },
  };
}

// rect, sides, seed: as planBlocks. items: [{ id, w }], the trees. Returns { ok: true, placements, paths, ponds } or
// { ok: false, missing } with the number of trees that found no room.
export function planPark({ rect, sides, items, seed, focus = null }) {
  const random = seededRandom(seed);
  const width = rect.maxX - rect.minX;
  const height = rect.maxZ - rect.minZ;
  const along = width >= height ? 'x' : 'z';
  const lengthU = Math.max(width, height);
  const lengthV = Math.min(width, height);
  const half = ROADS.path.width / 2;
  const paths = [];
  const swing = Math.min(lengthV * 0.14, 0.9);
  if (lengthU >= PARK_PATH_MIN) paths.push(windingPath(rect, sides, along, swing));
  if (lengthV >= PARK_PATH_MIN * 1.4) paths.push(windingPath(rect, sides, along === 'x' ? 'z' : 'x', Math.min(lengthU * 0.1, 0.7)));
  const ponds = width * height >= POND_AREA && lengthV >= 6 ? [pondOf(rect, along, paths.length ? swing : 0, random)] : [];

  // The wood grows from a point between the park's middle and the side nearest the centre of the city, so the oldest
  // and largest trees stand toward the town and the open lawn is left at the far edge.
  const middle = { x: (rect.minX + rect.maxX) / 2, z: (rect.minZ + rect.maxZ) / 2 };
  const toward = focus
    ? { x: Math.max(rect.minX + width * 0.3, Math.min(rect.maxX - width * 0.3, focus.x)),
      z: Math.max(rect.minZ + height * 0.3, Math.min(rect.maxZ - height * 0.3, focus.z)) }
    : middle;
  const centre = { x: (middle.x + toward.x) / 2, z: (middle.z + toward.z) / 2 };
  const widest = Math.max(...items.map(({ w }) => w));
  const grid = spatialGrid(widest * TREE_SPACING + EPS);
  const placed = [];
  const free = (x, z, r) => {
    if (x - r * 0.55 < rect.minX || x + r * 0.55 > rect.maxX || z - r * 0.55 < rect.minZ || z + r * 0.55 > rect.maxZ) return false;
    for (const other of grid.near(x, z)) if (Math.hypot(other.x - x, other.z - z) < r + other.r - EPS) return false;
    for (const { centre: c, rx, rz } of ponds) {
      if (((x - c.x) / (rx + r * 0.5)) ** 2 + ((z - c.z) / (rz + r * 0.5)) ** 2 < 1) return false;
    }
    for (const path of paths) if (distanceToPath({ x, z }, path) < half + r * 0.6) return false;
    return true;
  };
  // Grown from the middle: of the free spots, the one nearest the centre (in the park's own proportions) wins, with a
  // little randomness so the edge of the wood is ragged.
  const score = (x, z) => Math.hypot((x - centre.x) / width, (z - centre.z) / height) + random() * 0.08;
  // The best trees first, so they take the ground nearest where the wood starts.
  const ordered = [...items].sort((a, b) => (b.score ?? 0) - (a.score ?? 0) || b.w - a.w
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  let lost = 0;
  const placements = [];
  for (const item of ordered) {
    const r = (item.w / 2) * TREE_SPACING;
    const candidates = [];
    for (let i = 0; i < RANDOM_TRIES; i++) {
      candidates.push([rect.minX + random() * width, rect.minZ + random() * height]);
    }
    // The wood grows outward, so the trees placed last are the ones at its edge.
    for (const other of placed.slice(-FRONTIER)) {
      const reach = (r + other.r) * 1.02;
      const turn = random() * Math.PI * 2;
      for (let k = 0; k < RING_STEPS; k++) {
        const a = turn + (k / RING_STEPS) * Math.PI * 2;
        candidates.push([other.x + Math.cos(a) * reach, other.z + Math.sin(a) * reach]);
      }
    }
    if (!placed.length) candidates.push([centre.x, centre.z]);
    let best = null;
    for (const [x, z] of candidates) {
      if (!free(x, z, r)) continue;
      const s = score(x, z);
      if (!best || s < best.s) best = { x, z, s };
    }
    if (!best) {
      lost += 1;
      continue;
    }
    const tree = { x: best.x, z: best.z, r };
    placed.push(tree);
    grid.add(tree);
    placements.push({ id: item.id, x: best.x, z: best.z, turn: 0, toRoad: null });
  }
  if (lost) return { ok: false, missing: lost };
  // How much of the park the trunks' rings cover: a dense wood is about 0.6.
  const covered = placed.reduce((sum, { r }) => sum + Math.PI * r * r, 0);
  return { ok: true, placements, paths, ponds: ponds.map(({ ring }) => ring), fill: covered / (width * height) };
}
