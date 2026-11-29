// Layer L0, the layout. The Objects are the only input: the city plan (city/index.js) places every one of them, and the
// theme regions are the districts the plan makes for them. Pure: no DOM, no three.js.
import { heightFor } from '../../world/object-details.js';
import { compareText } from '../../world/text.js';
import { themeStyle } from '../../world/style.js';
import { typeFor } from '../../world/types.js';
import { footprintOf } from './footprint.js';
import { planCity } from './city/index.js';

// Point radii in world units, in ascending impact tier. Colour and size are provisional.
export const POINT_RADII = Object.freeze([0.34, 0.46, 0.59, 0.71, 0.84]);
const LIGHTNESS = 47;

// Every summary gets a point with a real position: the plan never rejects one.
export function buildBase(summaries, mapping) {
  const ordered = [...summaries].sort((a, b) => compareText(a.id, b.id));
  const types = new Map();
  for (const { theme } of ordered) if (!types.has(theme)) types.set(theme, typeFor(theme, mapping));
  const footprints = new Map(ordered.map(({ id, theme, impact }) => [id, footprintOf(types.get(theme).type, heightFor(impact), id)]));

  const nodes = ordered.map(({ id, theme, date }) => ({ id, theme, date, type: types.get(theme).type, ...footprints.get(id) }));
  const plan = planCity(nodes);

  const points = ordered.map(({ id, theme, date, impact }) => {
    const { hue, saturation } = themeStyle(theme);
    const { type, error } = types.get(theme);
    const { x, z, turn, toRoad } = plan.placements.get(id);
    return {
      id, theme, date, x, z, turn, toRoad, type, error, tier: impact, footprint: footprints.get(id),
      colour: `hsl(${hue}, ${(saturation * 100).toFixed(1)}%, ${LIGHTNESS}%)`,
    };
  });

  const centroids = plan.districts.map(({ label }) => {
    const members = points.filter(({ theme }) => theme === label);
    const x = members.reduce((sum, point) => sum + point.x, 0) / members.length;
    const z = members.reduce((sum, point) => sum + point.z, 0) / members.length;
    return { label, count: members.length, x, z };
  });

  const { districts, blocks, ponds, canals, network, city, bounds } = plan;
  return { points, centroids, districts, blocks, ponds, canals, network, city, bounds };
}
