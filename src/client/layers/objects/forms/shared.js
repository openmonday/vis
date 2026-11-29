// Shared printing helpers for the Object forms. Requires a browser canvas.
import { shadeLightness } from '../../../world/style.js';
import { hslToHex } from '../../../world/size.js';

export const PRINT_PX_PER_UNIT = 150; // the Objects are about 2 units tall; prints at this density stay sharp

// The colour of the theme at a date shade: its hue and saturation, lightness from the shade.
export function colorAt(style, t, lightnessOffset = 0) {
  const l = Math.min(0.92, Math.max(0.2, shadeLightness(style, t) + lightnessOffset));
  return hslToHex(style.hue, style.saturation, l);
}

// A rectangle inside a printed box, in the box's own units: fx, fy, fw, fh are fractions of the box.
export function inBox(box, fx, fy, fw, fh) {
  const x0 = box.x0 + box.w * fx, y0 = box.y0 + box.h * fy;
  return [[x0, y0], [x0 + box.w * fw, y0], [x0 + box.w * fw, y0 + box.h * fh], [x0, y0 + box.h * fh]];
}

// A window: a trim frame, then a glass pane inside it, each a cut layer.
export function windowLayers(P, box, fx, fy, fw, fh, trim, glass) {
  P.layer(inBox(box, fx, fy, fw, fh), trim, { depth: 0.7 });
  const i = 0.18;
  P.layer(inBox(box, fx + fw * i, fy + fh * i, fw * (1 - 2 * i), fh * (1 - 2 * i)), glass, { depth: 0.5, lip: 0.6 });
}
