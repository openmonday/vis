// A district of buildings: its rectangle is cut into blocks by lanes, and the buildings stand in rows along the edges
// of each block, their fronts on the street and their backs to a yard in the middle, the way a terrace or a perimeter
// block does. Every building faces a street, so a shopfront always has a pavement in front of it.
//
// Rows of blocks run along the district's longer side. Each row cuts its own blocks, so the cross lanes of two rows do
// not all line up and the grid reads as grown rather than ruled; a cross lane that nearly meets one in the row before
// is moved to meet it. Pure: no DOM, no three.js.
import { seededRandom } from '../../../world/hash.js';
import { BLOCK_LENGTH, HOUSE_GAP, MAX_SPREAD, ROADS, SETBACK, YARD } from './dimensions.js';

const EPS = 1e-9;
const ALIGN = 1.2; // a cross lane this close to one in the row before is moved onto it

// The district's own frame: u runs along its longer side, v across it (or the other way round, `across`). `at` and `dir` turn (u, v) into the world.
// across: run u along the shorter side instead.
function frameOf(rect, across = false) {
  const width = rect.maxX - rect.minX;
  const height = rect.maxZ - rect.minZ;
  if ((width >= height) !== across) {
    return {
      lengthU: width, lengthV: height, sideU: ['minX', 'maxX'], sideV: ['minZ', 'maxZ'],
      at: (u, v) => ({ x: rect.minX + u, z: rect.minZ + v }),
      dir: (du, dv) => ({ x: du, z: dv }),
    };
  }
  return {
    lengthU: height, lengthV: width, sideU: ['minZ', 'maxZ'], sideV: ['minX', 'maxX'],
    at: (u, v) => ({ x: rect.minX + v, z: rect.minZ + u }),
    dir: (du, dv) => ({ x: dv, z: du }),
  };
}

const boxOf = (a, b) => ({
  minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minZ: Math.min(a.z, b.z), maxZ: Math.max(a.z, b.z),
});

// The lengths of the blocks in one row: about BLOCK_LENGTH each, varied by the seed, none shorter than `least`.
function blockLengths(length, least, random) {
  const lane = ROADS.lane.width;
  let count = Math.max(1, Math.round((length + lane) / (BLOCK_LENGTH + lane)));
  while (count > 1 && (length - (count - 1) * lane) / count < least) count -= 1;
  const weights = Array.from({ length: count }, () => 0.75 + 0.5 * random());
  const total = weights.reduce((a, b) => a + b, 0);
  const free = length - (count - 1) * lane;
  return weights.map((weight) => free * weight / total);
}

// Moves the cut points of this row onto those of the row before where they nearly meet, keeping the order and the
// least block length.
function alignCuts(cuts, previous, length, least) {
  const lane = ROADS.lane.width;
  return cuts.map((cut, i) => {
    const near = previous.find((other) => Math.abs(other - cut) < ALIGN);
    if (near === undefined) return cut;
    const low = (i === 0 ? 0 : cuts[i - 1] + lane / 2) + least + lane / 2;
    const high = (i === cuts.length - 1 ? length : cuts[i + 1] - lane / 2) - least - lane / 2;
    return near >= low && near <= high ? near : cut;
  });
}

// The rows of buildings round one block, in order round its edge, so consecutive sessions stand side by side. A
// segment starts at `origin`, runs along `along` for `length`, and its buildings reach into the block along `inward`,
// no deeper than `depth`.
function blockSegments(F, u0, u1, v0, v1, rowDepth, minWidth) {
  const D = v1 - v0;
  const L = u1 - u0;
  const two = D >= 2 * rowDepth + HOUSE_GAP;
  const segments = [{ origin: F.at(u0, v0), along: F.dir(1, 0), inward: F.dir(0, 1), length: L, depth: two ? rowDepth : D }];
  const end = D - 2 * rowDepth;
  const ends = two && end >= minWidth + HOUSE_GAP;
  if (ends) {
    segments.push({ origin: F.at(u1, v0 + rowDepth), along: F.dir(0, 1), inward: F.dir(-1, 0), length: end, depth: L / 2 - HOUSE_GAP });
  }
  if (two) segments.push({ origin: F.at(u1, v1), along: F.dir(-1, 0), inward: F.dir(0, -1), length: L, depth: rowDepth });
  if (ends) {
    segments.push({ origin: F.at(u0, v1 - rowDepth), along: F.dir(0, -1), inward: F.dir(1, 0), length: end, depth: L / 2 - HOUSE_GAP });
  }
  return segments;
}

// Shares the items out over the segments in order, each segment taking about its share of the total, then puts any
// item left over into the first segment with room. Returns the items that found no room.
function share(segments, items) {
  const capacity = segments.reduce((sum, { length }) => sum + length, 0);
  const demand = items.reduce((sum, { w }) => sum + w + HOUSE_GAP, 0);
  const ratio = Math.min(1, demand / Math.max(capacity, EPS));
  for (const segment of segments) {
    segment.items = [];
    segment.used = 0;
  }
  const fits = (segment, item) => item.d + SETBACK <= segment.depth + EPS
    && segment.used + (segment.items.length ? HOUSE_GAP : 0) + item.w <= segment.length + EPS;
  const add = (segment, item) => {
    segment.used += (segment.items.length ? HOUSE_GAP : 0) + item.w;
    segment.items.push(item);
  };
  const left = [];
  let k = 0;
  let target = segments.length ? segments[0].length * ratio : 0;
  let placed = 0;
  for (const item of items) {
    while (k < segments.length && !(fits(segments[k], item) && placed + item.w / 2 <= target + EPS)) {
      k += 1;
      if (k < segments.length) target += segments[k].length * ratio;
    }
    if (k === segments.length) {
      left.push(item);
      continue;
    }
    add(segments[k], item);
    placed += item.w + HOUSE_GAP;
  }
  const lost = [];
  for (const item of left) {
    const segment = segments.find((candidate) => fits(candidate, item));
    if (segment) add(segment, item);
    else lost.push(item);
  }
  return lost;
}

// The building positions along one segment: the row is centred, with the spare length shared out as air between the
// buildings, up to MAX_SPREAD each.
function placeRow(segment, focus = null) {
  const { origin, along, inward, length } = segment;
  // The items come best first; the row starts at whichever end lies nearer the focus.
  let items = segment.items;
  if (focus) {
    const far = { x: origin.x + along.x * length, z: origin.z + along.z * length };
    if (Math.hypot(far.x - focus.x, far.z - focus.z) < Math.hypot(origin.x - focus.x, origin.z - focus.z)) {
      items = [...items].reverse();
    }
  }
  const slack = length - segment.used;
  const extra = items.length > 1 ? Math.min(MAX_SPREAD, slack / (items.length + 1)) : 0;
  let s = (slack - extra * (items.length - 1)) / 2;
  const turn = Math.atan2(along.z, along.x);
  return items.map((item) => {
    const middle = s + item.w / 2;
    const inset = SETBACK + item.d / 2;
    s += item.w + HOUSE_GAP + extra;
    return {
      id: item.id,
      x: origin.x + along.x * middle + inward.x * inset,
      z: origin.z + along.z * middle + inward.z * inset,
      turn,
      toRoad: { x: -inward.x, z: -inward.z },
    };
  });
}

// The blocks, lanes and building rows of one way of cutting the district: `rows` rows of blocks along u.
function cutDistrict(F, sides, rows, rowDepth, widest, minWidth, seed) {
  const lane = ROADS.lane.width;
  const D = (F.lengthV - (rows - 1) * lane) / rows;
  if (D < rowDepth || F.lengthU < widest) return null;
  const random = seededRandom(seed);
  const segments = [];
  const blocks = [];
  const streets = [];
  const least = Math.max(widest + 2 * HOUSE_GAP, 1.6);
  let previous = [];
  for (let r = 0; r < rows; r++) {
    const v0 = r * (D + lane);
    const v1 = v0 + D;
    const lengths = blockLengths(F.lengthU, least, random);
    let cuts = [];
    let u = 0;
    for (const length of lengths.slice(0, -1)) {
      u += length;
      cuts.push(u + lane / 2);
      u += lane;
    }
    cuts = alignCuts(cuts, previous, F.lengthU, least);
    previous = cuts;
    const edges = [0, ...cuts.flatMap((cut) => [cut - lane / 2, cut + lane / 2]), F.lengthU];
    for (let k = 0; k < edges.length; k += 2) {
      const u0 = edges[k];
      const u1 = edges[k + 1];
      const two = D >= 2 * rowDepth + HOUSE_GAP;
      blocks.push({ rect: boxOf(F.at(u0, v0), F.at(u1, v1)), yard: two ? boxOf(F.at(u0, v0 + rowDepth), F.at(u1, v1 - rowDepth)) : null });
      segments.push(...blockSegments(F, u0, u1, v0, v1, rowDepth, minWidth));
    }
    // The cross lanes of this row run on into the roads beyond its two long edges.
    const low = r === 0 ? sides[F.sideV[0]].reach : lane / 2;
    const high = r === rows - 1 ? sides[F.sideV[1]].reach : lane / 2;
    for (const cut of cuts) streets.push({ kind: 'lane', path: [F.at(cut, v0 - low), F.at(cut, v1 + high)] });
    if (r < rows - 1) {
      const v = v1 + lane / 2;
      streets.push({
        kind: 'lane',
        path: [F.at(-sides[F.sideU[0]].reach, v), F.at(F.lengthU + sides[F.sideU[1]].reach, v)],
      });
    }
  }
  return { segments, blocks, streets };
}


// The middle of a row's ground.
const middleOf = ({ origin, along, inward, length, depth }) => ({
  x: origin.x + along.x * length / 2 + inward.x * Math.min(depth, 1) / 2,
  z: origin.z + along.z * length / 2 + inward.z * Math.min(depth, 1) / 2,
});

// The rows nearest the focus first, so the best items take the frontage nearest the centre of the city.
function byFocus(segments, focus) {
  if (!focus) return segments;
  const distance = segments.map((segment) => {
    const m = middleOf(segment);
    return Math.hypot(m.x - focus.x, m.z - focus.z);
  });
  return segments.map((segment, i) => [segment, distance[i], i])
    .sort((a, b) => a[1] - b[1] || a[2] - b[2]).map(([segment]) => segment);
}

// Items best first: by score, then by date and ID so the order is the same on every run.
const byScore = (a, b) => (b.score ?? 0) - (a.score ?? 0) || (a.date ?? '').localeCompare(b.date ?? '') || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// The best way to cut one area into blocks for rows `rowDepth` deep: the cut with the most frontage for its ground.
function bestCut(rect, sides, rowDepth, widest, minWidth, seed) {
  const lane = ROADS.lane.width;
  let best = null;
  for (const F of [frameOf(rect), frameOf(rect, true)]) {
    const most = Math.max(1, Math.floor((F.lengthV + lane) / (rowDepth + lane)));
    for (let rows = 1; rows <= most; rows++) {
      const cut = cutDistrict(F, sides, rows, rowDepth, widest, minWidth, seed);
      if (!cut) continue;
      const capacity = cut.segments.reduce((sum, { length }) => sum + length, 0);
      const areaOf = (r) => (r ? (r.maxX - r.minX) * (r.maxZ - r.minZ) : 0);
      const lost = cut.blocks.reduce((sum, { yard }) => sum + areaOf(yard), 0);
      const score = capacity - 0.08 * lost;
      if (!best || score > best.score) best = { ...cut, capacity, score };
    }
  }
  return best;
}

// The square a plaza of `size` takes in the middle of a rectangle, and the lanes round it. The rest of the rectangle
// is cut into four areas that turn round the plaza like the sails of a windmill, each joined to the plaza by a lane
// that runs on to the district's edge. Returns null when the rectangle is too small to keep a ring of blocks round it.
export function plazaFrame(rect, sides, size, least) {
  const lane = ROADS.lane.width;
  const cx = (rect.minX + rect.maxX) / 2, cz = (rect.minZ + rect.maxZ) / 2;
  const half = size / 2;
  // The centrelines of the lanes round the plaza.
  const ring = { minX: cx - half - lane / 2, maxX: cx + half + lane / 2, minZ: cz - half - lane / 2, maxZ: cz + half + lane / 2 };
  const room = Math.min(ring.minX - rect.minX, rect.maxX - ring.maxX, ring.minZ - rect.minZ, rect.maxZ - ring.maxZ) - lane / 2;
  if (room < least) return null;
  const h = lane / 2;
  const reach = (side) => sides[side].reach;
  const inner = { reach: h, water: false, ring: false };
  const areas = [
    { rect: { minX: rect.minX, maxX: ring.maxX - h, minZ: rect.minZ, maxZ: ring.minZ - h },
      sides: { ...sides, maxX: inner, maxZ: inner } },
    { rect: { minX: ring.maxX + h, maxX: rect.maxX, minZ: rect.minZ, maxZ: ring.maxZ - h },
      sides: { ...sides, minX: inner, maxZ: inner } },
    { rect: { minX: ring.minX + h, maxX: rect.maxX, minZ: ring.maxZ + h, maxZ: rect.maxZ },
      sides: { ...sides, minX: inner, minZ: inner } },
    { rect: { minX: rect.minX, maxX: ring.minX - h, minZ: ring.minZ + h, maxZ: rect.maxZ },
      sides: { ...sides, maxX: inner, minZ: inner } },
  ];
  const corner = (x, z) => ({ x, z });
  const streets = [
    // the ring
    { kind: 'lane', path: [corner(ring.minX, ring.minZ), corner(ring.maxX, ring.minZ), corner(ring.maxX, ring.maxZ),
      corner(ring.minX, ring.maxZ), corner(ring.minX, ring.minZ)] },
    // the four sails' joints, out to the roads round the district
    { kind: 'lane', path: [corner(ring.maxX, ring.minZ), corner(ring.maxX, rect.minZ - reach('minZ'))] },
    { kind: 'lane', path: [corner(ring.maxX, ring.maxZ), corner(rect.maxX + reach('maxX'), ring.maxZ)] },
    { kind: 'lane', path: [corner(ring.minX, ring.maxZ), corner(ring.minX, rect.maxZ + reach('maxZ'))] },
    { kind: 'lane', path: [corner(ring.minX, ring.minZ), corner(rect.minX - reach('minX'), ring.minZ)] },
  ];
  const square = { minX: cx - half, maxX: cx + half, minZ: cz - half, maxZ: cz + half };
  return { square, areas, streets };
}

// A district of blocks round a plaza (plazaFrame). Each of the four areas is cut on its own, and the items are shared
// over all their rows together, best first to the rows nearest the focus, which lie round the plaza.
function planAroundPlaza({ rect, sides, items, seed, focus, plaza }) {
  const rowDepth = Math.max(...items.map(({ d }) => d)) + SETBACK;
  const widest = Math.max(...items.map(({ w }) => w));
  const minWidth = Math.min(...items.map(({ w }) => w));
  const frame = plazaFrame(rect, sides, plaza, rowDepth);
  if (!frame) return null;
  const segments = [];
  const blocks = [];
  const streets = [...frame.streets];
  frame.areas.forEach((area, k) => {
    const cut = bestCut(area.rect, area.sides, rowDepth, widest, minWidth, seed + k * 7919);
    if (!cut) {
      // Too narrow for a row of buildings: a small garden.
      blocks.push({ rect: area.rect, yard: area.rect });
      return;
    }
    segments.push(...cut.segments);
    blocks.push(...cut.blocks);
    streets.push(...cut.streets);
  });
  const demand = items.reduce((sum, { w }) => sum + w + HOUSE_GAP, 0);
  const ranked = byFocus(segments, focus);
  const lost = share(ranked, [...items].sort(byScore));
  if (lost.length) return { ok: false, missing: lost.reduce((sum, { w }) => sum + w + HOUSE_GAP, 0) };
  const capacity = segments.reduce((sum, { length }) => sum + length, 0);
  return {
    ok: true,
    placements: ranked.flatMap((segment) => placeRow(segment, focus)),
    blocks,
    streets,
    plazas: [frame.square],
    fill: demand / capacity,
  };
}

// rect: the district's rectangle; sides: what lies beyond each of its edges (treemap.js); items: [{ id, w, d }] in the
// order they should stand; seed: the district's own number.
// Every way of cutting the district is tried (rows along either side, one row of blocks up to as many as fit), and
// of those that place every item, the one that leaves the least frontage and the least ground empty wins.
// Returns { ok: true, placements, blocks, streets, fill } when every item has a place, fill being the share of the
// frontage the buildings take; or { ok: false, missing } with the least total width that found no room.
export function planBlocks({ rect, sides, items, seed, focus = null, plaza = 0 }) {
  if (plaza > 0) {
    const around = planAroundPlaza({ rect, sides, items, seed, focus, plaza });
    if (around) return around;
  }
  const lane = ROADS.lane.width;
  const ranked = [...items].sort(byScore);
  const rowDepth = Math.max(...items.map(({ d }) => d)) + SETBACK;
  const widest = Math.max(...items.map(({ w }) => w));
  const minWidth = Math.min(...items.map(({ w }) => w));
  const demand = items.reduce((sum, { w }) => sum + w + HOUSE_GAP, 0);
  const frames = [frameOf(rect), frameOf(rect, true)];
  const area = (rect.maxX - rect.minX) * (rect.maxZ - rect.minZ);
  let best = null;
  let missing = demand;
  for (const F of frames) {
    const most = Math.max(1, Math.floor((F.lengthV + lane) / (rowDepth + lane)));
    for (let rows = 1; rows <= most; rows++) {
      const cut = cutDistrict(F, sides, rows, rowDepth, widest, minWidth, seed);
      if (!cut) continue;
      const ordered = byFocus(cut.segments, focus);
      const lost = share(ordered, ranked);
      if (lost.length) {
        missing = Math.min(missing, lost.reduce((sum, { w }) => sum + w + HOUSE_GAP, 0));
        continue;
      }
      const capacity = cut.segments.reduce((sum, { length }) => sum + length, 0);
      const fill = demand / capacity;
      // Lanes are ground no building stands on, and a deep yard is half wasted: a cut that needs less of either, for
      // the same frontage, wins.
      const areaOf = (r) => (r ? (r.maxX - r.minX) * (r.maxZ - r.minZ) : 0);
      const built = cut.blocks.reduce((sum, { rect: r, yard }) => sum + areaOf(r) - 0.5 * areaOf(yard), 0) / area;
      const score = fill * built;
      if (!best || score > best.score) {
        best = { ...cut, fill, score, placements: ordered.flatMap((segment) => placeRow(segment, focus)) };
      }
    }
  }
  if (!best) return { ok: false, missing };
  const { placements, blocks, streets, fill } = best;
  return { ok: true, placements, blocks, streets, plazas: [], fill };
}
