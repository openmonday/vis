// Layer L3, the ground: the colour of each theme region's ground, the surface of every road, and the water. Pure: no
// DOM, no three.js. It does not change the Objects.
import { mainColour } from '../../world/families.js';
import { ROADS } from '../base/city/dimensions.js';
import { roadRule } from './road-rules.js';

// The theme's main colour, the one its Objects are painted in. The ground takes only a trace of it (render.js).
export function regionColour(family) {
  return family ? mainColour(family) : '#d8cdb8';
}

// objects: [{ theme, type, family }], one or more per theme. boundaries: the boundaries layer. base: the plan's
// blocks, plazas and water.
export function buildGround(objects, { outlines, edges }, { blocks = [], plazas = [], canals = [], ponds = [], town = null } = {}) {
  const types = new Map(objects.map(({ theme, type }) => [theme, type]));
  const families = new Map(objects.map(({ theme, family }) => [theme, family]));
  return {
    regionColours: new Map(outlines.map(({ label }) => [label, regionColour(families.get(label))])),
    regions: outlines.map(({ label, kind, rect, polygon }) => ({ label, kind, rect, polygon })),
    blocks,
    plazas,
    // On a real town, its own ground (base/town/fit.js) replaces the plan's blocks and roads.
    town: town?.ground ?? null,
    canals,
    ponds,
    roads: edges.map((edge) => {
      const { width, walk, cars } = ROADS[edge.kind];
      const [a, b] = edge.labels.map((label) => types.get(label) ?? null);
      const surface = edge.kind === 'path' ? 'gravel' : roadRule(a, b);
      return { edge, kind: edge.kind, surface, width, walk, cars, bridge: edge.bridge };
    }),
  };
}
