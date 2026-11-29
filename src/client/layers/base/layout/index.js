// The layout switch: one interface for the simulation that positions every Object. The page switches layouts, so a
// second one can be added here without touching the layers.
//
// Input: nodes [{ id, theme, w, d, turn }], the Object's footprint (w by d) and its rotation on the ground. Output:
// { positions: Map<id, { x, z }>, blocks }, the position of every node and, when the layout plans them, the block
// rectangles the theme regions are drawn from. No node is dropped.
//
// Every layout gets the nodes in id order and is deterministic before it runs, so the input order never matters.
//
// Layouts: plan (rectangular blocks in rows, the default), force (force-directed), pack (theme discs packed together).
import { compareText } from '../../../world/text.js';
import { forceLayout } from './force.js';
import { packLayout } from './pack.js';
import { planLayout } from './plan.js';

const LAYOUTS = {
  plan: planLayout,
  force: forceLayout,
  pack: packLayout,
};

export const LAYOUT_NAMES = Object.keys(LAYOUTS);
export const DEFAULT_LAYOUT = 'plan';

// Checks the nodes, which is a programmer error if it fails. Returns the nodes in id order.
function ordered(nodes) {
  const ids = new Set();
  for (const { id, w, d } of nodes) {
    if (ids.has(id)) throw new Error(`duplicate Object id "${id}"`);
    ids.add(id);
    if (!(w > 0) || !Number.isFinite(w)) throw new Error(`Object "${id}" needs a width above zero`);
    if (!(d > 0) || !Number.isFinite(d)) throw new Error(`Object "${id}" needs a depth above zero`);
  }
  // An Object with no turn in the objects layer stands square to the axes.
  return [...nodes].map((node) => ({ ...node, turn: node.turn ?? 0 }))
    .sort((a, b) => compareText(a.id, b.id));
}

export function layout(name, nodes) {
  if (!Object.hasOwn(LAYOUTS, name)) {
    throw new Error(`unknown layout "${name}"; use one of ${LAYOUT_NAMES.join(', ')}`);
  }
  const result = LAYOUTS[name](ordered(nodes));
  return result instanceof Map ? { positions: result, blocks: null } : result;
}
