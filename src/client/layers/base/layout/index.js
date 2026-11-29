// The layout switch: one interface for the simulation that positions every Object. The page switches layouts, so a
// second one can be added here without touching the layers.
//
// Input: nodes [{ id, r, theme }], where r is the circumscribed radius of the Object's footprint. Output:
// Map<id, { x, z }>, the position of every node. No node is dropped.
//
// Every layout gets the nodes in id order and is deterministic before it runs, so the input order never matters.
//
// Layouts: force (force-directed, the default).
import { compareText } from '../../../world/text.js';
import { forceLayout } from './force.js';

const LAYOUTS = {
  force: forceLayout,
};

export const LAYOUT_NAMES = Object.keys(LAYOUTS);
export const DEFAULT_LAYOUT = 'force';

// Checks the nodes, which is a programmer error if it fails. Returns the nodes in id order.
function ordered(nodes) {
  const ids = new Set();
  for (const { id, r } of nodes) {
    if (ids.has(id)) throw new Error(`duplicate Object id "${id}"`);
    ids.add(id);
    if (!(r > 0) || !Number.isFinite(r)) throw new Error(`Object "${id}" needs a radius above zero`);
  }
  return [...nodes].sort((a, b) => compareText(a.id, b.id));
}

export function layout(name, nodes) {
  if (!Object.hasOwn(LAYOUTS, name)) {
    throw new Error(`unknown layout "${name}"; use one of ${LAYOUT_NAMES.join(', ')}`);
  }
  return LAYOUTS[name](ordered(nodes));
}
