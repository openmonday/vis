// Draws the ground of a world laid out on a real town (base/town/fit.js): its green, water, quays, pavements, squares
// and roads, as the town's own polygons, in the same inks as the city plan's ground. Recorded once into the flat
// sketch, like the rest of the ground. Order, bottom up: green, water and its shade under the quay, sand, pavements and
// squares, paths, roads, quays, then the road markings.
import { INK, mix } from '../../app/projection.js';
import { hashString, seededRandom } from '../../world/hash.js';
import { PAL } from './palette.js';

const GREENS = {
  wood: '#a9cc82', forest: '#a4c97e', park: '#b9d58d', garden: '#bdd892', open: '#c3d99a', scrub: '#c6d79c',
  meadow: '#c3dc98', grass: '#bad68e',
};
const WALK = '#e8dbc2';
const PAVE = '#ebdfc8';
const ROAD = '#bdb3b4';

const at = (h) => ([x, z]) => [x, z, h];
const rings = (polygons, h) => polygons.flatMap((polygon) => polygon.map((ring) => ring.map(at(h))));
const fillAll = (sketch, polygons, fill, h = 0, extra = {}) => {
  if (polygons.length) sketch.path(rings(polygons, h), { fill, rule: 'evenodd', ...extra });
};

function boxOf(polygon) {
  const xs = polygon[0].map((p) => p[0]), zs = polygon[0].map((p) => p[1]);
  return { minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
}

// Whether a point lies inside a polygon with holes (even-odd over all its rings).
function inside(polygon, [px, pz]) {
  let hit = false;
  for (const ring of polygon) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, zi] = ring[i], [xj, zj] = ring[j];
      if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) hit = !hit;
    }
  }
  return hit;
}

export function paintTownGround(sketch, ground) {
  const { lawns = [], water = [], quayShade = [], sand = [], walk = [], paths = [], roads = [], quay = [] } = ground;
  sketch.section();
  for (const { kind, rings: rs } of lawns) fillAll(sketch, [rs], GREENS[kind] ?? GREENS.grass);
  // Grass blades, close up only.
  sketch.detail(18);
  const blades = [];
  for (const { kind, rings: rs } of lawns) {
    if (kind === 'wood' || kind === 'forest') continue;
    const box = boxOf(rs);
    const random = seededRandom(hashString(`blades:${box.minX.toFixed(2)}:${box.minZ.toFixed(2)}`));
    const area = (box.maxX - box.minX) * (box.maxZ - box.minZ);
    for (let i = 0; i < Math.min(area * 1.1, 1600); i++) {
      const p = [box.minX + random() * (box.maxX - box.minX), box.minZ + random() * (box.maxZ - box.minZ)];
      if (!inside(rs, p)) continue;
      blades.push([[p[0] - 0.035, p[1], 0], [p[0], p[1] + 0.06, 0], [p[0] + 0.03, p[1] + 0.02, 0]]);
    }
  }
  sketch.path(blades, { stroke: mix(PAL.grass, '#5d7a58', 0.3), width: 0.8, strokeAlpha: 0.5, closed: false });
  sketch.detail(0);

  // The water: a flat wash, a lighter middle, and ripples close up.
  fillAll(sketch, water, PAL.water, -0.01);
  fillAll(sketch, quayShade, mix(PAL.water, '#2f6474', 0.32), -0.005);
  sketch.detail(12);
  const light = [], dark = [];
  for (const polygon of water) {
    const box = boxOf(polygon);
    const random = seededRandom(hashString(`ripples:${box.minX.toFixed(2)}:${box.minZ.toFixed(2)}`));
    const area = (box.maxX - box.minX) * (box.maxZ - box.minZ);
    for (let i = 0; i < Math.min(area / 1.4, 900); i++) {
      const p = [box.minX + random() * (box.maxX - box.minX), box.minZ + random() * (box.maxZ - box.minZ)];
      if (!inside(polygon, p)) continue;
      const len = 0.12 + random() * 0.3;
      (random() > 0.55 ? light : dark).push([[p[0] - len, p[1] - len * 0.3, -0.008], [p[0] + len, p[1] + len * 0.3, -0.008]]);
    }
  }
  sketch.path(light, { stroke: mix(PAL.water, '#f4fbf0', 0.82), width: 1.05, strokeAlpha: 0.7, closed: false });
  sketch.path(dark, { stroke: mix(PAL.water, '#1d5b68', 0.62), width: 0.85, strokeAlpha: 0.34, closed: false });
  sketch.detail(0);

  fillAll(sketch, sand, PAL.sand);
  fillAll(sketch, walk, WALK, 0.001);
  fillAll(sketch, paths, PAVE, 0.002);
  fillAll(sketch, roads, ROAD, 0.003);
  // The kerb: a fine line round the carriageways.
  if (roads.length) sketch.path(rings(roads, 0.004), { stroke: PAL.kerb, width: 0.9, strokeAlpha: 0.8, closed: true });
  fillAll(sketch, quay, PAL.quay, 0.004, { stroke: mix(PAL.quay, INK, 0.25), width: 0.6, strokeAlpha: 0.5 });

  // Markings: the centre dashes of the main roads and the zebra crossings.
  const dashes = [];
  for (const line of ground.centerlines ?? []) {
    for (let i = 1; i < line.length; i++) {
      const [a, b] = [line[i - 1], line[i]];
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ux = (b[0] - a[0]) / length, uz = (b[1] - a[1]) / length;
      for (let s = 0.3; s + 0.46 < length; s += 1.18) {
        const p = [a[0] + ux * s, a[1] + uz * s], q = [a[0] + ux * (s + 0.46), a[1] + uz * (s + 0.46)];
        dashes.push(bandOf(p, q, 0.024, 0.005));
      }
    }
  }
  const zebras = [];
  for (const [a, b] of ground.markings ?? []) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const ux = (b[0] - a[0]) / length, uz = (b[1] - a[1]) / length;
    for (let s = 0.06; s < length; s += 0.176) {
      const p = [a[0] + ux * s, a[1] + uz * s];
      const across = [-uz * 0.19, ux * 0.19];
      zebras.push(bandOf([p[0] - across[0], p[1] - across[1]], [p[0] + across[0], p[1] + across[1]], 0.074, 0.005));
    }
  }
  sketch.path(dashes, { fill: PAL.marking });
  sketch.detail(9);
  sketch.path(zebras, { fill: PAL.marking, alpha: 0.9 });
  sketch.detail(0);
}

function bandOf(p, q, width, h) {
  const length = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1;
  const nx = -(q[1] - p[1]) / length * width / 2, nz = (q[0] - p[0]) / length * width / 2;
  return [[p[0] + nx, p[1] + nz, h], [q[0] + nx, q[1] + nz, h], [q[0] - nx, q[1] - nz, h], [p[0] - nx, p[1] - nz, h]];
}
