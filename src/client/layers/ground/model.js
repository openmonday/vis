import { themeStyle } from '../../world/style.js';
import { roadRule } from './road-rules.js';

const CREAM = [240, 231, 211];

function regionColour(label) {
  const { hue, saturation, lightRange: { dark, light } } = themeStyle(label);
  const lightness = (dark + light) / 2;
  const halfChroma = saturation * 0.65 * Math.min(lightness, 1 - lightness);
  // CSS HSL-to-sRGB channel formula, followed by a 1:1 mix with warm paper.
  const channels = [0, 8, 4].map((n, i) => {
    const k = (n + hue / 30) % 12;
    const pigment = 255 * (lightness - halfChroma * Math.max(-1, Math.min(k - 3, 9 - k, 1)));
    return Math.round((pigment + CREAM[i]) / 2).toString(16).padStart(2, '0');
  });
  return `#${channels.join('')}`;
}

export function buildGround(objects, { outlines, edges }) {
  const types = new Map(objects.map(({ theme, type }) => [theme, type]));
  return {
    regionColours: new Map(outlines.map(({ label }) => [label, regionColour(label)])),
    roads: edges.map((edge) => {
      const [a, b] = edge.labels;
      const { type, width } = roadRule(types.get(a), types.get(b));
      return { edge, type, width };
    }),
  };
}
