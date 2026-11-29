// The force-directed layout: one simulation over every Object. The map is unbounded; the theme regions are what the
// simulation produces, not a box it must fit into. So there is no capacity, no clamp and no Object that "does not
// fit": every node is placed.
//
// The structure follows d3-force (.context/reference/d3-force/src/simulation.js): a Vogel sunflower start, alpha
// cooling from 1 to ALPHA_MIN, and a fixed number of ticks. Differences from d3: no timer, so the result is the same
// on every run; and positions move directly each tick instead of building up a velocity. Pure: no DOM, no three.js.
import { hashString } from '../../../world/hash.js';
import { compareText } from '../../../world/text.js';
import { distance, EPS } from './shared.js';

export const TICKS = 300;                 // fixed, so the result is the same on every run
export const ALPHA_MIN = 0.001;           // alpha falls geometrically from 1 to this over TICKS
export const ALPHA_DECAY = ALPHA_MIN ** (1 / TICKS);
export const COHESION = 0.1;              // pull of a node toward its theme's mean position, times alpha
export const CENTRING = 0.01;             // very weak pull toward the origin, times alpha; not a boundary
export const START_GAP = 2;               // empty world units between two theme pockets at the start
export const SEPARATION_PASSES = 5000;    // collision-only passes after the ticks, at most
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5)); // the sunflower turn, as d3's initialAngle

// The sunflower turn of a theme, from the theme label, so two runs start the same and different themes do not line
// up.
function themeTurn(theme) {
  return (hashString(theme) / 2 ** 32) * 2 * Math.PI;
}

// The start: one sunflower pocket per theme, the pockets on a ring by label so no two start on top of each other.
// A single global sunflower would scatter each theme across the whole disc; cohesion pulls a theme toward its own
// mean, but no force pushes two themes apart, so the clusters would blend into one another instead of settling as
// separate regions. Inside a pocket the seeds are a Vogel sunflower in the theme's own id order, turned by hash.
//
// A theme's pocket is a disc just big enough for its footprints: sqrt(sum r^2). The ring's length fits every pocket
// plus START_GAP, and a lone theme sits at the origin.
function startPositions(sorted) {
  const themes = [...new Set(sorted.map(({ theme }) => theme))].sort(compareText);
  const pocket = new Map(themes.map((theme) => [theme, 0]));
  const count = new Map(themes.map((theme) => [theme, 0]));
  for (const { theme, r } of sorted) {
    pocket.set(theme, pocket.get(theme) + r * r);
    count.set(theme, count.get(theme) + 1);
  }
  for (const [theme, area] of pocket) pocket.set(theme, Math.sqrt(area));
  const widest = Math.max(...pocket.values());
  const ring = themes.length > 1 ? (themes.length * (2 * widest + START_GAP)) / (2 * Math.PI) : 0;
  const slot = new Map(themes.map((theme, k) => {
    const angle = (k / themes.length) * 2 * Math.PI;
    return [theme, { x: ring * Math.cos(angle), z: ring * Math.sin(angle) }];
  }));

  const index = new Map();
  return sorted.map((node) => {
    const j = index.get(node.theme) ?? 0;
    index.set(node.theme, j + 1);
    const centre = slot.get(node.theme);
    const radius = pocket.get(node.theme) * Math.sqrt((j + 0.5) / count.get(node.theme));
    const angle = j * GOLDEN_ANGLE + themeTurn(node.theme);
    return { ...node, x: centre.x + radius * Math.cos(angle), z: centre.z + radius * Math.sin(angle) };
  });
}

// One collision pass: every pair closer than the sum of its radii is pushed apart by half the overlap each. A
// coincident pair is pushed along the x axis, which is the same on every run. Returns true when a pair moved.
function collide(nodes) {
  let moved = false;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i];
      const b = nodes[j];
      const need = a.r + b.r;
      const gap = distance(a, b);
      if (gap >= need - EPS) continue;
      const dx = gap > EPS ? (b.x - a.x) / gap : 1;
      const dz = gap > EPS ? (b.z - a.z) / gap : 0;
      const push = (need - gap) / 2;
      a.x -= dx * push; a.z -= dz * push;
      b.x += dx * push; b.z += dz * push;
      moved = true;
    }
  }
  return moved;
}

// nodes: [{ id, r, theme }], sorted by id. Returns Map<id, { x, z }>. Mutates only its own copies of the nodes.
export function forceLayout(sorted) {
  const nodes = startPositions(sorted);

  const groups = new Map();
  for (const node of nodes) {
    if (!groups.has(node.theme)) groups.set(node.theme, []);
    groups.get(node.theme).push(node);
  }

  let alpha = 1;
  for (let tick = 0; tick < TICKS; tick++) {
    alpha *= ALPHA_DECAY;
    // Cohesion reads the theme's mean position at this tick, so a settling group follows itself.
    for (const group of groups.values()) {
      if (group.length < 2) continue; // a lone node has no mean of its own to seek
      let mx = 0;
      let mz = 0;
      for (const node of group) { mx += node.x; mz += node.z; }
      mx /= group.length;
      mz /= group.length;
      for (const node of group) {
        node.x += (mx - node.x) * COHESION * alpha;
        node.z += (mz - node.z) * COHESION * alpha;
      }
    }
    // Global centring: a very weak pull toward the origin, so the cloud does not drift. It has no edge.
    for (const node of nodes) {
      node.x -= node.x * CENTRING * alpha;
      node.z -= node.z * CENTRING * alpha;
    }
    collide(nodes);
  }

  // The forces only approach separation. This pass makes it exact, without moving anything off the map.
  let settled = false;
  for (let pass = 0; pass < SEPARATION_PASSES && !settled; pass++) settled = !collide(nodes);
  if (!settled) throw new Error('force layout did not separate the Objects');

  return new Map(nodes.map((node) => [node.id, { x: node.x, z: node.z }]));
}
