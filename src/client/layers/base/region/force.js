// Method B: force-directed placement of the region circles. The structure follows d3-force
// (.context/reference/d3-force/src/simulation.js): a spiral start, alpha cooling, velocity decay, a centring force,
// a many-body repulsion and a collision force, each applied to velocities before positions move.
// Differences from d3: a fixed number of ticks and no timer, so the result is the same on every run; a seeded
// sequence for the jiggle of coincident circles; and a separation pass at the end, so no two circles overlap.
import { hashString, seededRandom } from '../../../world/hash.js';

export const TICKS = 300;                                    // fixed, so the result is the same on every run
export const ALPHA_MIN = 0.001;                              // alpha falls from 1 to this over TICKS (as d3)
export const ALPHA_DECAY = 1 - ALPHA_MIN ** (1 / TICKS);     // as d3's alphaDecay
export const VELOCITY_DECAY = 0.6;                           // as d3's velocityDecay: velocities keep 1 - 0.6
export const START_SPACING = 4;                              // world units; the spiral's scale, as d3's initialRadius
export const PULL = 0.05;                                    // weak pull of each region toward the origin, times alpha
export const REPULSION = 4;                                  // many-body strength, times the other region's radius squared
export const LEGALIZE_PASSES = 2000;                         // separation passes after the ticks, at most
const SEED = 1;                                              // fixed seed for the jiggle of coincident circles
const EPS = 1e-9;
const INITIAL_ANGLE = Math.PI * (3 - Math.sqrt(5));          // the golden angle, as d3's initialAngle

// sorted: [{ label, radius }] in label order. clearance: the empty space kept between circles.
// Returns Map<label, { x, z }>.
export function forceRegions(sorted, clearance) {
  const rng = seededRandom(SEED);
  const jiggle = () => (rng() - 0.5) * 1e-6;
  const nodes = sorted.map((r, i) => {
    // Start on a spiral by sorted index, turned by an angle from the label's hash.
    const radius = START_SPACING * Math.sqrt(0.5 + i);
    const angle = i * INITIAL_ANGLE + (hashString(r.label) / 2 ** 32) * 2 * Math.PI;
    return { label: r.label, r: r.radius, x: radius * Math.cos(angle), y: radius * Math.sin(angle), vx: 0, vy: 0 };
  });

  // The unit vector from a to b, or a tiny jiggled one when the two coincide.
  const unitBetween = (a, b) => {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    if (dx === 0 && dy === 0) { dx = jiggle(); dy = jiggle(); }
    const d = Math.hypot(dx, dy);
    return { ux: dx / d, uy: dy / d, d };
  };

  // A pair pushed apart by an amount: the smaller circle moves more, so each share is the other circle's radius
  // squared over the sum of both.
  const separate = (a, b, amount) => {
    const share = (b.r * b.r) / (a.r * a.r + b.r * b.r);
    return { toA: amount * share, toB: amount * (1 - share) };
  };

  let alpha = 1;
  for (let t = 0; t < TICKS; t++) {
    alpha += (0 - alpha) * ALPHA_DECAY;
    for (const n of nodes) {
      n.vx -= n.x * PULL * alpha;
      n.vy -= n.y * PULL * alpha;
    }
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const { ux, uy, d } = unitBetween(a, b);
        // Repulsion: each pushes the other away, by the other's radius squared over the distance squared.
        const kA = (REPULSION * alpha * b.r * b.r) / (d * d);
        const kB = (REPULSION * alpha * a.r * a.r) / (d * d);
        b.vx += ux * kA; b.vy += uy * kA;
        a.vx -= ux * kB; a.vy -= uy * kB;
        // Collision: circles keep their radii and the clearance apart.
        const gap = a.r + b.r + clearance - d;
        if (gap > 0) {
          const { toA, toB } = separate(a, b, gap);
          a.vx -= ux * toA; a.vy -= uy * toA;
          b.vx += ux * toB; b.vy += uy * toB;
        }
      }
    }
    for (const n of nodes) {
      n.vx *= 1 - VELOCITY_DECAY;
      n.vy *= 1 - VELOCITY_DECAY;
      n.x += n.vx;
      n.y += n.vy;
    }
  }

  // The forces only approach the separation. This pass makes it exact.
  let settled = false;
  for (let pass = 0; pass < LEGALIZE_PASSES && !settled; pass++) {
    settled = true;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const a = nodes[i];
        const b = nodes[j];
        const need = a.r + b.r + clearance;
        const { ux, uy, d } = unitBetween(a, b);
        if (d >= need - EPS) continue;
        settled = false;
        const { toA, toB } = separate(a, b, need - d);
        a.x -= ux * toA; a.y -= uy * toA;
        b.x += ux * toB; b.y += uy * toB;
      }
    }
  }
  if (!settled) throw new Error('force arrangement did not separate the regions');

  return new Map(nodes.map((n) => [n.label, { x: n.x, z: n.y }]));
}
