// The ground palette, copied from the pocket-city kit (city.js: `const PAL`), and the road inks built from it.
// PolyForm Noncommercial 1.0.0, April Zhu; see NOTICE.md.
import { DARK, INK, PALS, WOOD, mix } from '../../app/projection.js';

export const PAL = {
  ground: '#eadfc9', road: '#b8aeb2', pavement: '#ebdfc8', walk: '#e6d7be', grass: '#b4d784',
  water: '#86c6cc', sand: '#ecd9a8', quay: '#d9cfbb', slab: '#d8c5a3',
  marking: '#f4ead3', kerb: '#e3c477', paving: '#c6baa7', rail: '#7d7f86',
};

// One entry per road type in the ground model. Every colour comes from PAL or DARK; the widths are ours.
export const ROAD_INKS = {
  asphalt: {
    outline: DARK.l, curb: PAL.kerb, surface: PAL.road, inset: 0.15,
    marks: { colour: PAL.marking, width: 0.045, dash: [0.26, 0.50] },
  },
  brick: {
    outline: mix(PAL.paving, INK, 0.35), curb: PAL.pavement, surface: mix(PAL.paving, PALS.tomato.m, 0.35), inset: 0.13,
    marks: { colour: mix(PAL.paving, INK, 0.18), width: 0.65, dash: [0.018, 0.23] },
  },
  earth: { outline: mix(PAL.sand, INK, 0.3), curb: PAL.pavement, surface: mix(PAL.sand, WOOD.m, 0.35), inset: 0.085 },
  gravel: {
    outline: mix(PAL.paving, INK, 0.3), curb: PAL.walk, surface: mix(PAL.paving, PAL.walk, 0.5), inset: 0.075,
  },
};
