// The rows of the page panel, as plain data: the layer rows and the theme regions. Pure: no DOM, no three.js.
import { mainColour } from '../world/palette.js';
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

// The swatch of a theme: the main colour of its palette entry (world/palette.js), round for a theme of trees and square for
// one of buildings.
export function themeSwatch(family, type) {
  const tree = type === 'tree';
  return { colour: family ? mainColour(family) : '#c6ccce', shape: tree ? 'round' : 'square' };
}

// One row per theme region: its session count, its swatch and its district, to fly to.
// Sorted by count, most first; equal counts by name.
export function themeRows({ points, centroids, districts }) {
  const first = new Map();
  for (const point of points) if (!first.has(point.theme)) first.set(point.theme, point);
  const rows = centroids.map(({ label, count }) => ({
    label,
    count,
    swatch: themeSwatch(first.get(label)?.family, first.get(label)?.type),
    rect: districts.find((d) => d.label === label).rect,
  }));
  return rows.sort((a, b) => b.count - a.count || compareText(a.label, b.label));
}
