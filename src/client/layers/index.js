import { buildBase } from './base/model.js';
import { buildDetails } from './details/model.js';
import { buildObjects } from './objects/model.js';

// The layers show how the world is made, one step on another: the sessions laid out as points (base), the Objects
// that stand on them (objects), the town's streets, water and green round them (ground), and the people, cars and
// boats (details). Each builder after base receives the previous result and a lookup of lower results.
const LAYERS = [
  { id: 'base', build: buildBase },
  { id: 'objects', build: (_base, results) => buildObjects(results) },
  { id: 'ground', build: (_objects, { base }) => base.town.ground },
  { id: 'details', build: (_ground, { base }) => buildDetails(base.town) },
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

// options: { town }, the town templates to lay the world out on (layers/base/town/fit.js).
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
