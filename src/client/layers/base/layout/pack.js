// The block packing layout: each theme is packed into a compact disc of its own, and the discs are then packed
// together, largest first, each one placed as close to the origin as the discs already placed allow. The result is one
// dense block with no empty ring in the middle and no straight Voronoi spokes meeting at the centre.
//
// The same contract as force.js: nodes [{ id, theme, w, d, turn }] in, Map<id, { x, z }> out, every node placed,
// deterministic.
// Pure: no DOM, no three.js.
import { compareText } from '../../../world/text.js';
import { collide, radiusOf, EPS } from './shared.js';

export const BLOCK_TICKS = 200;            // gravity ticks inside one theme's disc
export const BLOCK_PULL = 0.08;            // per tick, pull of a node toward its theme's centre
export const BLOCK_GAP = 1;                // empty world units between two theme discs
export const CANDIDATE_STEPS = 96;         // angles tried around each placed disc
export const SEPARATION_PASSES = 5000;     // collision-only passes after the ticks, at most
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function settle(nodes) {
  let settled = false;
  for (let pass = 0; pass < SEPARATION_PASSES && !settled; pass++) settled = !collide(nodes);
  if (!settled) throw new Error('pack layout did not separate the Objects');
}

function centroidOf(nodes) {
  let mx = 0;
  let mz = 0;
  for (const node of nodes) { mx += node.x; mz += node.z; }
  return { x: mx / nodes.length, z: mz / nodes.length };
}

// One theme's Objects, packed into a disc centred on their mean. Returns { nodes, radius } with local positions.
// Starts as a Vogel sunflower disc sized like the force layout's pocket, then gravity draws the Objects together
// while collisions keep them apart, so the disc fills up instead of keeping the gaps of the start.
function packBlock(members) {
  const nodes = members.map((member) => ({ ...member, x: 0, z: 0 }));
  const total = Math.sqrt(nodes.reduce((sum, node) => sum + radiusOf(node) ** 2, 0));
  nodes.forEach((node, j) => {
    const radius = total * Math.sqrt((j + 0.5) / nodes.length);
    const angle = j * GOLDEN_ANGLE;
    node.x = radius * Math.cos(angle);
    node.z = radius * Math.sin(angle);
  });
  for (let tick = 0; tick < BLOCK_TICKS; tick++) {
    const mean = centroidOf(nodes);
    for (const node of nodes) {
      node.x += (mean.x - node.x) * BLOCK_PULL;
      node.z += (mean.z - node.z) * BLOCK_PULL;
    }
    collide(nodes);
  }
  settle(nodes);
  const mean = centroidOf(nodes);
  let radius = 0;
  for (const node of nodes) {
    node.x -= mean.x;
    node.z -= mean.z;
    radius = Math.max(radius, Math.hypot(node.x, node.z) + radiusOf(node));
  }
  return { nodes, radius };
}

// Places the discs one by one. The first sits at the origin. Each later disc is tried tangent to every placed disc at
// CANDIDATE_STEPS angles, kept if it overlaps none, and the candidate nearest the origin wins. The fallback, beyond
// the rightmost disc, always fits, so the loop never fails.
function placeBlocks(blocks) {
  const placed = [];
  for (const block of blocks) {
    const need = block.radius + BLOCK_GAP / 2;
    if (placed.length === 0) {
      block.x = 0;
      block.z = 0;
      placed.push({ x: 0, z: 0, need });
      continue;
    }
    let best = null;
    for (const anchor of placed) {
      const reach = anchor.need + need;
      for (let k = 0; k < CANDIDATE_STEPS; k++) {
        const angle = (k / CANDIDATE_STEPS) * 2 * Math.PI;
        const x = anchor.x + reach * Math.cos(angle);
        const z = anchor.z + reach * Math.sin(angle);
        const free = placed.every((other) => Math.hypot(x - other.x, z - other.z) >= other.need + need - EPS);
        if (!free) continue;
        const score = Math.hypot(x, z);
        if (best === null || score < best.score - EPS) best = { x, z, score };
      }
    }
    if (best === null) {
      best = { x: Math.max(...placed.map((other) => other.x + other.need)) + need, z: 0 };
    }
    block.x = best.x;
    block.z = best.z;
    placed.push({ x: best.x, z: best.z, need });
  }
}

// nodes: [{ id, theme, w, d, turn }], sorted by id. Returns Map<id, { x, z }>. Mutates only its own copies of the nodes.
export function packLayout(sorted) {
  const byTheme = new Map();
  for (const node of sorted) {
    if (!byTheme.has(node.theme)) byTheme.set(node.theme, []);
    byTheme.get(node.theme).push(node);
  }
  const blocks = [...byTheme.keys()]
    .sort(compareText)
    .map((theme) => ({ theme, ...packBlock(byTheme.get(theme)) }));
  // Largest discs first, so the big ones form the core and the small ones fill the gaps around it.
  blocks.sort((a, b) => b.radius - a.radius || compareText(a.theme, b.theme));
  placeBlocks(blocks);

  const positions = new Map();
  for (const block of blocks) {
    for (const node of block.nodes) {
      positions.set(node.id, { x: block.x + node.x, z: block.z + node.z });
    }
  }
  return positions;
}
