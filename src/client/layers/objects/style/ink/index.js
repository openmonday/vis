// The ink style: one Object as a drawn tree, building or placeholder block.
// Trees are built once per session and only projected by a paint; buildings are cheap enough to lay out each time.
import { buildingParams, variantFor } from '../../../../world/size.js';
import { depthOf } from '../../../../app/projection.js';
import { buildingMarkup, placeholderMarkup } from './building.js';
import { buildingPalette, treePalette } from './palette.js';
import { TREE_STYLES, drawTree, makeTree } from './tree.js';

const trees = new Map();

// The footprint corner nearest the viewer: ordering Objects by it keeps a row of neighbours from overlapping wrongly.
function nearCorner(x0, y0, x1, y1, h) {
  let best = null;
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]) {
    const d = depthOf([x, y, h / 2]);
    if (!best || d > best.d) best = { d, at: [x, y, h / 2] };
  }
  return best.at;
}

export function inkObject({ id, type, style, height, shade, x, z }) {
  const variant = variantFor(id);
  const h = height * variant.scale;

  if (type === 'tree') {
    const palette = treePalette(style, shade, variant.seed);
    const form = TREE_STYLES[variant.seed % TREE_STYLES.length];
    const stamp = `${x}:${z}:${h}:${form}`;
    let cached = trees.get(id);
    if (!cached || cached.stamp !== stamp) {
      cached = { stamp, tree: makeTree(form, { x, z, H: h, seed: variant.seed, m: palette.leaf, m2: palette.second, share2: palette.share }) };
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
    const x0 = x - p.w / 2, x1 = x + p.w / 2, y0 = z - p.d / 2, y1 = z + p.d / 2;
    const roof = variant.seed % 4 === 0 ? 'flat' : 'gabled';
    const wallH = roof === 'flat' ? h - 0.03 : p.wallH;
    const palette = buildingPalette(style, shade, variant.seed);
    return {
      key: `object:${id}`,
      at: nearCorner(x0, y0, x1, y1, h),
      fp: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]],
      z1: h,
      build: () => buildingMarkup({
        x, z, x0, y0, x1, y1, wallH, roofH: h - wallH, P: palette,
        seed: variant.seed, roof, cols: variant.cols,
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
