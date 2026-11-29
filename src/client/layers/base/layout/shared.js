// Geometry shared by the layout and by the shapes derived from it. Positions are { x, z } on the ground plane, in
// world units. Pure: no DOM, no three.js.

// Float tolerance for the overlap checks.
export const EPS = 1e-9;

// Radius of the circle that contains a footprint's rectangle, whatever the Object's rotation. The layout keeps
// these circles apart, so two footprints never share ground even when the Object is drawn turned.
export function radiusOf({ w, d }) {
  return Math.sqrt((w / 2) ** 2 + (d / 2) ** 2);
}

export function distance(a, b) {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

// True when two circles on the ground overlap.
export function overlaps(p, rp, q, rq) {
  return distance(p, q) < rp + rq - EPS;
}
