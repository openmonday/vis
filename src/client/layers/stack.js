import { buildBase } from './base.js';
import { buildBoundaries } from './boundaries.js';
import { buildObjects } from './objects.js';

// Draw order is build order. Each builder after base receives the previous result and a lookup of
// lower results (for example, a ground builder can read both Objects and their boundaries).
const LAYERS = [
  { id: 'base', build: buildBase },
  { id: 'boundaries', build: buildBoundaries },
  { id: 'objects', build: buildObjects },
];
const ORDER = LAYERS.map(({ id }) => id);
const MODES = { 'up-to': 'Up to', only: 'Only' };

export const DEFAULT_LAYER_CHOICE = 'up-to:base';
export const LAYER_CHOICES = Object.entries(MODES).flatMap(([mode, text]) => ORDER.map((id) => ({
  value: `${mode}:${id}`, label: `${text} ${id}`,
})));

export function visibleLayers(choice, order = ORDER) {
  const [mode, id, extra] = choice.split(':');
  const index = order.indexOf(id);
  if (extra !== undefined || !Object.hasOwn(MODES, mode) || index < 0) {
    throw new Error(`unknown layer choice "${choice}"`);
  }
  return mode === 'only' ? [id] : order.slice(0, index + 1);
}

// Even in "only" mode, compute its prerequisites; the caller draws only the selected results.
export function buildLayers(choice, summaries, mapping, method, placement) {
  const highest = visibleLayers(choice).at(-1);
  let previous, results = {};
  for (const { id, build } of LAYERS) {
    previous = id === 'base' ? build(summaries, mapping, method, placement) : build(previous, results);
    results = { ...results, [id]: previous };
    if (id === highest) break;
  }
  return results;
}
