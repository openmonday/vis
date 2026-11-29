/* The boundaries layer: the outline of each theme region and the streets that run between and through them.

   The base layer's city plan hands over one district per theme and the street network, cut at its junctions. This
   layer gives each district its outline (its rectangle, the corners rounded) and labels every piece of the network
   with the theme regions on its two sides: a road between two regions is the transition road between them, a lane
   inside one region has that region on both sides, and a quay has water on one side (no label there). The ground
   layer prints the roads by those labels; the details layer drives and walks along them.

   Nothing here moves a session: every point already stands inside its own district, clear of every street. */
import { ROADS } from '../base/city/dimensions.js';
import { compareText } from '../../world/text.js';

const CORNER = 0.35;
const CORNER_STEPS = 4;
const PROBE = 0.05; // how far past a road's edge its sides are looked up

// The closed ring of a district: its rectangle with rounded corners, sampled, so every later stage can treat it as a
// plain polygon.
export function outlineOf({ minX, maxX, minZ, maxZ }) {
  const radius = Math.min(CORNER, (maxX - minX) / 2, (maxZ - minZ) / 2);
  const corners = [
    { x: maxX - radius, z: minZ + radius, from: -Math.PI / 2 },
    { x: maxX - radius, z: maxZ - radius, from: 0 },
    { x: minX + radius, z: maxZ - radius, from: Math.PI / 2 },
    { x: minX + radius, z: minZ + radius, from: Math.PI },
  ];
  const ring = [];
  for (const corner of corners) {
    for (let i = 0; i <= CORNER_STEPS; i++) {
      const angle = corner.from + (i / CORNER_STEPS) * (Math.PI / 2);
      ring.push({ x: corner.x + radius * Math.cos(angle), z: corner.z + radius * Math.sin(angle) });
    }
  }
  return ring;
}

const inside = ({ x, z }, { minX, maxX, minZ, maxZ }) => x >= minX && x <= maxX && z >= minZ && z <= maxZ;

// The theme regions on the two sides of a piece of road, sorted; a side with no region (water, the plate's margin) has
// none.
export function sidesOf({ kind, path: [a, b] }, districts) {
  const length = Math.hypot(b.x - a.x, b.z - a.z) || 1;
  const nx = -(b.z - a.z) / length;
  const nz = (b.x - a.x) / length;
  const reach = ROADS[kind].width / 2 + PROBE;
  const middle = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  const labels = [1, -1].map((sign) => {
    const probe = { x: middle.x + nx * reach * sign, z: middle.z + nz * reach * sign };
    return districts.find(({ rect }) => inside(probe, rect))?.label ?? null;
  }).filter((label) => label !== null);
  return [...new Set(labels)].sort(compareText);
}

export function buildBoundaries({ districts = [], network = [] }) {
  return {
    outlines: districts.map(({ label, kind, rect }) => ({ label, kind, rect, polygon: outlineOf(rect) })),
    edges: network.map((edge) => ({ ...edge, labels: sidesOf(edge, districts) })),
  };
}
