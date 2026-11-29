import { buildBase } from './base/model.js';
import { buildBoundaries } from './boundaries/model.js';
import { buildDetails } from './details/model.js';
import { buildGround } from './ground/model.js';
import { buildObjects } from './objects/model.js';

function groundFromObjects(objects, { base, boundaries }) {
  // Objects describe appearance and placement; theme labels remain on the base points.
  const themes = new Map(base.points.map(({ id, theme }) => [id, theme]));
  return buildGround(objects.map(({ id, type }) => ({ theme: themes.get(id), type })), boundaries);
}

// Draw order is build order. Each builder after base receives the previous result, a lookup of lower results (for
// example, a ground builder can read both Objects and their boundaries), and the session summaries (the Objects read
// their keywords from them).
const LAYERS = [
  { id: 'base', build: buildBase },
  { id: 'boundaries', build: buildBoundaries },
  { id: 'objects', build: (previous, results, summaries) => buildObjects(previous, results, summaries) },
  { id: 'ground', build: groundFromObjects },
  { id: 'details', build: (ground, results) => buildDetails(ground, results) },
];
const ORDER = LAYERS.map(({ id }) => id);
const MODES = { 'up-to': 'Up to', only: 'Only' };

export const DEFAULT_LAYER_CHOICE = `up-to:${ORDER.at(-1)}`;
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
export function buildLayers(choice, summaries, mapping, layout, containment) {
  const highest = visibleLayers(choice).at(-1);
  let previous, results = {};
  for (const { id, build } of LAYERS) {
    previous = id === 'base' ? build(summaries, mapping, layout, containment) : build(previous, results, summaries);
    results = { ...results, [id]: previous };
    if (id === highest) break;
  }
  return results;
}
