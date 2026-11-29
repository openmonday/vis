// Layer L3, the ground: the colour of each theme region's ground, the surface of every road, and the water. Pure: no
// DOM, no three.js. It does not change the Objects.
import { themeStyle } from '../../world/style.js';
import { ROADS } from '../base/city/dimensions.js';
import { roadRule } from './road-rules.js';

const CREAM = [240, 231, 211];

// The theme's main tone, half mixed with warm paper: the ground of its region.
export function regionColour(label) {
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

// objects: [{ theme, type }], one or more per theme. boundaries: the boundaries layer. base: the plan's water.
export function buildGround(objects, { outlines, edges }, { blocks = [], canals = [], ponds = [] } = {}) {
  const types = new Map(objects.map(({ theme, type }) => [theme, type]));
  return {
    regionColours: new Map(outlines.map(({ label }) => [label, regionColour(label)])),
    regions: outlines.map(({ label, kind, rect, polygon }) => ({ label, kind, rect, polygon })),
    blocks,
    canals,
    ponds,
    roads: edges.map((edge) => {
      const { width, walk, cars } = ROADS[edge.kind];
      const [a, b] = edge.labels.map((label) => types.get(label) ?? null);
      const surface = edge.kind === 'path' ? 'gravel' : roadRule(a, b);
      return { edge, kind: edge.kind, surface, width, walk, cars, bridge: edge.bridge };
    }),
  };
}
