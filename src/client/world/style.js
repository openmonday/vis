// Theme style and the date-shade lightness. Pure: no DOM, no three.js.
// All values are bounded ranges. The hash only chooses a point inside each range.
import { hashString } from './hash.js';

// Shared by all Objects of one theme. Different labels get different hues, or at least
// different layer counts and cut jitter. The Object styles turn these into their own palettes.
export function themeStyle(theme) {
  const h = hashString(theme);
  return {
    hue: h % 360,                                   // degrees
    saturation: 0.5 + (((h >>> 8) % 100) / 100) * 0.2,   // 0.5 to 0.7: colourful, but still printable
    lightRange: { dark: 0.55, light: 0.88 },        // lightness at the latest and earliest date
    layers: 3 + ((h >>> 16) % 3),                    // 3 to 5 stacked paper layers
    cutJitter: 0.03 + (((h >>> 20) % 4) * 0.01),     // 0.03 to 0.06 of the form's size
  };
}

// t is the date shade from details.js: 0 is the earliest date in the region (lightest),
// 1 is the latest (darkest). The result stays inside the style's lightness range.
export function shadeLightness(style, t) {
  const clamped = Math.min(1, Math.max(0, t));
  const { dark, light } = style.lightRange;
  return light - clamped * (light - dark);
}
