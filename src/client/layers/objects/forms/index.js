// Paper-craft forms: one form family per Object type, built from the papercraft kit's structure types
// (src/client/paper, MIT): a slotted full cross for the tree, a box fold with a gable roof for the building.
// Each print is a layered paper collage: every piece is a cut layer with its own shadow and lit lip, as in the
// papercraft method (references/procedural-art.md). The tree follows the kit's tiered pine (examples/countryside.js
// shape.pine and paintPine). The printing needs a browser canvas.
import { variantFor } from '../../../world/size.js';
import { buildingForm } from './building.js';
import { placeholderForm } from './placeholder.js';
import { treeForm } from './tree.js';

// Builds one Object. type: 'tree', 'building', or null (placeholder). paper: the paperTextures() result of the
// renderer (required for tree and building). height and t (the date shade) come from details.js.
export function buildObject(type, style, id, height, t, { paper = null } = {}) {
  const variant = variantFor(id);
  const h = height * variant.scale;
  let group;
  if (type === 'tree' || type === 'building') {
    if (!paper) throw new Error(`buildObject("${type}") needs { paper } from paperTextures(renderer)`);
    group = type === 'tree' ? treeForm(h, style, variant, t, paper) : buildingForm(h, style, variant, t, paper);
    group.rotation.y = variant.spin;
  } else {
    group = placeholderForm(height);
  }
  group.userData = { type, id };
  return group;
}
