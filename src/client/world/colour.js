// Colour in OKLCH, the perceptual space the palette is designed in (world/palette.js). Pure.
//
// OKLCH is OKLab (Björn Ottosson, 2020) in polar form: L the lightness from 0 to 1, C the chroma, h the hue in
// degrees. Two colours with the same L look equally light whatever their hue, which is what lets every theme share
// one lightness ramp for the date. A colour outside sRGB keeps its lightness and hue and loses chroma until it fits.

const toLinear = (l, a, b) => {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;
  const L = l_ ** 3, M = m_ ** 3, S = s_ ** 3;
  return [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
};

const gamma = (x) => (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055);
const inGamut = (rgb) => rgb.every((v) => v >= -1e-4 && v <= 1 + 1e-4);

function linearOf(L, C, h) {
  const r = (h * Math.PI) / 180;
  return toLinear(L, C * Math.cos(r), C * Math.sin(r));
}

// The sRGB hex of an OKLCH colour, its chroma reduced until it fits.
export function oklch(L, C, h) {
  let rgb = linearOf(L, C, h);
  if (!inGamut(rgb)) {
    let lo = 0, hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(linearOf(L, mid, h))) lo = mid;
      else hi = mid;
    }
    rgb = linearOf(L, lo, h);
  }
  const hex = rgb.map((v) => Math.round(Math.min(1, Math.max(0, gamma(v))) * 255).toString(16).padStart(2, '0')).join('');
  return `#${hex}`;
}
