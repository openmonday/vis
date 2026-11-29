// The building: a box fold with a gable roof, printed as layered paper.
import { boxFold } from '../../../paper/paperkit-3d.js';
import { accentsFor, shade } from '../../../paper/paperkit-2d.js';
import { buildingParams } from '../../../world/size.js';
import { PRINT_PX_PER_UNIT, colorAt, inBox, windowLayers } from './shared.js';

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

export function buildingForm(height, style, variant, t, paper) {
  const p = buildingParams(height, variant);
  const wall = colorAt(style, t, 0.06), trim = accentsFor(wall)[0], roof = shade(colorAt(style, t, 0.06), -0.42);
  const glass = variant.cols === 3 ? '#f6d68a' : '#3a3e52';
  const door = shade(roof, -0.1);
  const common = { paper, thickness: 0.08, seed: variant.seed + 3, print: { pxPerUnit: PRINT_PX_PER_UNIT } };
  return boxFold({
    ...common, w: p.w, d: p.d, wallH: p.wallH, roofH: p.roofH,
    paints: {
      front: wallPrint(wall, trim, glass, door, variant.cols),
      gable: gablePrint(wall, trim, glass),
      roof: roofPrint(roof, 1),
    },
  });
}
