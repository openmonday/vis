// The ground area of one Object: its footprint. Browser-safe: no DOM, no node modules. The sizes come from the same
// functions the page builds the Object with (forms.js), so a region's area matches the Objects it holds.
import { buildingParams, treeParams, variantFor } from '../../world/size.js';

// Footprint of the Object the page would build for a type, a height and a session ID: { w, d }.
// A theme with no usable type gets the placeholder box (forms.js placeholderForm).
export function footprintOf(type, height, id) {
  const variant = variantFor(id);
  const h = height * variant.scale;
  if (type === 'tree') {
    const w = treeParams(h, variant).w;
    return { w, d: w };
  }
  if (type === 'building') {
    const { w, d } = buildingParams(h, variant);
    return { w, d };
  }
  return { w: 0.6, d: 0.6 };
}

// The ground area of a footprint: width times depth.
export function areaOf({ w, d }) {
  return w * d;
}
