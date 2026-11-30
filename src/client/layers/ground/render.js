// Draws layer L3 into the flat sketch: the theme regions' ground, the blocks, the water, the roads and the bridges.
// It is recorded once for the data and replayed for every camera (app/ink.js). Order, bottom up: water (sunk below
// the ground, so the near bank hides its edge), quay walls, the bridges' arches, the regions and their blocks, the
// roads (pavements, kerbs, carriageways, markings), the bridges' parapets.
import { CERAMIC, INK, SHADOW, WOOD, mix, soft, tone } from '../../app/projection.js';
import { hashString, seededRandom } from '../../world/hash.js';
import { PAL, ROAD_INKS } from './palette.js';
import { paintTownGround } from './town.js';

export const WATER_DEPTH = 0.2;     // how far the canals lie below the street
const POND_DEPTH = 0.05;
const ARCH_TOP = 0.05;              // the deck's thickness at the middle of an arch
const PARAPET = 0.07;               // the height of a bridge's parapet
const PARAPET_WIDTH = 0.05;

const lift = (h) => ({ x, z }) => [x, z, h];
const rectRing = ({ minX, maxX, minZ, maxZ }, h = 0) => [[minX, minZ, h], [maxX, minZ, h], [maxX, maxZ, h], [minX, maxZ, h]];
const inset = ({ minX, maxX, minZ, maxZ }, by) => ({ minX: minX + by, maxX: maxX - by, minZ: minZ + by, maxZ: maxZ - by });

// A band of `width` along the straight piece a–b at height h, its ends pushed out by `extend`.
function band([a, b], width, h = 0, extend = 0) {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const ux = (b.x - a.x) / length, uz = (b.z - a.z) / length;
  const nx = -uz * (width / 2), nz = ux * (width / 2);
  const ax = a.x - ux * extend, az = a.z - uz * extend, bx = b.x + ux * extend, bz = b.z + uz * extend;
  return [[ax + nx, az + nz, h], [bx + nx, bz + nz, h], [bx - nx, bz - nz, h], [ax - nx, az - nz, h]];
}

// The ends of every piece, with how many pieces meet there and the widest of them.
function junctionsOf(roads) {
  const nodes = new Map();
  const keyOf = ({ x, z }) => `${x.toFixed(4)},${z.toFixed(4)}`;
  for (const road of roads) {
    for (const end of road.edge.path) {
      const key = keyOf(end);
      const node = nodes.get(key) ?? { degree: 0, widest: 0 };
      node.degree += 1;
      node.widest = Math.max(node.widest, road.width);
      nodes.set(key, node);
    }
  }
  return (point) => nodes.get(keyOf(point)) ?? { degree: 1, widest: 0 };
}

// The intervals of [lo, hi] left after taking away `cuts` ([from, to] pairs).
function subtract(lo, hi, cuts) {
  let parts = [[lo, hi]];
  for (const [from, to] of cuts) {
    parts = parts.flatMap(([a, b]) => (to <= a || from >= b ? [[a, b]] : [[a, Math.min(b, from)], [Math.max(a, to), b]]))
      .filter(([a, b]) => b - a > 1e-6);
  }
  return parts;
}

function paintWater(sketch, canals, bounds) {
  if (!canals.length) return;
  const deep = mix(PAL.water, '#2f6474', 0.32);
  sketch.section();
  sketch.path(canals.map((rect) => rectRing(rect, -WATER_DEPTH)), { fill: PAL.water });
  // A darker band hugs each bank; the open water in the middle stays light.
  for (const k of [0.12, 0.26, 0.42]) {
    sketch.path(canals.map((rect) => {
      const along = rect.maxX - rect.minX > rect.maxZ - rect.minZ ? 'x' : 'z';
      const r = along === 'x'
        ? { ...rect, minZ: rect.minZ + k, maxZ: rect.maxZ - k } : { ...rect, minX: rect.minX + k, maxX: rect.maxX - k };
      return rectRing(r, -WATER_DEPTH);
    }), { fill: mix(PAL.water, '#e2f6e8', 0.3), alpha: 0.28 });
  }
  // Ripples: short strokes lying on the water, light and dark, only once the view is close enough to see them.
  sketch.detail(14);
  const light = [], dark = [];
  for (const rect of canals) {
    const random = seededRandom(hashString(`water:${rect.minX.toFixed(2)}:${rect.minZ.toFixed(2)}`));
    const area = (rect.maxX - rect.minX) * (rect.maxZ - rect.minZ);
    for (let i = 0; i < area / 1.6; i++) {
      const x = rect.minX + 0.2 + random() * (rect.maxX - rect.minX - 0.4);
      const z = rect.minZ + 0.2 + random() * (rect.maxZ - rect.minZ - 0.4);
      const len = 0.12 + random() * 0.3;
      (random() > 0.55 ? light : dark).push([[x - len, z - len * 0.3, -WATER_DEPTH], [x + len, z + len * 0.3, -WATER_DEPTH]]);
    }
  }
  sketch.path(light, { stroke: mix(PAL.water, '#f4fbf0', 0.82), width: 1.05, strokeAlpha: 0.7, closed: false });
  sketch.path(dark, { stroke: mix(PAL.water, '#1d5b68', 0.62), width: 0.85, strokeAlpha: 0.34, closed: false });
  sketch.detail(0);

  // The quay walls, from the street down to the water, on the long sides of each canal; where another canal opens
  // into this one, its mouth leaves a gap in the wall. Only the walls that face the viewer are drawn.
  const stone = soft(PAL.quay);
  for (const rect of canals) {
    const along = rect.maxX - rect.minX > rect.maxZ - rect.minZ ? 'x' : 'z';
    const others = canals.filter((other) => other !== rect);
    const sides = along === 'x'
      ? [[rect.minZ, [0, 1, 0]], [rect.maxZ, [0, -1, 0]]]
      : [[rect.minX, [1, 0, 0]], [rect.maxX, [-1, 0, 0]]];
    for (const [line, normal] of sides) {
      const [lo, hi] = along === 'x' ? [rect.minX, rect.maxX] : [rect.minZ, rect.maxZ];
      const cuts = others.filter((o) => (along === 'x' ? o.minZ <= line + 1e-6 && o.maxZ >= line - 1e-6 : o.minX <= line + 1e-6 && o.maxX >= line - 1e-6))
        .map((o) => (along === 'x' ? [o.minX, o.maxX] : [o.minZ, o.maxZ]));
      for (const [a, b] of subtract(Math.max(lo, bounds[along === 'x' ? 'minX' : 'minZ']), Math.min(hi, bounds[along === 'x' ? 'maxX' : 'maxZ']), cuts)) {
        const p = (s, h) => (along === 'x' ? [s, line, h] : [line, s, h]);
        sketch.facing(normal);
        sketch.shape([p(a, 0), p(b, 0), p(b, -WATER_DEPTH), p(a, -WATER_DEPTH)], tone(normal, stone), 0.6);
        sketch.path([[p(a, -WATER_DEPTH + 0.025), p(b, -WATER_DEPTH + 0.025), p(b, -WATER_DEPTH), p(a, -WATER_DEPTH)]], { fill: deep, alpha: 0.5 });
        sketch.facing(null);
      }
    }
  }
}

// The town's ground is one paving and one grass; a theme leaves only a trace of its colour on it, so the districts
// can be told apart without the ground competing with the buildings.
const TOWN = '#ece1cb';
const LOT = '#e6d8bd';
const GRASS = '#b9d58d';
const YARD_GRASS = '#c2d996';

function paintRegions(sketch, { regions, regionColours, blocks, plazas = [], ponds }) {
  sketch.section();
  for (const { label, kind, polygon } of regions) {
    const colour = regionColours.get(label);
    const ground = kind === 'park' ? mix(GRASS, colour, 0.06) : mix(TOWN, colour, 0.06);
    sketch.fill(polygon.map(lift(0)), ground);
  }
  // Grass in the parks: small strokes, close up only.
  sketch.detail(18);
  const blades = [];
  for (const { label, kind, rect } of regions) {
    if (kind !== 'park') continue;
    const random = seededRandom(hashString(`grass:${label}`));
    const area = (rect.maxX - rect.minX) * (rect.maxZ - rect.minZ);
    for (let i = 0; i < area * 1.2; i++) {
      const x = rect.minX + 0.1 + random() * (rect.maxX - rect.minX - 0.2);
      const z = rect.minZ + 0.1 + random() * (rect.maxZ - rect.minZ - 0.2);
      blades.push([[x - 0.035, z, 0], [x, z + 0.06, 0], [x + 0.03, z + 0.02, 0]]);
    }
  }
  sketch.path(blades, { stroke: mix(PAL.grass, '#5d7a58', 0.3), width: 0.8, strokeAlpha: 0.55, closed: false });
  sketch.detail(0);

  // Blocks: the front strip by the pavement, the lots the buildings stand on, and the garden in the yard behind.
  for (const { label, rect, yard } of blocks) {
    const colour = regionColours.get(label);
    sketch.fill(rectRing(rect), mix(PAL.walk, colour, 0.05));
    sketch.fill(rectRing(inset(rect, 0.06)), mix(LOT, colour, 0.1));
    if (yard && yard.maxX - yard.minX > 0.3 && yard.maxZ - yard.minZ > 0.3) {
      sketch.shape(rectRing(inset(yard, 0.08)), YARD_GRASS, 0.5);
    }
  }
  paintPlazas(sketch, plazas);
  // Ponds: a sandy bank, then the water a little below it.
  for (const { ring } of ponds) {
    const centre = ring.reduce((c, p) => ({ x: c.x + p.x / ring.length, z: c.z + p.z / ring.length }), { x: 0, z: 0 });
    const grown = ring.map((p) => ({ x: centre.x + (p.x - centre.x) * 1.08, z: centre.z + (p.z - centre.z) * 1.08 }));
    sketch.fill(grown.map(lift(0)), mix(PAL.sand, PAL.grass, 0.25));
    sketch.path([ring.map(lift(-POND_DEPTH))], { fill: PAL.water, stroke: mix(PAL.water, '#1d5b68', 0.5), width: 0.9, strokeAlpha: 0.6 });
    sketch.path([ring.map(({ x, z }) => [centre.x + (x - centre.x) * 0.7, centre.z + (z - centre.z) * 0.7, -POND_DEPTH])],
      { fill: mix(PAL.water, '#e2f6e8', 0.3), alpha: 0.35 });
  }
}

// A plaza: a stone square with a lighter border and a rosette of paving round its middle, where the fountain stands.
function paintPlazas(sketch, plazas) {
  for (const { rect } of plazas) {
    const stone = '#e9dcc4';
    sketch.shape(rectRing(rect, 0.001), mix(stone, PAL.paving, 0.35), 0.6);
    sketch.fill(rectRing(inset(rect, 0.12), 0.002), stone);
    const cx = (rect.minX + rect.maxX) / 2, cz = (rect.minZ + rect.maxZ) / 2;
    const r = Math.min(rect.maxX - rect.minX, rect.maxZ - rect.minZ) * 0.36;
    const ring = (radius, n = 40) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2;
      return [cx + Math.cos(a) * radius, cz + Math.sin(a) * radius, 0.003];
    });
    sketch.path([ring(r)], { fill: mix(stone, PAL.paving, 0.5), stroke: mix(PAL.paving, INK, 0.2), width: 0.6, strokeAlpha: 0.5 });
    sketch.path([ring(r * 0.82)], { fill: mix(stone, '#fff8ea', 0.4) });
    // The joints of the paving: spokes from the middle out to the rosette's edge, close up only.
    sketch.detail(12);
    const spokes = [];
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      spokes.push([[cx + Math.cos(a) * r * 0.3, cz + Math.sin(a) * r * 0.3, 0.004], [cx + Math.cos(a) * r * 0.82, cz + Math.sin(a) * r * 0.82, 0.004]]);
    }
    sketch.path(spokes, { stroke: mix(PAL.paving, INK, 0.15), width: 0.5, strokeAlpha: 0.45, closed: false });
    sketch.detail(0);
  }
}

function paintRoads(sketch, roads) {
  sketch.section();
  const junction = junctionsOf(roads);
  const byKind = (test) => roads.filter(test);
  const cars = byKind((road) => road.cars);
  const paths = byKind((road) => !road.cars);
  // Every pavement, then every kerb, then every carriageway by its surface: bands of one ink share a path, so the
  // junctions come out as one surface with the kerb round it.
  sketch.path(cars.map((road) => band(road.edge.path, road.width)), { fill: PAL.walk });
  sketch.path(cars.map((road) => band(road.edge.path, road.width - 2 * road.walk + 0.05)), { fill: PAL.kerb });
  const surfaces = [...new Set(cars.map(({ surface }) => surface))].sort();
  for (const surface of surfaces) {
    const ink = ROAD_INKS[surface];
    sketch.path(cars.filter((road) => road.surface === surface)
      .map((road) => band(road.edge.path, road.width - 2 * road.walk)), { fill: ink.surface });
  }
  // Paths through the parks: gravel with a darker edge.
  sketch.path(paths.map((road) => band(road.edge.path, road.width + 0.05, 0, 0.025)), { fill: mix(PAL.paving, INK, 0.18) });
  sketch.path(paths.map((road) => band(road.edge.path, road.width, 0, 0.025)), { fill: ROAD_INKS.gravel.surface });

  // Markings: a dashed centre line on the wider roads, stopping short of the junctions; a zebra crossing where a road
  // meets a junction of three or more.
  const dashes = [];
  const zebras = [];
  for (const road of cars) {
    const [a, b] = road.edge.path;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / length, uz = (b.z - a.z) / length;
    const ends = [junction(a), junction(b)];
    const start = ends[0].degree > 1 ? ends[0].widest / 2 + 0.15 : 0;
    const stop = length - (ends[1].degree > 1 ? ends[1].widest / 2 + 0.15 : 0);
    if (road.kind !== 'lane' && !road.bridge) {
      for (let s = start + 0.1; s + 0.26 < stop; s += 0.62) {
        const p = { x: a.x + ux * s, z: a.z + uz * s }, q = { x: a.x + ux * (s + 0.26), z: a.z + uz * (s + 0.26) };
        dashes.push(band([p, q], 0.04, 0.001));
      }
    }
    if (length < 2.2 || road.bridge) continue;
    const carriage = road.width - 2 * road.walk;
    ends.forEach((end, i) => {
      if (end.degree < 3) return;
      const s0 = i === 0 ? start + 0.05 : stop - 0.05 - 0.3;
      for (let k = 0; k < 5; k++) {
        const across = -carriage / 2 + carriage * (k + 0.5) / 5;
        const cx = a.x + ux * (s0 + 0.15) - uz * across, cz = a.z + uz * (s0 + 0.15) + ux * across;
        const p = { x: cx - ux * 0.15, z: cz - uz * 0.15 }, q = { x: cx + ux * 0.15, z: cz + uz * 0.15 };
        zebras.push(band([p, q], carriage / 5 * 0.55, 0.001));
      }
    });
  }
  sketch.path(dashes, { fill: PAL.marking });
  sketch.detail(9);
  sketch.path(zebras, { fill: PAL.marking, alpha: 0.9 });
  sketch.detail(0);
}

// The bridges, under the deck: its shade on the water and an arch on each side. Drawn before the ground, so the near
// bank hides what lies below it, as it hides the water.
function paintArches(sketch, roads) {
  const bridges = roads.filter(({ bridge }) => bridge);
  if (!bridges.length) return;
  const stone = soft(mix(PAL.quay, WOOD.l, 0.15));
  sketch.section();
  sketch.path(bridges.map((road) => band(road.edge.path, road.width * 1.05, -WATER_DEPTH + 0.001)), { fill: mix(PAL.water, '#1d5b68', 0.65), alpha: 0.45 });
  for (const road of bridges) {
    eachSide(road, ({ at, normal, length }) => {
      // The arch: the deck's face, deep at the banks and thin over the middle of the water.
      const arch = [at(0, 0), at(length, 0)];
      for (let i = 0; i <= 12; i++) {
        const t = 1 - i / 12;
        const rise = Math.sin(Math.PI * t) ** 0.55;
        arch.push(at(length * t, -WATER_DEPTH + (WATER_DEPTH - ARCH_TOP) * rise));
      }
      sketch.facing(normal);
      sketch.shape(arch, tone(normal, stone), 0.7);
      sketch.facing(null);
    });
  }
}

// The bridges, over the deck: a low parapet along each edge. The deck itself is the road, drawn with the other roads.
function paintParapets(sketch, roads) {
  const bridges = roads.filter(({ bridge }) => bridge);
  if (!bridges.length) return;
  const stone = soft(mix(PAL.quay, WOOD.l, 0.15));
  sketch.section();
  for (const road of bridges) {
    eachSide(road, ({ at, normal, length }) => {
      const [nx, nz] = normal;
      const s0 = -0.12, s1 = length + 0.12;
      sketch.facing(normal);
      sketch.shape([at(s0, 0), at(s1, 0), at(s1, PARAPET), at(s0, PARAPET)], tone(normal, stone), 0.6);
      sketch.facing([-nx, -nz, 0]);
      sketch.shape([at(s0, 0, -PARAPET_WIDTH), at(s1, 0, -PARAPET_WIDTH), at(s1, PARAPET, -PARAPET_WIDTH), at(s0, PARAPET, -PARAPET_WIDTH)],
        tone([-nx, -nz, 0], stone), 0.6);
      sketch.facing(null);
      sketch.shape([at(s0, PARAPET), at(s1, PARAPET), at(s1, PARAPET, -PARAPET_WIDTH), at(s0, PARAPET, -PARAPET_WIDTH)], mix(stone.l, CERAMIC.l, 0.3), 0.5);
    });
  }
}

// Calls draw once for each long side of a bridge piece: at(s, h, out) is the point s along the piece, h up, and out
// past its edge; normal faces out from that side.
function eachSide(road, draw) {
  const [a, b] = road.edge.path;
  const length = Math.hypot(b.x - a.x, b.z - a.z);
  const ux = (b.x - a.x) / length, uz = (b.z - a.z) / length;
  for (const sign of [1, -1]) {
    const nx = -uz * sign, nz = ux * sign;
    const off = road.width / 2;
    draw({
      length,
      normal: [nx, nz, 0],
      at: (s, h, out = 0) => [a.x + ux * s + nx * (off + out), a.z + uz * s + nz * (off + out), h],
    });
  }
}

// ground: the ground model; bounds: the plate.
export function paintGround(sketch, ground, { base }) {
  if (ground.town) {
    paintTownGround(sketch, ground.town);
    return;
  }
  paintWater(sketch, ground.canals, base.bounds);
  paintArches(sketch, ground.roads);
  paintRegions(sketch, ground);
  paintRoads(sketch, ground.roads);
  paintParapets(sketch, ground.roads);
}

// The shadows of everything that stands on the ground, in one print, so overlapping shadows do not darken each other.
export function paintShadows(sketch, shadows) {
  if (!shadows.length) return;
  sketch.section();
  sketch.path(shadows.map((ring) => ring.map(([x, z]) => [x, z, 0.002])), { fill: SHADOW, alpha: 0.24 });
}
