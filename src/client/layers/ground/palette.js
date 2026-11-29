// The ground palette, copied from the pocket-city kit (city.js: `const PAL`), and the road inks built from it.
// PolyForm Noncommercial 1.0.0, April Zhu; see NOTICE.md.
import { PALS, WOOD, mix } from '../../app/projection.js';

export const PAL = {
  ground: '#eadfc9', road: '#b8aeb2', pavement: '#ebdfc8', walk: '#e6d7be', grass: '#b4d784',
  water: '#86c6cc', sand: '#ecd9a8', quay: '#d9cfbb', slab: '#d8c5a3',
  marking: '#f4ead3', kerb: '#e3c477', paving: '#c6baa7', rail: '#7d7f86',
};

// The carriageway of each road surface in the road rule table. Every colour comes from PAL or the kit's ramps.
export const ROAD_INKS = {
  asphalt: { surface: PAL.road },
  brick: { surface: mix(PAL.paving, PALS.tomato.m, 0.16) },
  earth: { surface: mix(PAL.paving, WOOD.m, 0.18) },
  gravel: { surface: mix(PAL.paving, PAL.walk, 0.5) },
};
