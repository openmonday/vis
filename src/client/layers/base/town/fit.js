// The town plan: the layout of the world on a real town (a town template, scripts/towns/from-scene.mjs). The town's
// streets, squares, water and green are kept as they are; its buildings and trees are the places the Objects take.
// Pure: no DOM, no three.js. The same input always gives the same plan.
//
// Every building and every tree drawn holds an Object: the town is chosen and its sessions joined so the counts match
// (choose.js, world/aggregate.js groupToCount). The town has a centre (its focus). The heaviest theme of buildings
// takes the buildings nearest it, its old town; the other themes take the rest in wedges round the centre, so each
// theme stays in one piece of the town. Inside a theme, the most prominent Objects take the places nearest the
// centre, and the tallest the largest buildings. The Objects of type tree take the town's trees the same way, the
// trees thinned evenly to as many as there are Objects.
//
// Returns the same shape as the city plan (city/index.js), with `town` added for the ground and the details:
//   town: { ground: {...polygons}, routes, boats, attribution }
// or null when the counts do not match: more Objects of type building than buildings, or of type tree than trees.
import { compareText } from '../../../world/text.js';
import { townOutline } from './outline.js';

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

// Splits places, sorted by angle round the focus, into consecutive runs of the given sizes. The cut starts at the
// widest gap between neighbouring angles, so no run wraps round the back of another.
function wedges(places, focus, sizes) {
  const angle = (p) => Math.atan2(p.at[1] - focus[1], p.at[0] - focus[0]);
  const sorted = places.map((p) => [p, angle(p)]).sort((a, b) => a[1] - b[1] || compareText(a[0].key, b[0].key));
  let start = 0, widest = -1;
  for (let i = 0; i < sorted.length; i++) {
    const next = sorted[(i + 1) % sorted.length][1] + (i + 1 === sorted.length ? 2 * Math.PI : 0);
    if (next - sorted[i][1] > widest) {
      widest = next - sorted[i][1];
      start = (i + 1) % sorted.length;
    }
  }
  const ring = [...sorted.slice(start), ...sorted.slice(0, start)].map(([p]) => p);
  const out = [];
  let at = 0;
  for (const size of sizes) {
    out.push(ring.slice(at, at + size));
    at += size;
  }
  return out;
}

// Gives each item of one theme a place: the items best first, each to the free place with the lowest cost.
function assign(items, places, cost) {
  const free = new Set(places);
  const out = new Map();
  for (const item of items) {
    let best = null, bestCost = Infinity;
    for (const place of free) {
      const c = cost(item, place);
      if (c < bestCost || (c === bestCost && compareText(place.key, best.key) < 0)) {
        best = place;
        bestCost = c;
      }
    }
    free.delete(best);
    out.set(item.id, best);
  }
  return out;
}

const byScore = (a, b) => (b.score ?? 0) - (a.score ?? 0) || compareText(a.id, b.id);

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

  // Buildings: the ones nearest the centre go to the heaviest theme, the rest in wedges. With as many Objects as
  // buildings, every building is taken.
  const places = whole.map((b, i) => ({ key: `b${String(i).padStart(4, '0')}`, at: b.c, b, size: Math.sqrt(b.L * b.W) }))
    .sort((a, b) => dist(a.at, focus) - dist(b.at, focus) || compareText(a.key, b.key));
  const taken = places.slice(0, buildingNodes.length);
  const buildingThemes = themesOf(buildingNodes);
  const groups = new Map();
  if (buildingThemes.length) {
    const [core, ...rest] = buildingThemes;
    groups.set(core.label, taken.slice(0, core.items.length));
    const parts = wedges(taken.slice(core.items.length), focus, rest.map(({ items }) => items.length));
    rest.forEach(({ label }, i) => groups.set(label, parts[i]));
  }
  const tallest = Math.max(1e-6, ...buildingNodes.map(({ height = 1 }) => height));
  const placeOf = new Map();
  for (const { label, items } of buildingThemes) {
    const got = assign(items, groups.get(label), (item, place) => dist(place.at, focus)
      - 1.6 * place.size * ((item.height ?? 1) / tallest));
    for (const [id, place] of got) placeOf.set(id, place);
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
  const treeParts = wedges(chosen, focus, treeThemes.map(({ items }) => items.length));
  treeThemes.forEach(({ label, items }, i) => {
    groups.set(label, treeParts[i]);
    for (const [id, place] of assign(items, treeParts[i], (_, p) => dist(p.at, focus))) {
      // A tree with room round it grows to fill it: a thinned wood keeps its cover with fewer, larger crowns.
      const room = Math.min(...chosen.filter((other) => other !== place).map((other) => dist(other.at, place.at)), Infinity);
      const width = items.find((item) => item.id === id).w ?? 1;
      const grow = Number.isFinite(room) ? Math.max(1, Math.min(GROW_MOST, (room * 1.05) / width)) : 1;
      placements.set(id, { x: place.at[0], z: place.at[1], turn: 0, toRoad: null, grow });
    }
  });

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
