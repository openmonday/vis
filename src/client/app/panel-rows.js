// The rows of the page panel, as plain data: the layer rows and the theme regions. Pure: no DOM, no three.js.
import { hslToHex } from '../world/size.js';
import { themeStyle } from '../world/style.js';
import { compareText } from '../world/text.js';

// The name of each layer, from the glossary. Keyed by layer id.
export const LAYER_NAMES = Object.freeze({
  base: 'Base', boundaries: 'Boundaries', objects: 'Objects', ground: 'Ground', details: 'Details',
});

// One row per layer, in order, bottom first. The world shows every layer up to the top one: those are included, and
// the top one is selected.
export function layerRows(top, order) {
  const index = order.indexOf(top);
  return order.map((id, i) => ({ id, name: LAYER_NAMES[id] ?? id, included: i <= index, selected: i === index }));
}

// The swatch of a theme: the mid tone of its Objects' colour family (see objects/style/ink/palette.js), round for a
// theme of trees and square for one of buildings.
export function themeSwatch(theme, type) {
  const { hue, saturation } = themeStyle(theme);
  const tree = type === 'tree';
  return { colour: hslToHex(hue, saturation * (tree ? 0.62 : 0.5), 0.64), shape: tree ? 'round' : 'square' };
}

// One row per theme region: its session count, its swatch and its district, to fly to.
// Sorted by count, most first; equal counts by name.
export function themeRows({ points, centroids, districts }) {
  const types = new Map();
  for (const point of points) if (!types.has(point.theme)) types.set(point.theme, point.type);
  const rows = centroids.map(({ label, count }) => ({
    label,
    count,
    swatch: themeSwatch(label, types.get(label)),
    rect: districts.find((d) => d.label === label).rect,
  }));
  return rows.sort((a, b) => b.count - a.count || compareText(a.label, b.label));
}
