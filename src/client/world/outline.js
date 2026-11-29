// The outline (轮廓) of a building's ground plan: a rectangle, an L shape, or a rectangle with a notch on the front.
// Pure: no DOM, no three.js. The outline sits inside the same width and depth the layout reserves, so it never changes
// the layout. The ring is in the building's own frame, centred on the origin, counter-clockwise (x right, y up).
import { hashString } from './hash.js';

export const OUTLINE_KINDS = Object.freeze(['rect', 'L', 'notch']);

// rect in half the sessions, L and notch in a quarter each.
export function outlineKind(id) {
  const r = hashString(`${id}:outline`) % 4;
  return r < 2 ? 'rect' : r === 2 ? 'L' : 'notch';
}

// The ring for one kind, width w (x) and depth d (y). seed mirrors the shape so the cut is not always the same corner.
export function outlineRing(kind, w, d, seed = 0) {
  const sx = seed & 1 ? -1 : 1, sy = seed & 2 ? -1 : 1;
  // unit points in [-1, 1]; L is the square with its top-right quarter cut away, notch a bay out of the front.
  const unit = kind === 'L'
    ? [[-1, -1], [1, -1], [1, 0], [0, 0], [0, 1], [-1, 1]]
    : kind === 'notch'
      ? [[-1, -1], [-0.35, -1], [-0.35, -0.5], [0.35, -0.5], [0.35, -1], [1, -1], [1, 1], [-1, 1]]
      : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const ring = unit.map(([u, v]) => [u * sx * w / 2, v * sy * d / 2]);
  // Mirroring one axis reverses the winding; keep it counter-clockwise.
  const area = ring.reduce((s, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return s + p[0] * q[1] - q[0] * p[1];
  }, 0);
  return area < 0 ? ring.reverse() : ring;
}
