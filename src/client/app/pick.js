// Picking: which Object is under the pointer. Pure: no DOM, no drawing state.
//
// The painter keeps each stander of the still frame as a raster (painter.js rasterOf). A point hits a stander where
// that raster has ink: the drawn silhouette itself, so a gabled roof, a crown or the gap between two trees are judged
// by what was painted, not by a box round it. The standers are walked front to back, so the nearest one wins.

// Clicks: a pointer that comes up within SLOP css pixels of where it went down is a click, not a drag.
export const SLOP = 4;
// Ink fainter than this alpha (0 to 255) does not count: the soft edge of a halo or a shadow-like wash.
export const SOLID = 48;

export function isClick(down, up, slop = SLOP) {
  return Math.hypot(up[0] - down[0], up[1] - down[1]) <= slop;
}

export const inBox = ([x0, y0, x1, y1], [x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1;

// The alpha channel of an RGBA image ({ data, width, height }, as getImageData gives it).
export function alphaMask({ data, width, height }) {
  const alpha = new Uint8Array(width * height);
  for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
  return { alpha, width, height };
}

// Is there ink at pixel (px, py) of a mask, or within `radius` pixels of it? The radius forgives a pointer that rests
// on a thin trunk or between the leaves of a crown.
export function maskHit({ alpha, width, height }, px, py, radius = 0, solid = SOLID) {
  const cx = Math.round(px), cy = Math.round(py), r = Math.max(0, Math.round(radius));
  for (let y = Math.max(0, cy - r); y <= Math.min(height - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(width - 1, cx + r); x++) {
      if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) continue;
      if (alpha[y * width + x] >= solid) return true;
    }
  }
  return false;
}

// The first of `items`, taken from the last (the front of a back-to-front order) to the first, that `hits` the
// point; null when none does. Items whose box misses the point are skipped before the costlier test.
// items: [{ box: [x0, y0, x1, y1], ... }]; hits(item) -> boolean.
export function pickFront(items, point, hits) {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i];
    if (inBox(item.box, point) && hits(item)) return item;
  }
  return null;
}

// Whether two screen boxes overlap.
export const boxesMeet = (a, b) => a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3];
