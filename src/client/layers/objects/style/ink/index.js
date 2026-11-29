// The ink style: one Object as a drawn tree, building or placeholder block.
// Trees are built once per session and only projected by a paint; buildings are cheap enough to lay out each time.
import { buildingParams, variantFor } from '../../../../world/size.js';
import { depthOf } from '../../../../app/projection.js';
import { outlineKind, outlineRing } from '../../../../world/outline.js';
import { buildingMarkup, frameOf, placeholderMarkup, roofKind } from './building.js';
import { buildingPalette, treePalette } from './palette.js';
import { TREE_STYLES, drawTree, makeTree } from './tree.js';
import { FULL_CROWN } from '../../crowns.js';

const trees = new Map();

// The footprint corner nearest the viewer: ordering Objects by it keeps a row of neighbours from overlapping wrongly.
function nearCorner(corners, h) {
  let best = null;
  for (const [x, y] of corners) {
    const d = depthOf([x, y, h / 2]);
    if (!best || d > best.d) best = { d, at: [x, y, h / 2] };
  }
  return best.at;
}

// crowns: the crown budget's share for a tree ({ count, scale }, from crowns.js); the full crown when none is given.
export function inkObject({ id, type, style, height, shade, x, z, turn = 0, use = null, toRoad = null, name = null }, { crowns = FULL_CROWN } = {}) {
  const variant = variantFor(id);
  const h = height * variant.scale;

  if (type === 'tree') {
    const palette = treePalette(style, shade, variant.seed);
    const form = TREE_STYLES[variant.seed % TREE_STYLES.length];
    const stamp = `${x}:${z}:${h}:${form}:${crowns.count}:${crowns.scale}`;
    let cached = trees.get(id);
    if (!cached || cached.stamp !== stamp) {
      cached = { stamp, tree: makeTree(form, { x, z, H: h, seed: variant.seed, m: palette.leaf, m2: palette.second, share2: palette.share, crowns }) };
      trees.set(id, cached);
    }
    const { tree } = cached;
    return {
      key: `object:${id}`,
      at: [x, z, h / 2],
      fp: [[x - tree.ext, z - tree.ext], [x + tree.ext, z - tree.ext], [x + tree.ext, z + tree.ext], [x - tree.ext, z + tree.ext]],
      z1: tree.zTop,
      build: () => drawTree(tree, { bark: palette.bark, palette, m: palette.leaf, m2: palette.second, share: palette.share }),
    };
  }

  if (type === 'building') {
    const p = buildingParams(h, variant);
    const ring = outlineRing(outlineKind(id), p.w, p.d, variant.seed);
    const frame = frameOf({ x, z, turn });
    const corners = ring.map(([a, b]) => frame.W([a, b, 0]));
    // The roof kind (building.js) decides the wall height: a pitched roof sits on the full wall, a flat one on a parapet.
    const roof = roofKind(ring, variant.seed);
    const wallH = roof === 'flat' ? h - 0.03 : p.wallH;
    const palette = buildingPalette(style, shade, variant.seed);
    return {
      key: `object:${id}`,
      at: nearCorner(corners, h),
      fp: corners,
      z1: h,
      build: () => buildingMarkup({
        ring, wallH, roofH: h - wallH, P: palette, frame, seed: variant.seed,
        roof, cols: variant.cols, use, toRoad, name, roofTex: palette.roofTex,
      }),
    };
  }

  const w = 0.34, ph = h * 0.5;
  return {
    key: `object:${id}`,
    at: [x, z, h / 2],
    fp: [[x - w, z - w], [x + w, z - w], [x + w, z + w], [x - w, z + w]],
    z1: ph,
    build: () => placeholderMarkup({ x0: x - w, y0: z - w, x1: x + w, y1: z + w, h: ph }),
  };
}
