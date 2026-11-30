// The ink style: one Object as a drawn tree, building or placeholder block.
//
// Each Object becomes a stander for the painter: its footprint and height (the painter orders standers by them), the
// world box it fills (for culling), its shadow on the ground (the ground print draws all shadows at once), and
// paint(ctx, view, env), which draws it for the current camera. A building is recorded once into a retained model
// (app/ink.js) and only projected by each paint; a tree is drawn into a sprite (app/sprites.js) and placed.
import { buildingParams, variantFor } from '../../../../world/size.js';
import { CAM_K, P, groundShadow } from '../../../../app/projection.js';
import { Sketch, drawModel, project } from '../../../../app/ink.js';
import { outlineKind, outlineRing } from '../../../../world/outline.js';
import { buildingSketch, frameOf, placeholderSketch, roofKind } from './building.js';
import { buildingPalette, treePalette } from './palette.js';
import { TREE_STYLES, drawTree, makeTree } from './tree.js';
import { FULL_CROWN } from '../../crowns.js';

const square = (x, z, r) => [[x - r, z - r], [x + r, z - r], [x + r, z + r], [x - r, z + r]];
const circle = (x, z, r, n) => Array.from({ length: n }, (_, i) => {
  const a = (i / n) * Math.PI * 2;
  return [x + Math.cos(a) * r, z + Math.sin(a) * r];
});

// A stander drawn from a model recorded on first use.
export function modelStander({ key, fp, z1, shadow, record }) {
  let model = null;
  const ensure = () => {
    if (!model) {
      const sketch = new Sketch();
      record(sketch);
      model = sketch.finish();
    }
    return model;
  };
  return {
    key, fp, z1, shadow,
    get box() { return ensure().box; },
    at: [fp.reduce((s, p) => s + p[0], 0) / fp.length, fp.reduce((s, p) => s + p[1], 0) / fp.length, z1 / 2],
    paint: (ctx, view) => drawModel(ctx, ensure(), view),
  };
}

// A tree as a stander drawn from a sprite. palette: from treePalette; crowns: { count, scale } (crowns.js).
export function treeStander({ key, x, z, h, seed, palette, crowns = FULL_CROWN, forms = TREE_STYLES }) {
  const form = forms[seed % forms.length];
  const tree = makeTree(form, { x, z, H: h, seed, m: palette.leaf, m2: palette.second, share2: palette.share, crowns });
  const { ext, zTop } = tree;
  const sprite = {
    key: `${key}:${crowns.count}`,
    anchor: [x, z, 0],
    box: [x - ext, z - ext, 0, x + ext, z + ext, zTop],
    markup: () => drawTree(tree, { bark: palette.bark, palette, m: palette.leaf, m2: palette.second, share: palette.share }),
    project: P,
    // The stand-in: a trunk and a round crown in the leaf colour.
    rough: (ctx, at, view) => {
      const [cx, cy] = project(view.rows, x, z, zTop * 0.62);
      const r = ext * 0.9 * CAM_K;
      ctx.strokeStyle = palette.bark;
      ctx.lineWidth = 0.08 * CAM_K;
      ctx.beginPath(); ctx.moveTo(at[0], at[1]); ctx.lineTo(cx, cy); ctx.stroke();
      ctx.fillStyle = palette.leaf.m;
      ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    },
  };
  return {
    key,
    at: [x, z, h / 2],
    fp: square(x, z, Math.min(ext, Math.max(0.12, h * 0.2))),
    z1: zTop,
    box: sprite.box,
    shadow: groundShadow(square(x, z, 0.08), h * 0.55, circle(x, z, ext * 0.55, 10)),
    paint: (ctx, view, env) => env.sprites.draw(ctx, view, sprite, project(view.rows, x, z, 0)),
  };
}

// crowns: the crown budget's share for a tree ({ count, scale }, from crowns.js); the full crown when none is given.
// The Object's own fields go on the stander too (`object`), so the page can find which Object is under the pointer.
export function inkObject(record, { crowns = FULL_CROWN } = {}) {
  const stander = inkStander(record, { crowns });
  stander.object = record.id;
  return stander;
}

function inkStander({
  id, type, family, height, shade, x, z, turn = 0, use = null, toRoad = null, name = null, footprint = null, outline = null,
  landmark = false, pitched = false,
}, { crowns }) {
  const variant = variantFor(id);
  const h = height * variant.scale;

  if (type === 'tree') {
    const palette = treePalette(family, shade, variant.seed);
    return treeStander({ key: `object:${id}`, x, z, h, seed: variant.seed, palette, crowns });
  }

  if (type === 'building') {
    const p = buildingParams(h, variant);
    // The plan reserved the footprint; the building fills it (a landmark's is wider than its height alone makes it).
    const w = footprint?.w ?? p.w, d = footprint?.d ?? p.d;
    // A town's building keeps its own outline (base/town/outline.js); a building of the city plan takes a made-up one.
    const ring = outline ? outline.ring
      : landmark ? outlineRing('rect', w, d, variant.seed) : outlineRing(outlineKind(id), w, d, variant.seed);
    const frame = frameOf({ x, z, turn });
    const corners = ring.map(([a, b]) => frame.W([a, b, 0]));
    // The roof kind (building.js) decides the wall height: a pitched roof sits on the full wall, a flat one on a parapet.
    // A landmark always has a hipped roof.
    // A town's outline that is neither a box nor square wings can only take a flat roof.
    const kind = outline?.form === 'flat' ? 'flat' : roofKind(ring, variant.seed);
    const roof = outline?.form === 'flat' ? 'flat'
      : landmark ? (ring.length === 4 ? 'hipped' : 'wings') : pitched && kind === 'flat' ? (variant.seed & 1 ? 'hipped' : 'gabled') : kind;
    // A pitched roof rises at about thirty degrees from its eaves, so a wide building gets a low roof, not a pyramid.
    const roofH = Math.min(h - p.wallH, (Math.min(w, d) / 2) * 0.58);
    const wallH = roof === 'flat' ? h - 0.03 : h - roofH;
    const palette = buildingPalette(family, shade, variant.seed);
    const ground = corners.map(([a, b]) => [a, b]);
    return modelStander({
      key: `object:${id}`,
      fp: ground,
      z1: h,
      shadow: groundShadow(ground, roof === 'flat' ? wallH : wallH + (h - wallH) * 0.6),
      record: (sketch) => buildingSketch(sketch, {
        ring, wallH, roofH: h - wallH, P: palette, frame, seed: variant.seed,
        roof, cols: variant.cols, use, toRoad, name, roofTex: palette.roofTex, landmark,
      }),
    });
  }

  const w = 0.34, ph = h * 0.5;
  const fp = square(x, z, w);
  return modelStander({
    key: `object:${id}`,
    fp,
    z1: ph,
    shadow: groundShadow(fp, ph),
    record: (sketch) => placeholderSketch(sketch, { x0: x - w, y0: z - w, x1: x + w, y1: z + w, h: ph }),
  });
}
