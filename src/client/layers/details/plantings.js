// Pure placement of the still details: small trees and bushes that are not sessions. They fill the yards behind the
// rows of buildings, line the avenues at the kerb, and grow on the verge between the outer road and the edge of the
// plate. They are smaller than any session's tree, so they never read as one, and they keep clear of every Object, of
// the water, of the parks (which have trees of their own) and of the junctions. Deterministic: the same plan always
// gets the same plantings. All lengths are world units.
import { hashString, seededRandom } from '../../world/hash.js';
import { ROADS } from '../base/city/dimensions.js';

const YARD_STEP = 0.75;       // spacing of the yard grid a planting may take a spot of
const YARD_SHARE = 0.55;      // the share of free spots that get one
const STREET_STEP = 1.5;      // spacing of the street trees along an avenue
const VERGE_STEP = 1.1;       // spacing along the verge
const CLEAR = 0.2;            // the least gap between a planting and an Object's footprint

const inside = ({ x, z }, { minX, maxX, minZ, maxZ }, by = 0) => x >= minX - by && x <= maxX + by && z >= minZ - by && z <= maxZ + by;

// A planting at (x, z): a tree of height h, or a bush (a low round shrub) of height h.
const plant = (kind, x, z, h, seed) => ({ kind, x, z, h, seed });

export function buildPlantings({ points = [], blocks = [], districts = [], network = [], canals = [], city, bounds }) {
  const random = seededRandom(hashString(`plantings:${points.length}:${blocks.length}`));
  const footprints = points.map(({ x, z, footprint: { w, d } }) => ({ x, z, r: Math.hypot(w, d) / 2 }));
  const parks = districts.filter(({ kind }) => kind === 'park').map(({ rect }) => rect);
  const placed = [];
  const out = [];
  const free = (x, z, r) => !footprints.some((f) => Math.hypot(f.x - x, f.z - z) < f.r + r + CLEAR)
    && !placed.some((p) => Math.hypot(p.x - x, p.z - z) < p.r + r)
    && !canals.some((rect) => inside({ x, z }, rect, r))
    && !parks.some((rect) => inside({ x, z }, rect, r));
  const add = (kind, x, z, h, r) => {
    if (!free(x, z, r)) return;
    placed.push({ x, z, r });
    out.push(plant(kind, x, z, h, Math.floor(random() * 2 ** 31)));
  };

  // The yards: a loose grid, every other spot or so a small tree or a bush.
  for (const { yard } of blocks) {
    if (!yard || yard.maxX - yard.minX < 0.5 || yard.maxZ - yard.minZ < 0.5) continue;
    for (let x = yard.minX + YARD_STEP / 2; x < yard.maxX - 0.15; x += YARD_STEP) {
      for (let z = yard.minZ + YARD_STEP / 2; z < yard.maxZ - 0.15; z += YARD_STEP) {
        if (random() > YARD_SHARE) continue;
        const jx = x + (random() - 0.5) * 0.3, jz = z + (random() - 0.5) * 0.3;
        if (random() < 0.6) add('tree', jx, jz, 0.55 + random() * 0.35, 0.24);
        else add('bush', jx, jz, 0.14 + random() * 0.08, 0.16);
      }
    }
  }

  // The avenues: a tree at the kerb on each side every STREET_STEP, short of the junctions and off the bridges.
  const { width, walk } = ROADS.avenue;
  for (const { kind, path: [a, b], bridge } of network) {
    if (kind !== 'avenue' || bridge) continue;
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const ux = (b.x - a.x) / length, uz = (b.z - a.z) / length;
    const offset = width / 2 - walk + 0.05;
    for (let s = 1.0; s < length - 1.0; s += STREET_STEP) {
      for (const sign of [1, -1]) {
        const x = a.x + ux * s - uz * offset * sign, z = a.z + uz * s + ux * offset * sign;
        add('tree', x, z, 0.75 + random() * 0.2, 0.1);
      }
    }
  }

  // The verge: a row of trees with bushes between, in the margin round the outer road.
  if (city && bounds) {
    const road = ROADS.avenue.width;
    const edge = { minX: city.minX - road, maxX: city.maxX + road, minZ: city.minZ - road, maxZ: city.maxZ + road };
    const middle = {
      minX: (edge.minX + bounds.minX) / 2, maxX: (edge.maxX + bounds.maxX) / 2,
      minZ: (edge.minZ + bounds.minZ) / 2, maxZ: (edge.maxZ + bounds.maxZ) / 2,
    };
    const sides = [
      [[middle.minX, middle.minZ], [middle.maxX, middle.minZ]], [[middle.maxX, middle.minZ], [middle.maxX, middle.maxZ]],
      [[middle.maxX, middle.maxZ], [middle.minX, middle.maxZ]], [[middle.minX, middle.maxZ], [middle.minX, middle.minZ]],
    ];
    for (const [[x0, z0], [x1, z1]] of sides) {
      const length = Math.hypot(x1 - x0, z1 - z0);
      for (let s = VERGE_STEP / 2; s < length; s += VERGE_STEP * (0.8 + random() * 0.4)) {
        const t = s / length;
        const x = x0 + (x1 - x0) * t + (random() - 0.5) * 0.15, z = z0 + (z1 - z0) * t + (random() - 0.5) * 0.15;
        if (random() < 0.7) add('tree', x, z, 0.7 + random() * 0.4, 0.28);
        else add('bush', x, z, 0.16 + random() * 0.1, 0.18);
      }
    }
  }
  return out;
}
