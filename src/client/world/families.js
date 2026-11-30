// The colour families of the themes. Pure data and a pure assignment: no DOM, no three.js.
//
// A theme no longer takes any hue its label hashes to: it takes one family from a short list of colours that are
// known to sit well together, the way the painted fronts of one harbour town do. Each family keeps the theme's
// identity (one main colour), and gives its Objects a few neighbouring tones so that a street of one theme is not a
// single flat colour. What every family shares (the grey and terracotta roofs, the cream trim, the glass, the
// greens of the parks' undergrowth) is kept out of the families, so the whole world reads as one place.
//
// The families of buildings are facade colours; those of trees are foliage colours, all of them colours a real tree
// can have, so a park is never purple or cyan. Two themes of one kind get two different families until the list
// runs out; the assignment is stable as themes are added, since the oldest themes choose first.
import { hashString } from './hash.js';
import { compareText } from './text.js';

// walls: the facade tones, the first one the family's main colour. shutter: shutters and the shop fascia. awnings: the
// awning cloths. warmRoofs: the share of roofs in terracotta rather than grey slate.
export const BUILDING_FAMILIES = Object.freeze([
  { name: 'ochre', walls: ['#f2c25a', '#f6d27e', '#eab04a', '#f7dd9c'], shutter: '#3f7a52', awnings: ['#2f6190', '#3f7a52'], warmRoofs: 0.4 },
  { name: 'coral', walls: ['#ec8f68', '#f1a782', '#e27a55', '#f4bb9c'], shutter: '#2f6a5a', awnings: ['#2f6190', '#f3ead6'], warmRoofs: 0.25 },
  { name: 'sky', walls: ['#93b9dc', '#a9c8e4', '#7fa9d0', '#bfd6ec'], shutter: '#3c5a7c', awnings: ['#c0573e', '#e0b14a'], warmRoofs: 0.2 },
  { name: 'sage', walls: ['#a9c98a', '#bcd69f', '#98bc78', '#cfe2b6'], shutter: '#4f5f86', awnings: ['#c0573e', '#4f5f86'], warmRoofs: 0.35 },
  { name: 'rose', walls: ['#e99a94', '#efb0a8', '#e08680', '#f4c5bc'], shutter: '#4c6e5a', awnings: ['#6f4a63', '#3f7a52'], warmRoofs: 0.25 },
  { name: 'apricot', walls: ['#f0a85c', '#f5bd7d', '#e8964a', '#f8cfa0'], shutter: '#2f6a5a', awnings: ['#295f90', '#3f7a52'], warmRoofs: 0.35 },
  { name: 'lavender', walls: ['#b3a3d3', '#c4b8df', '#a291c8', '#d4cbe8'], shutter: '#55497a', awnings: ['#3f7a52', '#d08a3a'], warmRoofs: 0.15 },
  { name: 'teal', walls: ['#84c1b5', '#9bcdc2', '#6fb2a5', '#b4dbd2'], shutter: '#2c5c66', awnings: ['#d0703e', '#2c5c66'], warmRoofs: 0.25 },
  { name: 'brick', walls: ['#d9765a', '#e28b70', '#cc644a', '#e9a088'], shutter: '#2f5d4a', awnings: ['#f3ead6', '#295f90'], warmRoofs: 0.15 },
]);

// leaf: the crowns' main colour (the family's main colour); second: the colour mixed in among it, at about `share`.
export const TREE_FAMILIES = Object.freeze([
  { name: 'spring', leaf: '#93c46c', second: '#bcd97f', share: 0.3 },
  { name: 'gold', leaf: '#e3b14c', second: '#a6c466', share: 0.35 },
  { name: 'blossom', leaf: '#f1b3c2', second: '#f8d6dc', share: 0.3 },
  { name: 'forest', leaf: '#5f9c62', second: '#86b86f', share: 0.3 },
  { name: 'maple', leaf: '#de7653', second: '#eaa35a', share: 0.35 },
  { name: 'willow', leaf: '#a9c46a', second: '#cfdc8f', share: 0.3 },
  { name: 'pine', leaf: '#6aa894', second: '#97c7ad', share: 0.3 },
  { name: 'copper', leaf: '#a8737a', second: '#c99488', share: 0.35 },
  { name: 'olive', leaf: '#a6ae78', second: '#c6c899', share: 0.3 },
]);

// Shared by every building, whatever its theme.
export const SHARED = Object.freeze({
  creams: ['#f4e8d0', '#efe1c4', '#f7eedc'],       // a plain cream front, now and then, between the coloured ones
  greyRoofs: ['#aaa39a', '#a09a93', '#b4ada3', '#a69e95'],
  warmRoofs: ['#c97752', '#bf6c4b', '#cf8762'],
  flatRoof: '#d6ccb8',
  trim: '#f8f3e6',
  glass: '#7f99a8',
});

export const mainColour = (family) => family.walls?.[0] ?? family.leaf;

// themes: [{ label, type, date }], `date` being the earliest session of the theme. Returns Map<label, family>.
// Each kind of Object has its own list. The themes choose in the order they began (then by label): each takes the
// family its label hashes to, or the nearest one along the list that no theme has taken. Once every family of a list
// is taken, the list is used again from where the label points.
export function assignFamilies(themes) {
  const ordered = [...themes].sort((a, b) => compareText(a.date ?? '', b.date ?? '') || compareText(a.label, b.label));
  const taken = { building: new Set(), tree: new Set() };
  const out = new Map();
  for (const { label, type } of ordered) {
    const kind = type === 'tree' ? 'tree' : 'building';
    const list = kind === 'tree' ? TREE_FAMILIES : BUILDING_FAMILIES;
    const used = taken[kind];
    if (used.size >= list.length) used.clear();
    const start = hashString(`family:${label}`) % list.length;
    let index = start;
    for (let step = 0; step < list.length; step++) {
      const candidate = (start + step) % list.length;
      if (!used.has(candidate)) {
        index = candidate;
        break;
      }
    }
    used.add(index);
    out.set(label, list[index]);
  }
  return out;
}
