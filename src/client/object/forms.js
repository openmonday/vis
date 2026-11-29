// Paper-craft forms: one form family per Object type, built from the papercraft kit's structure types
// (src/client/paper, MIT): a slotted full cross for the tree, a box fold with a gable roof for the building.
// Each print is a layered paper collage: every piece is a cut layer with its own shadow and lit lip, as in the
// papercraft method (references/procedural-art.md). The tree follows the kit's tiered pine (examples/countryside.js
// shape.pine and paintPine). Pure parameter functions (variantFor, treeParams, buildingParams) are tested in node;
// the printing needs a browser canvas.
import * as THREE from 'three';
import { crossCard, boxFold } from '../paper/paperkit-3d.js';
import { accentsFor, fillLeaf, mix, rng, shade, spanAt, tierTips } from '../paper/paperkit-2d.js';
import { hashString, shadeLightness } from './style.js';

const PRINT_PX_PER_UNIT = 150; // the Objects are about 2 units tall; prints at this density stay sharp

// Continuous, bounded variation from the session ID. The same ID always gives the same variant.
export function variantFor(id) {
  const seed = hashString(id);
  const r = rng(seed);
  return {
    seed,
    scale: 0.92 + 0.16 * r(),           // 0.92 to 1.08 of the Object's height
    spin: (r() - 0.5) * 0.3,            // about +/-0.15 rad
    widthRatio: 0.85 + 0.25 * r(),      // 0.85 to 1.10
    tiers: 3 + Math.floor(r() * 3),     // 3 to 5 stacked tiers
    cols: 2 + Math.floor(r() * 2),      // 2 or 3 window columns
  };
}

// Pure. Outline sizes of a tree for a height (before the variant's scale).
export function treeParams(height, variant) {
  return { h: height, w: height * 0.64 * variant.widthRatio, tiers: variant.tiers };
}

// Pure. Sizes of a building. The gable peak sits at wallH + roofH, which is the full height.
export function buildingParams(height, variant) {
  const w = height * 0.5 * variant.widthRatio;
  const roofH = height * 0.3;
  return { w, d: w * 0.75, wallH: height - roofH, roofH };
}

// HSL to a hex colour, computed by hand so the colour does not depend on three.js colour management.
export function hslToHex(h, s, l) {
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hp = (((h % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hp % 2) - 1));
  const [r1, g1, b1] = hp < 1 ? [c, x, 0] : hp < 2 ? [x, c, 0] : hp < 3 ? [0, c, x] : hp < 4 ? [0, x, c] : hp < 5 ? [x, 0, c] : [c, 0, x];
  const m = l - c / 2;
  const hex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, '0');
  return `#${hex(r1)}${hex(g1)}${hex(b1)}`;
}

// The colour of the theme at a date shade: its hue and saturation, lightness from the shade.
function colorAt(style, t, lightnessOffset = 0) {
  const l = Math.min(0.92, Math.max(0.2, shadeLightness(style, t) + lightnessOffset));
  return hslToHex(style.hue, style.saturation, l);
}

// ---- tree --------------------------------------------------------------------------------------------------

// The tiered conifer (shape.pine in examples/countryside.js): a trunk stub and stacked zig-zag tiers.
function pineOutline(height, variant) {
  const { w, h, tiers } = treeParams(height, variant);
  const r = rng(variant.seed);
  const notch = 0.7, trunkW = w * 0.15, trunkH = h * 0.1;
  const tierH = (h - trunkH) / tiers, tip = [];
  for (let i = 0; i < tiers; i++) tip.push([(w / 2) * (1 - (i / tiers) * 0.66) * (0.94 + r() * 0.12), trunkH + i * tierH * 0.9]);
  const right = [], ns = Math.max(2, Math.round((tip[0][0] - trunkW / 2) / (w * 0.16))), dep = tierH * 0.1;
  for (let k = 1; k <= ns; k++) {                       // the scalloped underside of the lowest tier
    const x = trunkW / 2 + (tip[0][0] - trunkW / 2) * k / ns, xm = x - (tip[0][0] - trunkW / 2) / ns / 2;
    right.push([xm, trunkH - dep], [x, trunkH]);
  }
  for (let i = 0; i < tiers; i++) {
    if (i > 0) right.push(tip[i]);
    if (i < tiers - 1) right.push([tip[i + 1][0] * notch, tip[i + 1][1] + tierH * 0.05]);
  }
  const R = [[trunkW / 2, 0], [trunkW / 2, trunkH], ...right, [0, h]];
  const L = R.slice(0, -1).reverse().map(([x, y]) => [-x, y]);
  return [...R, ...L];
}

// Each tier is its own cut layer, laid from the bottom up, so each scalloped lower edge overlaps the tier below with a
// pale lip and a short shadow. Needle strokes sit inside each tier. Based on examples/countryside.js paintPine.
function pinePrint(leaf, variant) {
  return (P) => {
    const { box, pts } = P;
    const rnd = rng(variant.seed + 1);
    const cx = (box.x0 + box.x1) / 2;
    const tones = [leaf, mix(leaf, '#c9c27a', 0.12)], pale = mix(leaf, '#f0eaa8', 0.66), dark = shade(leaf, -0.4);
    P.fill(shade(leaf, -0.18));
    P.felt(0.25);
    const st = spanAt(pts, box.y0 + box.h * 0.02) || [cx - box.w * 0.07, cx + box.w * 0.07];
    let tips = tierTips(pts, box);
    if (tips.length < 2) tips = Array.from({ length: variant.tiers }, (_, i) => [box.w * 0.5 * (1 - i / variant.tiers * 0.7), box.y0 + box.h * (0.1 + 0.8 * i / variant.tiers)]);
    P.layer((g) => g.fillRect(st[0] - box.w * 0.03, box.y0 - 1, st[1] - st[0] + box.w * 0.06, tips[0][1] - box.y0 + box.h * 0.06), '#6b3f26', { lip: 0.6 });
    tips.forEach(([hw, yb], k) => {
      const top = k + 1 < tips.length ? Math.min(box.y1 + 1, tips[k + 1][1] + (box.y1 - tips[k + 1][1]) * 0.6) : box.y1 + 1;
      const n = Math.max(3, Math.round(hw * 2 / (box.w * 0.16))), sw = hw * 2.12 / n, dep = Math.min(sw * 0.32, box.h * 0.035);
      P.layer((g) => {
        g.beginPath(); g.moveTo(cx - hw * 1.06, yb + dep);
        for (let i = 0; i < n; i++) { const x0 = cx - hw * 1.06 + i * sw; g.quadraticCurveTo(x0 + sw / 2, yb - dep, x0 + sw, yb + dep); }
        g.lineTo(cx, top); g.closePath(); g.fill();
      }, tones[k % 2], { rim: 1, lip: 0.7, depth: 1 });
      const nh = (Math.min(top, box.y1) - yb) * 0.55;
      P.draw((g) => {                                       // needle strokes, printed
        for (const [col, m] of [[pale, 10 + Math.round(hw / box.w * 12)], [dark, 6 + Math.round(hw / box.w * 8)]]) {
          g.fillStyle = col;
          for (let i = 0; i < m; i++) {
            const u = (rnd() - 0.5) * 1.5, x = cx + u * hw * 0.8, y = yb + dep * 1.5 + rnd() * nh * 0.7;
            fillLeaf(g, x, y, nh * (0.32 + rnd() * 0.14), -Math.PI / 2 + u * 0.55 + (rnd() - 0.5) * 0.25, 0.16);
          }
        }
      });
    });
    P.innerShade(shade(leaf, -0.6), { alpha: 0.32, blurPx: 10 });
  };
}

function treeForm(height, style, variant, t, paper) {
  const leaf = colorAt(style, t);
  return crossCard(pineOutline(height, variant), {
    paper, thickness: 0.08, seed: variant.seed,
    paint: pinePrint(leaf, variant),
    print: { pxPerUnit: PRINT_PX_PER_UNIT }, back: 'mirror',
  });
}

// ---- building ----------------------------------------------------------------------------------------------

// A rectangle inside a printed box, in the box's own units: fx, fy, fw, fh are fractions of the box.
function inBox(box, fx, fy, fw, fh) {
  const x0 = box.x0 + box.w * fx, y0 = box.y0 + box.h * fy;
  return [[x0, y0], [x0 + box.w * fw, y0], [x0 + box.w * fw, y0 + box.h * fh], [x0, y0 + box.h * fh]];
}

// A window: a trim frame, then a glass pane inside it, each a cut layer.
function windowLayers(P, box, fx, fy, fw, fh, trim, glass) {
  P.layer(inBox(box, fx, fy, fw, fh), trim, { depth: 0.7 });
  const i = 0.18;
  P.layer(inBox(box, fx + fw * i, fy + fh * i, fw * (1 - 2 * i), fh * (1 - 2 * i)), glass, { depth: 0.5, lip: 0.6 });
}

function wallPrint(wall, trim, glass, door, cols) {
  return (P) => {
    const { box } = P;
    P.fill(wall);
    P.felt(0.25);
    P.marks('panel', { color: shade(wall, -0.2), size: 0.12, alpha: 0.35, width: 1 });   // siding grooves
    P.layer(inBox(box, 0, 0.9, 1, 0.1), trim, { depth: 0.6 });                            // eave band
    P.layer(inBox(box, 0, 0, 1, 0.12), shade(wall, -0.3), { depth: 0.5 });              // stone base
    const cw = 0.7 / cols;
    for (let c = 0; c < cols; c++) windowLayers(P, box, 0.15 + c * (cw + 0.04) + cw * 0.1, 0.5, cw * 0.8, 0.22, trim, glass);
    P.layer(inBox(box, 0.42, 0.12, 0.16, 0.3), trim, { depth: 0.6 });                     // door frame
    P.layer(inBox(box, 0.45, 0.12, 0.10, 0.27), door, { depth: 0.4, lip: 0.6 });          // door
  };
}

function gablePrint(wall, trim, glass) {
  return (P) => {
    const { box } = P;
    P.fill(wall);
    P.felt(0.6);
    windowLayers(P, box, 0.36, 0.45, 0.28, 0.2, trim, glass);
  };
}

function roofPrint(roof, scale) {
  return (P) => {
    P.fill(roof);
    P.felt(0.25);
    P.marks('scale', { color: shade(roof, -0.3), size: 0.1, alpha: 0.75, density: scale });
  };
}

function buildingForm(height, style, variant, t, paper) {
  const p = buildingParams(height, variant);
  const wall = colorAt(style, t, 0.06), trim = accentsFor(wall)[0], roof = shade(colorAt(style, t, 0.06), -0.42);
  const glass = variant.cols === 3 ? '#f6d68a' : '#3a3e52';
  const door = shade(roof, -0.1);
  const common = { paper, thickness: 0.08, seed: variant.seed + 3, print: { pxPerUnit: PRINT_PX_PER_UNIT } };
  const group = boxFold({
    ...common, w: p.w, d: p.d, wallH: p.wallH, roofH: p.roofH,
    paints: {
      front: wallPrint(wall, trim, glass, door, variant.cols),
      gable: gablePrint(wall, trim, glass),
      roof: roofPrint(roof, 1),
    },
  });
  return group;
}

// ---- placeholder and entry point ----------------------------------------------------------------------------

// The Object with no type (mapping problem, scenario 6): a plain grey block, not a guessed type.
function placeholderForm(height) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, height, 0.6),
    new THREE.MeshLambertMaterial({ color: '#9a958c' }),
  );
  mesh.position.y = height / 2;
  group.add(mesh);
  return group;
}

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
