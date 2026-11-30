// The ink palettes of the Objects, from their theme's palette entry (world/palette.js). Pure: no canvas, no camera.
//
// Every colour of an Object comes from its theme's entry at its date shade: the walls at the shade itself, the roof a
// step deeper, a flat roof a step paler, the shutters and the awning deeper still. Only what no theme owns (the trim,
// the glass, the bark) is neutral. Nothing is picked at random, so two Objects of one theme and one date are the
// same colour, and the colour says only two things: the theme, and how early or late.
import { CERAMIC, INK, mix } from '../../../../app/projection.js';
import { NEUTRAL, tone } from '../../../../world/palette.js';
import { unitHash } from './building.js';

// The light, middle and dark faces of one colour, as the ink shades a box.
const faces = (c) => ({ l: mix(c, CERAMIC.l, 0.12), m: c, d: mix(c, '#4c4650', 0.24) });

// entry: the theme's palette entry; t: the date shade, 0 for the earliest session and 1 for the latest; seed: the
// Object's variant, which chooses only the roof's texture, never a colour.
export function buildingPalette(entry, t, seed) {
  const wall = tone(entry, t);
  const roof = tone(entry, t, { light: -0.12, soft: 0.85 });
  const shutter = tone(entry, 1, { light: -0.14 });
  return {
    wall,
    wallMat: faces(wall),
    trim: NEUTRAL.trim,
    frame: mix(wall, NEUTRAL.ink, 0.45),
    roof,
    roofTex: unitHash(seed, 36) < 0.5 ? 'tile' : 'slate',
    roofMat: { l: mix(roof, CERAMIC.l, 0.18), m: roof, d: mix(roof, '#4c4650', 0.3) },
    flatRoof: tone(entry, t, { light: 0.06, soft: 0.45 }),
    stone: tone(entry, t, { light: -0.2, soft: 0.4 }),
    door: shutter,
    glass: mix(NEUTRAL.glass, wall, 0.1),
    awning: tone(entry, t, { light: -0.06 }),
    fascia: shutter,
    ink: mix(wall, INK, 0.6),
  };
}

export function treePalette(entry, t, seed) {
  const leaf = tone(entry, t);
  const ramp = (c) => ({ l: mix(c, CERAMIC.l, 0.16), m: c, d: mix(c, '#33402f', 0.32) });
  return {
    leaf: ramp(leaf),
    // The second tone among the leaves is the same colour a little lighter: texture, not another colour.
    second: ramp(tone(entry, t, { light: 0.05 })),
    share: 0.3 + ((seed >>> 11) % 20) / 100 - 0.1,
    bark: NEUTRAL.bark,
  };
}
