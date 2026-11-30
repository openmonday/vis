// The ink palettes of the Objects, from their theme's colour family (world/families.js). Pure: no canvas, no camera.
//
// A building takes one of its family's facade tones (now and then a plain cream front instead), and everything else
// from what the whole town shares: grey slate or terracotta roofs, cream trim, one glass. So the themes keep their
// colours and the streets still read as one town. A tree takes its family's foliage and a second tone mixed in.
// The date shade moves the colour only a little: earlier is a touch lighter, later a touch deeper.
import { CERAMIC, INK, WOOD, mix } from '../../../../app/projection.js';
import { SHARED } from '../../../../world/families.js';
import { unitHash } from './building.js';

const pick = (list, r) => list[Math.min(list.length - 1, Math.floor(r * list.length))];

// t: the date shade, 0 for the region's earliest date and 1 for its latest.
function aged(colour, t) {
  const k = Math.min(1, Math.max(0, t)) - 0.5;
  return k < 0 ? mix(colour, '#fffaf0', -k * 0.16) : mix(colour, '#6d5f58', k * 0.1);
}

export function buildingPalette(family, t, seed) {
  const cream = unitHash(seed, 31) < 0.12;
  // The main tone more often than the others, so a theme's colour shows through.
  const r = unitHash(seed, 32);
  const base = cream ? pick(SHARED.creams, unitHash(seed, 33)) : r < 0.4 ? family.walls[0] : pick(family.walls.slice(1), (r - 0.4) / 0.6);
  const wall = aged(base, t);
  const warm = unitHash(seed, 34) < family.warmRoofs;
  const roof = warm ? pick(SHARED.warmRoofs, unitHash(seed, 35)) : pick(SHARED.greyRoofs, unitHash(seed, 35));
  const shutter = family.shutter;
  return {
    wall,
    wallMat: { l: mix(wall, CERAMIC.l, 0.1), m: mix(wall, '#9a8a80', 0.05), d: mix(wall, '#6f6270', 0.22) },
    trim: SHARED.trim,
    frame: mix(wall, '#4f463f', 0.42),
    roof,
    roofTex: warm ? (unitHash(seed, 36) < 0.5 ? 'pantile' : 'kawara') : (unitHash(seed, 36) < 0.6 ? 'slate' : 'tile'),
    roofMat: { l: mix(roof, CERAMIC.l, 0.22), m: roof, d: mix(roof, '#5a5058', 0.3) },
    flatRoof: SHARED.flatRoof,
    stone: mix(wall, CERAMIC.d, 0.45),
    door: mix(shutter, WOOD.d, 0.35),
    glass: mix(SHARED.glass, wall, 0.12),
    awning: pick(family.awnings, unitHash(seed, 37)),
    fascia: shutter,
    ink: mix(wall, INK, 0.6),
  };
}

export function treePalette(family, t, seed) {
  const leaf = aged(family.leaf, t);
  const alt = aged(family.second, t);
  const ramp = (c) => ({ l: mix(c, CERAMIC.l, 0.16), m: c, d: mix(c, '#3d4a3c', 0.32) });
  return {
    leaf: ramp(leaf),
    second: ramp(alt),
    share: family.share + ((seed >>> 11) % 20) / 100 - 0.1,
    bark: mix(WOOD.d, '#5d5048', 0.35),
  };
}
