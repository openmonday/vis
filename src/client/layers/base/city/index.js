// The city plan: the layout of the world. Each theme region becomes one district of the city: a quarter of blocks for a
// theme of buildings, a park for a theme of trees. The districts tile one rectangle (treemap.js), so no ground is left
// over between them, and the gaps the tiling leaves are the roads and canals that separate the theme regions. Inside a
// district, the plan places every Object (blocks.js, park.js); a district too small for its Objects is grown and the
// tiling done again, until every Object has a place.
//
// Input: nodes [{ id, theme, type, w, d, date }] in id order. Output: plain data, the same on every run:
//   placements  Map<id, { x, z, turn, toRoad }>: the Object positions, the way each building faces, and its street side
//   districts   [{ label, kind, rect }]: one per theme, kind 'blocks' or 'park'
//   blocks      [{ label, rect, yard }]: the blocks of building districts, and the yard behind their rows
//   ponds       [{ label, ring }]: the water in parks
//   canals      [{ minX, maxX, minZ, maxZ }]: the water between quays
//   network     [{ kind, path: [a, b], bridge }]: every road, lane and path, cut at its junctions (network.js)
//   city        the rectangle inside the outer road; bounds: the plate, outer road and margin included
// Pure: no DOM, no three.js.
import { hashString } from '../../../world/hash.js';
import { compareText } from '../../../world/text.js';
import { planBlocks } from './blocks.js';
import { CANAL_WATER, HOUSE_GAP, MARGIN, ROADS, SETBACK, TREE_SPACING, YARD, BLOCK_LENGTH } from './dimensions.js';
import { buildNetwork } from './network.js';
import { planPark } from './park.js';
import { binaryTreemap, SIDES } from './treemap.js';

const ATTEMPTS = 80;
const SHRINK_ROUNDS = 8;
const BLOCK_FILL = 0.84;       // a district of blocks whose rows are emptier than this is shrunk
const PARK_FILL = 0.4;         // a park whose trees cover less than this is shrunk
const BRIDGE_SPACING = 7;      // about one bridge this far apart along a canal
const BRIDGE_END = 1.2;        // no bridge this close to either end of a canal
const ASPECT = 1.2;            // the city is a little wider than it is deep
const MAIN_CANAL = { districts: 3, length: 10 };
const SIDE_CANAL = { districts: 6, length: 9 };

const byDate = (a, b) => compareText(a.date ?? '', b.date ?? '') || compareText(a.id, b.id);

// The area a district first asks for, from its Objects. The plan grows it when that is not enough.
function firstArea(kind, items) {
  if (kind === 'park') {
    return items.reduce((sum, { w }) => sum + (w * TREE_SPACING) ** 2, 0) * 1.35 + 4;
  }
  const frontage = items.reduce((sum, { w }) => sum + w + HOUSE_GAP, 0);
  const pair = 2 * (Math.max(...items.map(({ d }) => d)) + SETBACK) + YARD;
  const lane = ROADS.lane.width;
  const perArea = (2 / (pair + lane)) * (BLOCK_LENGTH / (BLOCK_LENGTH + lane));
  return (frontage / perArea) * 1.08 + 2;
}

const gapOf = (kind) => (kind === 'canal'
  ? { kind, width: CANAL_WATER + 2 * ROADS.quay.width, reach: ROADS.quay.width / 2 }
  : { kind: 'road', road: kind, width: ROADS[kind].width, reach: ROADS[kind].width / 2 });

// Which gap each split leaves: the first split of a city of three or more districts is a canal, and in a bigger city
// the first split on one bank is a second canal running into it. The splits near the top are avenues; the rest streets.
function gapRule(count) {
  let rootAxis = null;
  let sideCanal = false;
  return ({ depth, axis, length, sides }) => {
    if (depth === 0) {
      rootAxis = axis;
      sideCanal = false;
      if (count >= MAIN_CANAL.districts && length >= MAIN_CANAL.length) return gapOf('canal');
    }
    const onBank = SIDES.some((side) => sides[side].water);
    if (depth === 1 && !sideCanal && onBank && axis !== rootAxis && count >= SIDE_CANAL.districts
      && length >= SIDE_CANAL.length) {
      sideCanal = true;
      return gapOf('canal');
    }
    return gapOf(depth <= 1 ? 'avenue' : 'street');
  };
}

function groupsOf(nodes) {
  const byTheme = new Map();
  for (const node of nodes) {
    if (!byTheme.has(node.theme)) byTheme.set(node.theme, { label: node.theme, type: node.type, items: [] });
    byTheme.get(node.theme).items.push(node);
  }
  return [...byTheme.values()].map((group) => {
    const kind = group.type === 'tree' ? 'park' : 'blocks';
    const items = group.items.sort(byDate);
    return { ...group, kind, items, seed: hashString(`district:${group.label}`), value: firstArea(kind, items) };
  });
}

function planDistrict(group, rect, sides) {
  const plan = group.kind === 'park' ? planPark : planBlocks;
  return plan({ rect, sides, items: group.items, seed: group.seed });
}

// The ways a split adds: its road, or a canal's two quay roads and its water.
function splitWays({ axis, at, gap, rect, sides }, bounds) {
  const along = axis === 'x' ? ['minZ', 'maxZ'] : ['minX', 'maxX'];
  const from = rect[along[0]] - sides[along[0]].reach;
  const to = rect[along[1]] + sides[along[1]].reach;
  const line = (offset, kind) => ({
    kind,
    path: axis === 'x'
      ? [{ x: at + offset, z: from }, { x: at + offset, z: to }]
      : [{ x: from, z: at + offset }, { x: to, z: at + offset }],
  });
  if (gap.kind !== 'canal') return { ways: [line(0, gap.road)], water: [] };
  const quay = CANAL_WATER / 2 + ROADS.quay.width / 2;
  // The water runs on past the ends of the split: under the outer road to the edge of the plate, or under a quay road
  // into the canal it meets. Beside an ordinary road it stops at the kerb.
  const reachOut = (side) => {
    if (sides[side].ring) return Math.abs(bounds[side] - rect[side]);
    if (sides[side].water) return 2 * sides[side].reach + 0.01;
    return 0;
  };
  const lo = rect[along[0]] - reachOut(along[0]);
  const hi = rect[along[1]] + reachOut(along[1]);
  const water = axis === 'x'
    ? { minX: at - CANAL_WATER / 2, maxX: at + CANAL_WATER / 2, minZ: lo, maxZ: hi }
    : { minX: lo, maxX: hi, minZ: at - CANAL_WATER / 2, maxZ: at + CANAL_WATER / 2 };
  return { ways: [line(-quay, 'quay'), line(quay, 'quay')], water: [water] };
}

// One try at the whole plan with the districts' current areas. The gaps take some of the rectangle, so the tiling is
// measured once and done again at the size that gives the districts the area they ask for.
function attempt(groups) {
  const total = groups.reduce((sum, { value }) => sum + value, 0);
  const ring = { reach: ROADS.avenue.width / 2, water: false, ring: true };
  const sides = Object.fromEntries(SIDES.map((side) => [side, ring]));
  const ordered = [...groups].sort((a, b) => b.value - a.value || compareText(a.label, b.label));
  let scale = 1.25;
  let tiling = null;
  let city = null;
  for (let pass = 0; pass < 3; pass++) {
    const width = Math.sqrt(total * scale * ASPECT);
    const height = Math.sqrt((total * scale) / ASPECT);
    city = { minX: -width / 2, maxX: width / 2, minZ: -height / 2, maxZ: height / 2 };
    tiling = binaryTreemap(ordered, city, sides, gapRule(groups.length));
    const leafArea = tiling.leaves.reduce((sum, { rect }) => sum + (rect.maxX - rect.minX) * (rect.maxZ - rect.minZ), 0);
    scale *= total / leafArea;
  }
  const plans = tiling.leaves.map(({ item, rect, sides: around }) => ({
    group: item, rect, sides: around, result: planDistrict(item, rect, around),
  }));
  return { city, splits: tiling.splits, plans };
}

// Grows every district that could not place its Objects. Returns true when none failed.
function growFailed(plan) {
  const failed = plan.plans.filter(({ result }) => !result.ok);
  for (const { group, result } of failed) {
    const asked = group.kind === 'park'
      ? group.items.length
      : group.items.reduce((sum, { w }) => sum + w + HOUSE_GAP, 0);
    group.value *= Math.max(1.08, Math.min(1.8, 1 + (result.missing / asked) * 1.2));
  }
  return failed.length === 0;
}

// The bridges over one canal: about one every BRIDGE_SPACING along it, each where a street meets a quay when one is
// near, so the street crosses the water and runs on.
function bridgesOver({ axis, at, rect }, ways) {
  const quay = CANAL_WATER / 2 + ROADS.quay.width / 2;
  const [lo, hi] = axis === 'x' ? [rect.minZ, rect.maxZ] : [rect.minX, rect.maxX];
  const across = (p) => (axis === 'x' ? p.x : p.z);
  const along = (p) => (axis === 'x' ? p.z : p.x);
  const landings = [];
  for (const way of ways) {
    if (way.kind === 'quay' || way.kind === 'path') continue;
    for (const end of [way.path[0], way.path.at(-1)]) {
      const s = along(end);
      if (s < lo + BRIDGE_END || s > hi - BRIDGE_END) continue;
      if (Math.abs(across(end) - (at - quay)) < 1e-6 || Math.abs(across(end) - (at + quay)) < 1e-6) {
        landings.push({ s, kind: way.kind });
      }
    }
  }
  const count = Math.max(1, Math.round((hi - lo) / BRIDGE_SPACING));
  const reach = (hi - lo) / (2 * count);
  const chosen = [];
  for (let k = 0; k < count; k++) {
    const target = lo + (hi - lo) * (k + 0.5) / count;
    const near = landings.filter(({ s }) => Math.abs(s - target) <= reach)
      .sort((a, b) => Math.abs(a.s - target) - Math.abs(b.s - target))[0];
    const bridge = near ?? { s: target, kind: 'street' };
    if (chosen.every(({ s }) => Math.abs(s - bridge.s) > 2.5)) chosen.push(bridge);
  }
  return chosen.map(({ s, kind }) => ({
    kind,
    path: axis === 'x' ? [{ x: at - quay, z: s }, { x: at + quay, z: s }] : [{ x: s, z: at - quay }, { x: s, z: at + quay }],
  }));
}

export function planCity(nodes) {
  if (nodes.length === 0) {
    const empty = { minX: -2, maxX: 2, minZ: -2, maxZ: 2 };
    return { placements: new Map(), districts: [], blocks: [], ponds: [], canals: [], network: [], city: empty, bounds: empty };
  }
  const groups = groupsOf(nodes);
  let plan = null;
  for (let tries = 0; tries < ATTEMPTS && !plan; tries++) {
    const next = attempt(groups);
    if (growFailed(next)) plan = next;
  }
  if (!plan) throw new Error('the city plan found no place for every Object');

  // Then shrink the districts that leave too much ground empty, one round at a time. A round that makes any district
  // fail is undone, and the districts it shrank keep their size from then on.
  const fixed = new Set();
  for (let round = 0; round < SHRINK_ROUNDS; round++) {
    const loose = plan.plans.filter(({ group, result }) => !fixed.has(group.label)
      && result.fill < (group.kind === 'park' ? PARK_FILL : BLOCK_FILL));
    if (!loose.length) break;
    const before = new Map(groups.map((group) => [group, group.value]));
    for (const { group, result } of loose) {
      const target = group.kind === 'park' ? PARK_FILL : BLOCK_FILL;
      group.value *= Math.max(0.8, Math.min(0.96, result.fill / target));
    }
    const next = attempt(groups);
    if (next.plans.every(({ result }) => result.ok)) {
      plan = next;
      continue;
    }
    for (const [group, value] of before) group.value = value;
    for (const { group } of loose) fixed.add(group.label);
  }

  const roadWidth = ROADS.avenue.width;
  const outer = {
    minX: plan.city.minX - roadWidth / 2, maxX: plan.city.maxX + roadWidth / 2,
    minZ: plan.city.minZ - roadWidth / 2, maxZ: plan.city.maxZ + roadWidth / 2,
  };
  const bounds = {
    minX: outer.minX - roadWidth / 2 - MARGIN, maxX: outer.maxX + roadWidth / 2 + MARGIN,
    minZ: outer.minZ - roadWidth / 2 - MARGIN, maxZ: outer.maxZ + roadWidth / 2 + MARGIN,
  };
  const ways = [{
    kind: 'avenue',
    path: [{ x: outer.minX, z: outer.minZ }, { x: outer.maxX, z: outer.minZ }, { x: outer.maxX, z: outer.maxZ },
      { x: outer.minX, z: outer.maxZ }, { x: outer.minX, z: outer.minZ }],
  }];
  const canals = [];
  for (const split of plan.splits) {
    const { ways: more, water } = splitWays(split, bounds);
    ways.push(...more);
    canals.push(...water);
  }
  const placements = new Map();
  const districts = [];
  const blocks = [];
  const ponds = [];
  for (const { group, rect, result } of [...plan.plans].sort((a, b) => compareText(a.group.label, b.group.label))) {
    districts.push({ label: group.label, kind: group.kind, rect });
    for (const placement of result.placements) {
      const { id, ...rest } = placement;
      placements.set(id, rest);
    }
    for (const block of result.blocks ?? []) blocks.push({ label: group.label, ...block });
    for (const ring of result.ponds ?? []) ponds.push({ label: group.label, ring });
    for (const street of result.streets ?? []) ways.push(street);
    for (const path of result.paths ?? []) ways.push({ kind: 'path', path });
  }
  for (const split of plan.splits) if (split.gap.kind === 'canal') ways.push(...bridgesOver(split, ways));
  return { placements, districts, blocks, ponds, canals, network: buildNetwork(ways, canals), city: plan.city, bounds };
}
