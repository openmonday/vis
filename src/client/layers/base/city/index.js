// The city plan: the layout of the world. Each theme region becomes one district of the city: a quarter of blocks for a
// theme of buildings, a park for a theme of trees. Inside a district, the plan places every Object (blocks.js,
// park.js); a district too small for its Objects is grown and the plan done again, until every Object has a place.
//
// The city has a centre, and the Objects that matter most stand nearest it. A city of RING_AT districts or more is
// built round an old town: the heaviest theme of buildings takes a district in the middle, round a plaza, ringed by a
// moat with bridges; the other districts fill four arms that turn round it (pinwheel.js). A smaller city is one
// rectangle tiled by a binary treemap (treemap.js), with a canal through it when it is big enough. In every district,
// the best Objects (by prominence: weight and age) take the places nearest the centre.
//
// Input: nodes [{ id, theme, type, w, d, date, score }] in id order. Output: plain data, the same on every run:
//   placements  Map<id, { x, z, turn, toRoad }>: the Object positions, the way each building faces, and its street side
//   districts   [{ label, kind, rect }]: one per theme, kind 'blocks' or 'park'
//   blocks      [{ label, rect, yard }]: the blocks of building districts, and the yard behind their rows
//   plazas      [{ label, rect }]: the open squares
//   ponds       [{ label, ring }]: the water in parks
//   canals      [{ minX, maxX, minZ, maxZ }]: the water between quays
//   network     [{ kind, path: [a, b], bridge }]: every road, lane and path, cut at its junctions (network.js)
//   city        the rectangle inside the outer road; bounds: the plate, outer road and margin included
//   focus       { x, z }: the centre of the city
// Pure: no DOM, no three.js.
import { hashString } from '../../../world/hash.js';
import { compareText } from '../../../world/text.js';
import { planBlocks } from './blocks.js';
import { CANAL_WATER, HOUSE_GAP, MARGIN, ROADS, SETBACK, TREE_SPACING, YARD, BLOCK_LENGTH } from './dimensions.js';
import { buildNetwork } from './network.js';
import { planPark } from './park.js';
import { balance, solvePinwheel } from './pinwheel.js';
import { binaryTreemap, SIDES } from './treemap.js';

const ATTEMPTS = 80;
const SHRINK_ROUNDS = 8;
const BLOCK_FILL = 0.84;       // a district of blocks whose rows are emptier than this is shrunk
const PARK_FILL = 0.4;         // a park whose trees cover less than this is shrunk
const BRIDGE_SPACING = 7;      // about one bridge this far apart along a canal
const BRIDGE_END = 1.2;        // no bridge this close to either end of a canal
const ASPECT = 1.2;            // the city is a little wider than it is deep
const MAIN_CANAL = { districts: 3, length: 10 };
export const RING_AT = 5;      // a city of this many districts or more is built round an old town
const MOAT_AREA = 140;         // the old town is ringed by water when it asks for this much ground or more
const ARM_LEAST = 4.2;         // the least thickness of an arm: a block with two rows back to back, or a strip of wood
const PLAZA = { area: 30, least: 3.2, most: 5.6, share: 0.42 };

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

// The side of the plaza a district of `area` keeps, and the ground it adds: the square and the lanes round it.
function plazaOf(area) {
  const size = Math.max(PLAZA.least, Math.min(PLAZA.most, Math.sqrt(area) * PLAZA.share));
  return { size, extra: (size + 2 * ROADS.lane.width) ** 2 };
}

const gapOf = (kind) => (kind === 'canal'
  ? { kind, width: CANAL_WATER + 2 * ROADS.quay.width, reach: ROADS.quay.width / 2 }
  : { kind: 'road', road: kind, width: ROADS[kind].width, reach: ROADS[kind].width / 2 });

// Which gap each split of a small city leaves: the first split of a city of three or more districts is a canal when
// it is long enough; the splits near the top are avenues, the rest streets.
function gapRule(count) {
  return ({ depth, length }) => {
    if (depth === 0 && count >= MAIN_CANAL.districts && length >= MAIN_CANAL.length) return gapOf('canal');
    return gapOf(depth <= 1 ? 'avenue' : 'street');
  };
}

function groupsOf(nodes) {
  const byTheme = new Map();
  for (const node of nodes) {
    if (!byTheme.has(node.theme)) byTheme.set(node.theme, { label: node.theme, type: node.type, items: [] });
    byTheme.get(node.theme).items.push(node);
  }
  const groups = [...byTheme.values()].map((group) => {
    const kind = group.type === 'tree' ? 'park' : 'blocks';
    const items = group.items.sort(byDate);
    const weight = items.reduce((sum, { score = 0 }) => sum + score, 0);
    return { ...group, kind, items, weight, plaza: 0, seed: hashString(`district:${group.label}`), value: firstArea(kind, items) };
  });
  // The old town: the theme of buildings whose Objects weigh the most together (a theme of trees when there is none).
  const core = [...groups].sort((a, b) => (b.kind === 'blocks') - (a.kind === 'blocks') || b.weight - a.weight
    || compareText(a.label, b.label))[0];
  if (core) {
    core.core = true;
    if (core.kind === 'blocks' && core.value >= PLAZA.area) {
      const { size, extra } = plazaOf(core.value);
      core.plaza = size;
      core.value += extra;
    }
  }
  return groups;
}

const centreOf = ({ minX, maxX, minZ, maxZ }) => ({ x: (minX + maxX) / 2, z: (minZ + maxZ) / 2 });

function planDistrict(group, rect, sides, focus) {
  if (group.kind === 'park') return planPark({ rect, sides, items: group.items, seed: group.seed, focus });
  // The old town ranks its rows by its own plaza; every other district by the centre of the city.
  const own = group.plaza ? centreOf(rect) : focus;
  return planBlocks({ rect, sides, items: group.items, seed: group.seed, focus: own, plaza: group.plaza });
}

// The ways a treemap split adds: its road, or a canal's two quay roads and its water.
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
  if (gap.kind !== 'canal') return { ways: [line(0, gap.road)], water: [], crossings: [] };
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
  return {
    ways: [line(-quay, 'quay'), line(quay, 'quay')],
    water: [water],
    crossings: [{ axis, at, lo: rect[along[0]], hi: rect[along[1]] }],
  };
}

// The districts of a rectangle tiled among groups, with street gaps (inside an arm) or the small city's gap rule.
function tile(groups, rect, sides, gapFor) {
  const ordered = [...groups].sort((a, b) => b.value - a.value || compareText(a.label, b.label));
  return binaryTreemap(ordered, rect, sides, gapFor);
}

const areaOf = ({ minX, maxX, minZ, maxZ }) => (maxX - minX) * (maxZ - minZ);

// A small city: one rectangle, tiled. The gaps take some of the rectangle, so the tiling is measured once and done
// again at the size that gives the districts the area they ask for.
function treemapAttempt(groups) {
  const total = groups.reduce((sum, { value }) => sum + value, 0);
  const ring = { reach: ROADS.avenue.width / 2, water: false, ring: true };
  const sides = Object.fromEntries(SIDES.map((side) => [side, ring]));
  let scale = 1.25;
  let tiling = null;
  let city = null;
  for (let pass = 0; pass < 3; pass++) {
    const width = Math.sqrt(total * scale * ASPECT);
    const height = Math.sqrt((total * scale) / ASPECT);
    city = { minX: -width / 2, maxX: width / 2, minZ: -height / 2, maxZ: height / 2 };
    tiling = tile(groups, city, sides, gapRule(groups.length));
    const leafArea = tiling.leaves.reduce((sum, { rect }) => sum + areaOf(rect), 0);
    scale *= total / leafArea;
  }
  const core = tiling.leaves.find(({ item }) => item.core);
  const focus = { x: 0, z: 0 };
  const plans = tiling.leaves.map(({ item, rect, sides: around }) => ({
    group: item, rect, sides: around, result: planDistrict(item, rect, around, core?.item.plaza ? centreOf(core.rect) : focus),
  }));
  const layout = (bounds) => {
    const ways = [];
    const water = [];
    const crossings = [];
    for (const split of tiling.splits) {
      const more = splitWays(split, bounds);
      ways.push(...more.ways);
      water.push(...more.water);
      crossings.push(...more.crossings);
    }
    return { ways, water, crossings };
  };
  return { city, plans, focus: core?.item.plaza ? centreOf(core.rect) : focus, layout };
}

// A city built round an old town (see the head of this file and pinwheel.js).
function ringAttempt(groups) {
  const core = groups.find((group) => group.core);
  const arms = balance(groups.filter((group) => group !== core));
  const moat = core.value >= MOAT_AREA;
  const q = ROADS.quay.width;
  const road = moat ? q : ROADS.avenue.width;
  const h = road / 2;
  const e = moat ? q + CANAL_WATER + q / 2 : h;
  const ringKind = moat ? 'quay' : 'avenue';
  const street = gapOf('street');

  // The arms' areas are what their districts ask for and the streets between them; the streets are measured from a
  // first tiling and the solve done again.
  let wants = arms.map((list) => list.reduce((sum, { value }) => sum + value, 0));
  let solved = null;
  let tilings = null;
  const outer = { reach: ROADS.avenue.width / 2, water: false, ring: true };
  const inner = { reach: h, water: false, ring: false };
  const bank = { reach: h, water: moat, ring: false };
  const armSides = [
    { minX: outer, minZ: outer, maxX: inner, maxZ: bank },
    { maxX: outer, minZ: outer, minX: bank, maxZ: inner },
    { maxX: outer, maxZ: outer, minX: inner, minZ: bank },
    { minX: outer, maxZ: outer, maxX: bank, minZ: inner },
  ];
  // The old town keeps room for its plaza and a row of buildings on every side of it.
  const rowDepth = Math.max(...core.items.map(({ d }) => d ?? 0)) + SETBACK;
  const coreSide = core.plaza ? core.plaza + 2 * ROADS.lane.width + 2 * rowDepth + 0.2 : 0;
  const least = arms.map((list) => (list.length ? ARM_LEAST : 0));
  for (let pass = 0; pass < 3; pass++) {
    solved = solvePinwheel({ core: core.value, arms: wants, e, h, aspect: ASPECT, least, coreSide });
    tilings = arms.map((list, i) => tile(list, solved.arms[i], armSides[i], () => street));
    wants = wants.map((want, i) => {
      const asked = arms[i].reduce((sum, { value }) => sum + value, 0);
      const got = tilings[i].leaves.reduce((sum, { rect }) => sum + areaOf(rect), 0);
      return got > 0 ? want * (asked / got) : want;
    });
  }
  const focus = centreOf(solved.core);
  const coreSides = Object.fromEntries(SIDES.map((side) => [side, { reach: moat ? q / 2 : h, water: moat, ring: false }]));
  const plans = [{ group: core, rect: solved.core, sides: coreSides, result: planDistrict(core, solved.core, coreSides, focus) }];
  for (const tiling of tilings) {
    for (const { item, rect, sides } of tiling.leaves) {
      plans.push({ group: item, rect, sides, result: planDistrict(item, rect, sides, focus) });
    }
  }

  const layout = (bounds) => {
    const { ring, city } = solved;
    const reach = ROADS.avenue.width / 2;
    const at = (x, z) => ({ x, z });
    const ways = [
      // the road round the moat (or round the old town), and the four joints from its corners to the outer road
      { kind: ringKind, path: [at(ring.minX, ring.minZ), at(ring.maxX, ring.minZ), at(ring.maxX, ring.maxZ), at(ring.minX, ring.maxZ), at(ring.minX, ring.minZ)] },
      { kind: ringKind, path: [at(ring.maxX, ring.minZ), at(ring.maxX, city.minZ - reach)] },
      { kind: ringKind, path: [at(ring.maxX, ring.maxZ), at(city.maxX + reach, ring.maxZ)] },
      { kind: ringKind, path: [at(ring.minX, ring.maxZ), at(ring.minX, city.maxZ + reach)] },
      { kind: ringKind, path: [at(ring.minX, ring.minZ), at(city.minX - reach, ring.minZ)] },
    ];
    const water = [];
    const crossings = [];
    if (moat) {
      const c = solved.core;
      const quay = { minX: c.minX - q / 2, maxX: c.maxX + q / 2, minZ: c.minZ - q / 2, maxZ: c.maxZ + q / 2 };
      ways.push({ kind: 'quay', path: [at(quay.minX, quay.minZ), at(quay.maxX, quay.minZ), at(quay.maxX, quay.maxZ), at(quay.minX, quay.maxZ), at(quay.minX, quay.minZ)] });
      const o = { minX: c.minX - q - CANAL_WATER, maxX: c.maxX + q + CANAL_WATER, minZ: c.minZ - q - CANAL_WATER, maxZ: c.maxZ + q + CANAL_WATER };
      water.push(
        { minX: o.minX, maxX: o.maxX, minZ: o.minZ, maxZ: c.minZ - q },
        { minX: o.minX, maxX: o.maxX, minZ: c.maxZ + q, maxZ: o.maxZ },
        { minX: o.minX, maxX: c.minX - q, minZ: c.minZ - q, maxZ: c.maxZ + q },
        { minX: c.maxX + q, maxX: o.maxX, minZ: c.minZ - q, maxZ: c.maxZ + q },
      );
      const mid = q + CANAL_WATER / 2;
      crossings.push(
        { axis: 'z', at: c.minZ - mid, lo: quay.minX, hi: quay.maxX },
        { axis: 'z', at: c.maxZ + mid, lo: quay.minX, hi: quay.maxX },
        { axis: 'x', at: c.minX - mid, lo: quay.minZ, hi: quay.maxZ },
        { axis: 'x', at: c.maxX + mid, lo: quay.minZ, hi: quay.maxZ },
      );
    }
    for (const tiling of tilings) for (const split of tiling.splits) ways.push(...splitWays(split, bounds).ways);
    return { ways, water, crossings };
  };
  return { city: solved.city, plans, focus, layout };
}

const attempt = (groups) => (groups.length >= RING_AT ? ringAttempt(groups) : treemapAttempt(groups));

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

// The bridges over one stretch of canal: about one every BRIDGE_SPACING along it, each where a street meets a quay
// when one is near, so the street crosses the water and runs on. crossing: { axis, at, lo, hi }, the canal's
// centreline and the stretch along it the bridges may take.
function bridgesOver({ axis, at, lo, hi }, ways) {
  const quay = CANAL_WATER / 2 + ROADS.quay.width / 2;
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
      .sort((a, b) => Math.abs(a.s - target) - Math.abs(b.s - target) || a.s - b.s)[0];
    const bridge = near ?? { s: target, kind: 'street' };
    if (chosen.every(({ s }) => Math.abs(s - bridge.s) > 2.5)) chosen.push(bridge);
  }
  return chosen.map(({ s, kind }) => ({
    kind: kind === 'lane' ? 'street' : kind,
    path: axis === 'x' ? [{ x: at - quay, z: s }, { x: at + quay, z: s }] : [{ x: s, z: at - quay }, { x: s, z: at + quay }],
  }));
}

export function planCity(nodes) {
  if (nodes.length === 0) {
    const empty = { minX: -2, maxX: 2, minZ: -2, maxZ: 2 };
    return {
      placements: new Map(), districts: [], blocks: [], plazas: [], ponds: [], canals: [], network: [],
      city: empty, bounds: empty, focus: { x: 0, z: 0 },
    };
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
  const { ways: layoutWays, water: canals, crossings } = plan.layout(bounds);
  const ways = [{
    kind: 'avenue',
    path: [{ x: outer.minX, z: outer.minZ }, { x: outer.maxX, z: outer.minZ }, { x: outer.maxX, z: outer.maxZ },
      { x: outer.minX, z: outer.maxZ }, { x: outer.minX, z: outer.minZ }],
  }, ...layoutWays];
  const placements = new Map();
  const districts = [];
  const blocks = [];
  const plazas = [];
  const ponds = [];
  for (const { group, rect, result } of [...plan.plans].sort((a, b) => compareText(a.group.label, b.group.label))) {
    districts.push({ label: group.label, kind: group.kind, rect, core: Boolean(group.core) });
    for (const placement of result.placements) {
      const { id, ...rest } = placement;
      placements.set(id, rest);
    }
    for (const block of result.blocks ?? []) blocks.push({ label: group.label, ...block });
    for (const square of result.plazas ?? []) plazas.push({ label: group.label, rect: square });
    for (const ring of result.ponds ?? []) ponds.push({ label: group.label, ring });
    for (const street of result.streets ?? []) ways.push(street);
    for (const path of result.paths ?? []) ways.push({ kind: 'path', path });
  }
  for (const crossing of crossings) ways.push(...bridgesOver(crossing, ways));
  return {
    placements, districts, blocks, plazas, ponds, canals, network: buildNetwork(ways, canals),
    city: plan.city, bounds, focus: plan.focus,
  };
}
