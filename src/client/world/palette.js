// The theme palette: every colour an Object may take. Pure data and pure functions: no DOM, no three.js.
//
// Each theme takes one entry, its colour, and every Object of the theme is painted from that entry alone. Within an
// entry the date moves the lightness: earlier sessions lighter, later ones darker, along one ramp that every entry
// shares (the same lightness and the same chroma at each step, in OKLCH, world/colour.js), so no theme looks heavier
// than another and the date reads the same in all of them. Nothing else varies an Object's colour: no random tone,
// no cream front, no roof of another colour. What is not a session (the ground, the roads, the people, the boats) is
// kept neutral, so the theme colours are the only colours in the world.
//
// One list for both kinds, so no two themes share a hue, whatever their kind: a theme of buildings takes the next
// facade colour, a theme of trees the next foliage colour (one a real tree can have: greens, golds, blossom), and the
// two kinds take turns down the list. The order spreads the hues: the first eight themes are all at least 35 degrees
// apart. hue: the OKLCH hue; chroma: its full chroma, reached at the dark end; turn: degrees the hue turns toward the
// dark end, so a warm colour deepens toward red-brown instead of toward olive.
import { oklch } from './colour.js';
import { compareText } from './text.js';

export const THEME_COLOURS = Object.freeze([
  { name: 'harbour', kind: 'building', hue: 245, chroma: 0.1, turn: 0 },
  { name: 'leaf', kind: 'tree', hue: 135, chroma: 0.13, turn: 6 },
  { name: 'terracotta', kind: 'building', hue: 38, chroma: 0.13, turn: -6 },
  { name: 'gold', kind: 'tree', hue: 90, chroma: 0.13, turn: -28 },
  { name: 'lagoon', kind: 'building', hue: 205, chroma: 0.085, turn: 0 },
  { name: 'blossom', kind: 'tree', hue: 350, chroma: 0.1, turn: 0 },
  { name: 'slate', kind: 'building', hue: 285, chroma: 0.06, turn: 0 },
  { name: 'pine', kind: 'tree', hue: 170, chroma: 0.09, turn: 4 },
  { name: 'sand', kind: 'building', hue: 70, chroma: 0.09, turn: -20 },
  { name: 'lime', kind: 'tree', hue: 118, chroma: 0.13, turn: 10 },
  { name: 'rose', kind: 'building', hue: 10, chroma: 0.1, turn: 0 },
  { name: 'maple', kind: 'tree', hue: 55, chroma: 0.14, turn: -14 },
])

export const BUILDING_COLOURS = Object.freeze(THEME_COLOURS.filter(({ kind }) => kind === 'building'));
export const TREE_COLOURS = Object.freeze(THEME_COLOURS.filter(({ kind }) => kind === 'tree'));

// The date ramp: the lightness at the earliest date and at the latest, and the share of an entry's chroma at the
// earliest (a light colour is a soft one; the full chroma comes with depth).
export const RAMP = Object.freeze({ light: 0.88, dark: 0.55, softest: 0.45 });

// What every Object shares and no theme owns.
export const NEUTRAL = Object.freeze({
  trim: oklch(0.96, 0.012, 85),
  glass: oklch(0.66, 0.035, 230),
  bark: oklch(0.42, 0.03, 50),
  ink: oklch(0.3, 0.02, 60),
  none: oklch(0.82, 0.008, 80),     // a theme with no colour
});

const clamp01 = (t) => Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0.5));

// The colour of an entry at date shade t (0 earliest, 1 latest). light: added to the lightness; soft: the share of
// the chroma kept. Every colour an Object is painted in comes from here.
export function tone(entry, t, { light = 0, soft = 1 } = {}) {
  if (!entry) return NEUTRAL.none;
  const k = clamp01(t);
  const L = RAMP.light + (RAMP.dark - RAMP.light) * k + light;
  const C = entry.chroma * (RAMP.softest + (1 - RAMP.softest) * k) * soft;
  return oklch(Math.min(0.98, Math.max(0.2, L)), Math.max(0, C), entry.hue + entry.turn * k);
}

// The colour that stands for a theme (a swatch, a label): the middle of its ramp.
export const mainColour = (entry) => tone(entry, 0.5);

// themes: [{ label, type, date }], `date` being the earliest session of the theme. Returns Map<label, entry>.
// The themes choose in the order they began (then by label), so a theme keeps its colour as later themes are added:
// each takes the first entry of its kind that no theme has taken. Once a kind runs out, its list starts again.
export function assignColours(themes) {
  const ordered = [...themes].sort((a, b) => compareText(a.date ?? '', b.date ?? '') || compareText(a.label, b.label));
  const used = { building: 0, tree: 0 };
  const out = new Map();
  for (const { label, type } of ordered) {
    const kind = type === 'tree' ? 'tree' : 'building';
    const list = kind === 'tree' ? TREE_COLOURS : BUILDING_COLOURS;
    out.set(label, list[used[kind] % list.length]);
    used[kind] += 1;
  }
  return out;
}
