// The town plan: the layout of the world on a real town (a town template, scripts/towns/from-scene.mjs). The town's
// streets, squares, water and green are kept as they are; its buildings and trees are the places the Objects take.
// Pure: no DOM, no three.js. The same input always gives the same plan.
//
// Every building and every tree drawn holds an Object: the town is chosen and its sessions joined so the counts match
// (choose.js, world/aggregate.js groupToCount). The themes split the town into compact regions (regions.js), the
// heaviest theme of buildings in the old town at its centre and the others round it. Inside a region, the most
// important Objects take the largest buildings nearest its middle. The Objects of type tree take the town's trees
// the same way, the trees thinned evenly to as many as there are Objects.
//
// Returns the same shape as the city plan (city/index.js), with `town` added for the ground and the details:
//   town: { ground: {...polygons}, routes, boats, attribution }
// or null when the counts do not match: more Objects of type building than buildings, or of type tree than trees.
import { compareText } from '../../../world/text.js';
import { townOutline } from './outline.js';
import { dealByRank, partition } from './regions.js';

const MARGIN = 0.9;            // open ground round the plot, as in the city plan
const GROW_MOST = 1.7;         // the most a session's tree grows to fill the room round it

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// The nearest point of the town's streets and squares to p, as a direction from p: the way a building faces.
function towardStreet(p, edges) {
  let best = null;
  for (const [a, b] of edges) {
    const dx = b[0] - a[0], dz = b[1] - a[1];
    const length2 = dx * dx + dz * dz;
    const t = length2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length2)) : 0;
    const q = [a[0] + dx * t, a[1] + dz * t];
    const d = dist(p, q);
    if (!best || d < best.d) best = { d, q };
  }
  if (!best || best.d < 1e-6) return null;
  return { x: (best.q[0] - p[0]) / best.d, z: (best.q[1] - p[1]) / best.d };
}

function edgesOf(polygons) {
  const edges = [];
  for (const polygon of polygons) {
    for (const ring of polygon) {
      for (let i = 0; i < ring.length; i++) edges.push([ring[i], ring[(i + 1) % ring.length]]);
    }
  }
  return edges;
}

// The most important first: the tallest (height says importance, world/object-details.js), then the most prominent.
const byScore = (a, b) => (b.height ?? 0) - (a.height ?? 0) || (b.score ?? 0) - (a.score ?? 0) || compareText(a.id, b.id);

// The themes of one kind in the order they take their places: the heaviest first.
function themesOf(nodes) {
  const byTheme = new Map();
  for (const node of nodes) {
    if (!byTheme.has(node.theme)) byTheme.set(node.theme, []);
    byTheme.get(node.theme).push(node);
  }
  return [...byTheme].map(([label, items]) => ({
    label, items: items.sort(byScore), weight: items.reduce((sum, { score = 0 }) => sum + score, 0),
  })).sort((a, b) => b.weight - a.weight || compareText(a.label, b.label));
}

const boxOf = (points, grow = 0) => {
  const xs = points.map((p) => p[0]), zs = points.map((p) => p[1]);
  return { minX: Math.min(...xs) - grow, maxX: Math.max(...xs) + grow, minZ: Math.min(...zs) - grow, maxZ: Math.max(...zs) + grow };
};

// The town's centre: the middle of its whole buildings, unless the template names one.
function focusOf(town, buildings) {
  if (town.focus) return town.focus;
  const n = buildings.length || 1;
  return [buildings.reduce((s, b) => s + b.c[0], 0) / n, buildings.reduce((s, b) => s + b.c[1], 0) / n];
}

// nodes: [{ id, theme, type, score, height, w }]: the Objects, `w` being a tree's crown width. town: the template.
export function planTown(nodes, town) {
  const whole = town.buildings.filter((b) => !b.cut);
  const focus = focusOf(town, whole);
  const buildingNodes = nodes.filter(({ type }) => type !== 'tree');
  const treeNodes = nodes.filter(({ type }) => type === 'tree');
  if (buildingNodes.length > whole.length || treeNodes.length > town.trees.length) return null;

  // Buildings: every building is taken. The themes split the town into regions (regions.js), and inside each the most
  // important Objects take the largest buildings nearest its middle.
  const places = whole.map((b, i) => ({ key: `b${String(i).padStart(4, '0')}`, at: b.c, b, size: b.L * b.W }));
  const buildingThemes = themesOf(buildingNodes);
  const groups = partition(places, buildingThemes.map(({ label, items }) => ({ label, count: items.length })), focus);
  const placeOf = new Map();
  for (const { label, items } of buildingThemes) {
    for (const [id, place] of dealByRank(items, groups.get(label))) placeOf.set(id, place);
  }

  const edges = edgesOf([...town.roads, ...town.walk, ...town.paths]);
  const placements = new Map();
  for (const node of buildingNodes) {
    const { b } = placeOf.get(node.id);
    placements.set(node.id, {
      x: b.c[0], z: b.c[1], turn: Math.atan2(b.ax[1], b.ax[0]), toRoad: towardStreet(b.c, edges),
      footprint: { w: b.L, d: b.W }, outline: townOutline(b),
    });
  }

  // Trees: thinned evenly to as many as there are Objects of type tree. The first is the one nearest the centre; each
  // next one is the tree farthest from all those chosen, so the woods keep their shape with fewer, larger trees.
  const candidates = town.trees.map((at, i) => ({ key: `t${String(i).padStart(4, '0')}`, at }));
  const chosen = [];
  if (treeNodes.length) {
    const far = candidates.map(() => Infinity);
    let next = candidates.reduce((best, c, i) => (dist(c.at, focus) < dist(candidates[best].at, focus) ? i : best), 0);
    while (chosen.length < treeNodes.length) {
      chosen.push(candidates[next]);
      let pick = -1;
      for (let i = 0; i < candidates.length; i++) {
        far[i] = Math.min(far[i], dist(candidates[i].at, candidates[next].at));
        if (far[i] > 0 && (pick < 0 || far[i] > far[pick])) pick = i;
      }
      if (pick < 0) break;
      next = pick;
    }
  }
  if (chosen.length < treeNodes.length) return null;
  const treeThemes = themesOf(treeNodes);
  const woods = partition(chosen, treeThemes.map(({ label, items }) => ({ label, count: items.length })), focus);
  for (const { label, items } of treeThemes) {
    groups.set(label, woods.get(label));
    for (const [id, place] of dealByRank(items, woods.get(label))) {
      // A tree with room round it grows to fill it: a thinned wood keeps its cover with fewer, larger crowns.
      const room = Math.min(...chosen.filter((other) => other !== place).map((other) => dist(other.at, place.at)), Infinity);
      const width = items.find((item) => item.id === id).w ?? 1;
      const grow = Number.isFinite(room) ? Math.max(1, Math.min(GROW_MOST, (room * 1.05) / width)) : 1;
      placements.set(id, { x: place.at[0], z: place.at[1], turn: 0, toRoad: null, grow });
    }
  }

  const kinds = new Map(nodes.map(({ theme, type }) => [theme, type === 'tree' ? 'park' : 'blocks']));
  const core = buildingThemes[0]?.label ?? null;
  const districts = [...groups].filter(([, list]) => list.length).map(([label, list]) => ({
    label, kind: kinds.get(label), core: label === core, rect: boxOf(list.map(({ at }) => at), 1),
  })).sort((a, b) => compareText(a.label, b.label));

  const half = town.half;
  const city = { minX: -half, maxX: half, minZ: -half, maxZ: half };
  const bounds = { minX: -half - MARGIN, maxX: half + MARGIN, minZ: -half - MARGIN, maxZ: half + MARGIN };
  return {
    placements, districts, blocks: [], plazas: [], ponds: [], canals: [], network: [], city, bounds,
    focus: { x: focus[0], z: focus[1] },
    town: {
      name: town.name,
      attribution: town.attribution,
      ground: {
        lawns: town.lawns, roads: town.roads, walk: town.walk, paths: town.paths, water: town.water, sand: town.sand,
        quay: town.quay, quayShade: town.quayShade, markings: town.markings, centerlines: town.centerlines,
      },
      routes: town.routes,
      boats: town.boats,
    },
  };
}
