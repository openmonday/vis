// Pure size parameters of the Object forms. No DOM, no three.js, so the layout can size
// Objects without rendering them.
import { hashString, seededRandom } from './hash.js';

// Continuous, bounded variation from the session ID. The same ID always gives the same variant.
export function variantFor(id) {
  const seed = hashString(id);
  const r = seededRandom(seed);
  return {
    seed,
    scale: 0.92 + 0.16 * r(),           // 0.92 to 1.08 of the Object's height
    spin: (r() - 0.5) * 0.3,            // about +/-0.15 rad
    widthRatio: 0.85 + 0.25 * r(),      // 0.85 to 1.10
    tiers: 3 + Math.floor(r() * 3),     // 3 to 5 stacked tiers
    cols: 2 + Math.floor(r() * 2),      // 2 or 3 window columns
  };
}

// Pure. Outline sizes of a tree for a height (before the variant's scale).
export function treeParams(height, variant) {
  return { h: height, w: height * 0.64 * variant.widthRatio, tiers: variant.tiers };
}

// Pure. Sizes of a building. The gable peak sits at wallH + roofH, which is the full height.
export function buildingParams(height, variant) {
  const w = height * 0.5 * variant.widthRatio;
  const roofH = height * 0.3;
  return { w, d: w * 0.75, wallH: height - roofH, roofH };
}

// HSL to a hex colour, computed by hand so the colour does not depend on three.js colour management.
export function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = l - c / 2;
  const hex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${hex(r1)}${hex(g1)}${hex(b1)}`;
}
