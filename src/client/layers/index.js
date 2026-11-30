import { buildBase } from './base/model.js';
import { buildBoundaries } from './boundaries/model.js';
import { buildDetails } from './details/model.js';
import { buildGround } from './ground/model.js';
import { buildObjects } from './objects/model.js';

function groundFromObjects(objects, { base, boundaries }) {
  return buildGround(objects.map(({ theme, type, family }) => ({ theme, type, family })), boundaries, base);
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
export const LAYER_ORDER = ORDER;
// The layer shown is the top one: every layer up to it, in order.
export const DEFAULT_LAYER = ORDER.at(-1);

export function visibleLayers(top, order = ORDER) {
  const index = order.indexOf(top);
  if (index < 0) throw new Error(`unknown layer "${top}"`);
  return order.slice(0, index + 1);
}

// options: { town }, a town template to lay the world out on (layers/base/town/fit.js); none for the city plan.
export function buildLayers(top, summaries, mapping, options = {}) {
  const highest = visibleLayers(top).at(-1);
  let previous, results = {};
  for (const { id, build } of LAYERS) {
    previous = id === 'base' ? build(summaries, mapping, options) : build(previous, results, summaries);
    results = { ...results, [id]: previous };
    if (id === highest) break;
  }
  return results;
}
