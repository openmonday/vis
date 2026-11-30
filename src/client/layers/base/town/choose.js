// Which town, and which square of it, the world is laid out on. Pure: no DOM, no three.js.
//
// The sessions are one distribution (how many themes of each kind, how many sessions in each), a town is another (how
// many buildings and trees, where). They never match, and the sessions bend to fit: every building of the town holds
// at least one session, so a town may have no more buildings than there are sessions of building themes; sessions
// are joined into Objects (world/aggregate.js groupToCount) until there is one per building. Trees bend both ways:
// a wood is thinned to as many trees as there are sessions to hold, and sessions are joined when there are more.
//
// Among the windows that can be fitted, the best shows as much of its town as it can (a whole town is the best
// composition there is), joins sessions about as much as their own topics would (the natural count), and keeps some
// water and some green in view.
import { countIn, cropTown } from './crop.js';

const SIZES = 14;        // window sizes tried, from the whole town down
const LEAST = 0.35;      // the smallest window, as a share of the town's side
const STEPS = 5;         // window positions tried along each axis
const PROBES = 9;        // sample points along each axis, to see how much water and green a window holds

function insideRings(rings, [px, pz]) {
  let hit = false;
  for (const ring of rings) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i], [xj, zj] = ring[j];
      if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) hit = !hit;
    }
  }
  return hit;
}

// The share of a window that is water, and the share that is green.
function mixOf(town, box) {
  let water = 0, green = 0, total = 0;
  for (let i = 0; i < PROBES; i++) {
    for (let j = 0; j < PROBES; j++) {
      const p = [box.minX + ((i + 0.5) / PROBES) * (box.maxX - box.minX), box.minZ + ((j + 0.5) / PROBES) * (box.maxZ - box.minZ)];
      total += 1;
      if ((town.water ?? []).some((polygon) => insideRings(polygon, p))) water += 1;
      else if ((town.lawns ?? []).some(({ rings }) => insideRings(rings, p))) green += 1;
    }
  }
  return { water: water / total, green: green / total };
}

// The town with only its `count` buildings nearest its middle: for a world with fewer sessions of buildings than any
// window holds buildings, so that every building drawn still holds one.
function keepNearest(town, count) {
  if (town.buildings.length <= count) return town;
  const n = town.buildings.length;
  const mid = town.focus ?? [town.buildings.reduce((s, b) => s + b.c[0], 0) / n, town.buildings.reduce((s, b) => s + b.c[1], 0) / n];
  const near = (b) => Math.hypot(b.c[0] - mid[0], b.c[1] - mid[1]);
  return { ...town, buildings: [...town.buildings].sort((a, b) => near(a) - near(b)).slice(0, count) };
}

// demand: { buildingSessions, buildingThemes, naturalBuildings, treeSessions, treeThemes }.
// Returns { town (cropped), buildings, trees, score } for the best window of all the towns. A window fits when it
// holds no fewer buildings than themes of buildings and no more than their sessions, and enough trees for the themes
// of trees. When none fits, the window with the fewest buildings over the sessions is taken, and only as many of its
// buildings as there are sessions are kept. Throws when no town has trees enough for the themes of trees.
export function chooseTown(towns, demand) {
  const { buildingSessions, buildingThemes, naturalBuildings, treeSessions, treeThemes } = demand;
  const natural = buildingSessions / Math.max(1, naturalBuildings);
  let best = null, fallback = null;
  for (const town of towns) {
    for (let k = 0; k < SIZES; k++) {
      const share = 1 - ((1 - LEAST) * k) / (SIZES - 1);
      const half = town.half * share;
      const range = town.half - half;
      const offsets = range < 1e-6 ? [0] : Array.from({ length: STEPS }, (_, i) => -range + (2 * range * i) / (STEPS - 1));
      for (const cx of offsets) {
        for (const cz of offsets) {
          const box = { minX: cx - half, maxX: cx + half, minZ: cz - half, maxZ: cz + half };
          const { buildings, trees } = countIn(town, box);
          if (buildings < buildingThemes || trees < treeThemes) continue;
          const window = { cx, cz, half };
          if (buildings > buildingSessions) {
            const over = buildings - buildingSessions;
            if (!fallback || over < fallback.over || (over === fallback.over && share > fallback.share)) {
              fallback = { over, share, source: town, window, trees: Math.min(trees, treeSessions) };
            }
            continue;
          }
          const joined = buildingSessions / Math.max(1, buildings);
          const plain = 2 * share * share
            - (buildingSessions ? 0.5 * Math.abs(Math.log(joined / natural)) : 0)
            - 0.2 * Math.hypot(cx, cz) / town.half;
          // Water and green add at most 0.6: a window that cannot win with them is not sampled.
          if (best && plain + 0.6 <= best.score + 1e-9) continue;
          const { water, green } = mixOf(town, box);
          const score = plain + (water > 0.04 ? 0.3 : 0) + (green > 0.1 ? 0.3 : 0);
          if (!best || score > best.score + 1e-9) {
            best = { score, source: town, window, buildings, trees: Math.min(trees, treeSessions) };
          }
        }
      }
    }
  }
  if (best) return { town: cropTown(best.source, best.window), buildings: best.buildings, trees: best.trees, score: best.score };
  if (fallback) {
    return {
      town: keepNearest(cropTown(fallback.source, fallback.window), buildingSessions),
      buildings: buildingSessions, trees: fallback.trees, score: -Infinity,
    };
  }
  throw new Error(`no town has room for ${buildingThemes} themes of buildings and ${treeThemes} themes of trees`);
}
