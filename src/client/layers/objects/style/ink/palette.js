// The themes' ink palettes: one colour family per theme, spread into the tones a printed drawing needs.
// Pure: no canvas, no camera.
import { shadeLightness } from '../../../../world/style.js';
import { hslToHex } from '../../../../world/size.js';
import { CERAMIC, DARK, INK, PALS, WOOD, mix } from '../../../../app/projection.js';
import { SHEET_NAMES } from '../../../../app/sheets.js';

// Wall treatments. A building picks one from its own seed, so neighbours of one theme still differ.
// The kit's surface ramps (projection.js) supply the trim, frame and glass; only the wall hue is ours.
const TREATMENTS = [
  { facade: 'plaster', trim: CERAMIC.l, frame: CERAMIC.d },
  { facade: 'painted', trim: mix(CERAMIC.m, PALS.mustard.l, 0.16), frame: CERAMIC.d },
  { facade: 'brick', trim: mix(CERAMIC.m, PALS.tomato.l, 0.12), frame: DARK.l },
  { facade: 'timber', trim: CERAMIC.m, frame: DARK.m },
];
const AWNINGS = [PALS.tomato.m, PALS.mint.m, PALS.mustard.m, PALS.cobalt.m];
const GLASS = [PALS.mint.l, PALS.cobalt.l, PALS.blush.l, CERAMIC.m];
const FASCIAS = [DARK.m, PALS.cobalt.d, PALS.mint.d, PALS.tomato.d, PALS.blush.d, PALS.mustard.d];

const pick = (list, n) => list[Math.abs(n) % list.length];

// The date shade sets how late in its theme the session is: earlier is lighter, later is darker.
function lightness(style, t) {
  const shade = shadeLightness(style, t);
  return 0.5 + (shade - 0.55) / (0.88 - 0.55) * 0.3; // 0.55..0.88 -> 0.50..0.80
}

export function buildingPalette(style, t, seed) {
  const base = lightness(style, t);
  // Neighbours of one theme still differ: the seed turns the wall a little and the roof a lot.
  const l = base + (((seed >>> 13) % 7) - 3) * 0.014;
  const treatment = pick(TREATMENTS, seed >>> 3);
  const hue = style.hue + (((seed % 11) - 5) * 2.4);
  const sat = style.saturation * 0.5;
  const washed = treatment.facade === 'plaster' && (seed >>> 17) % 5 === 0;
  const wall = hslToHex(washed ? hue + 18 : hue, washed ? sat * 0.2 : sat, washed ? l + 0.1 : treatment.facade === 'brick' ? l - 0.07 : l);
  const roofHue = (seed >>> 19) % 3;
  const roof = roofHue === 0
    ? mix(hslToHex(hue + 12, sat * 0.8, l - 0.16), DARK.m, 0.52)
    : roofHue === 1
      ? mix(hslToHex(hue + 34, 0.34, l - 0.2), WOOD.d, 0.45)
      : mix(hslToHex(hue + 12, sat * 0.8, l - 0.16), DARK.m, 0.3);
  return {
    facade: treatment.facade,
    wall,
    wallMat: { l: mix(wall, CERAMIC.l, 0.16), m: wall, d: mix(wall, DARK.l, 0.22) },
    trim: treatment.trim,
    frame: treatment.frame,
    roof,
    roofTex: pick(SHEET_NAMES, seed >>> 23), // kawara, pantile, slate, plain tiles or copper, by the seed
    roofMat: { l: mix(roof, CERAMIC.l, 0.18), m: roof, d: mix(roof, INK, 0.3) },
    stone: mix(wall, CERAMIC.d, 0.5),
    door: mix(roof, WOOD.d, 0.3),
    glass: pick(GLASS, seed >>> 5),
    awning: pick(AWNINGS, seed >>> 7),
    fascia: pick(FASCIAS, seed >>> 9),
    ink: mix(wall, INK, 0.62),
  };
}

export function treePalette(style, t, seed) {
  const l = lightness(style, t);
  const leaf = hslToHex(style.hue, style.saturation * 0.62, l);
  const alt = hslToHex(style.hue + 24, style.saturation * 0.5, l + 0.06);
  return {
    leaf: { l: mix(leaf, CERAMIC.l, 0.14), m: leaf, d: mix(leaf, INK, 0.34) },
    second: { l: mix(alt, CERAMIC.l, 0.14), m: alt, d: mix(alt, INK, 0.34) },
    share: 0.2 + (Math.abs(seed >>> 11) % 30) / 100,
    bark: mix(WOOD.d, leaf, 0.14),
  };
}
