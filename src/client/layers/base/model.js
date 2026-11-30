// Layer L0, the layout: the sessions grouped into Objects (core/aggregate.js), encoded (core/encode.js), and each
// placed on a real town. Pure: no DOM, no three.js.
//
// The town decides how many Objects there are: a window of one of the towns is chosen (town/choose.js), and the
// sessions are joined until there is one Object for each of its buildings and trees, so everything drawn holds at
// least one session. The themes split the town into regions, the heaviest at its centre, and inside each the most
// important Objects take the largest buildings (town/regions.js, town/fit.js).
import { groupSessions, groupToCount } from '../../core/aggregate.js';
import { encodeObjects } from '../../core/encode.js';
import { assignColours } from '../../core/palette.js';
import { compareText } from '../../core/text.js';
import { typeFor } from '../../core/types.js';
import { footprintOf } from './footprint.js';
import { chooseTown } from './town/choose.js';
import { planTown } from './town/fit.js';

// Point radii in world units, in ascending impact tier, for the points of the base layer.
export const POINT_RADII = Object.freeze([0.34, 0.46, 0.59, 0.71, 0.84]);

const byId = (a, b) => compareText(a.id, b.id);

// The themes in the order they began: Map<label, { type, error, date }>.
function themesOf(summaries, mapping) {
  const themes = new Map();
  for (const { theme, date } of [...summaries].sort((a, b) => compareText(a.date, b.date))) {
    if (!themes.has(theme)) themes.set(theme, { ...typeFor(theme, mapping), date });
  }
  return themes;
}

// summaries: the session summaries; mapping: the mapping file; town: a town template, or a list of them.
// Returns { points, centroids, districts, bounds, focus, palettes, town }: every summary belongs to one Object, and
// every Object gets a point with a real position.
export function buildBase(summaries, mapping, { town = null } = {}) {
  const towns = town ? [town].flat() : [];
  if (!towns.length) throw new Error('a world needs at least one town template to be laid out on');
  const themes = themesOf(summaries, mapping);
  const typeOf = (theme) => themes.get(theme).type;
  const palettes = assignColours([...themes].map(([label, { type, date }]) => ({ label, type, date })));

  // The window of the towns, then as many Objects as it has buildings and trees.
  const trees = summaries.filter(({ theme }) => typeOf(theme) === 'tree');
  const buildings = summaries.filter(({ theme }) => typeOf(theme) !== 'tree');
  const choice = chooseTown(towns, {
    buildingSessions: buildings.length,
    buildingThemes: new Set(buildings.map(({ theme }) => theme)).size,
    naturalBuildings: groupSessions(buildings).length,
    treeSessions: trees.length,
    treeThemes: new Set(trees.map(({ theme }) => theme)).size,
  });
  const objects = encodeObjects(
    [...groupToCount(buildings, choice.buildings), ...groupToCount(trees, choice.trees)].sort(byId), typeOf, palettes,
  ).map((object) => ({ ...object, footprint: footprintOf(object.type, object.height, object.id) }));

  const plan = planTown(objects.map(({ id, theme, date, type, score, footprint, height }) => ({
    id, theme, date, type, score, height, ...footprint,
  })), choice.town);
  if (!plan) throw new Error(`the town ${choice.town.name} has no room for ${objects.length} Objects`);

  const points = objects.map((object) => {
    const { x, z, turn, toRoad, footprint: placed = null, outline = null, grow = 1 } = plan.placements.get(object.id);
    // A building is the town's own: its footprint is the building's. Its height is the Object's alone, so height says
    // importance and nothing else; the most important Objects took the largest buildings (town/regions.js), so a tall
    // building stands on a wide footprint. A tree may grow to fill the room round it.
    const footprint = placed ?? { w: object.footprint.w * grow, d: object.footprint.d * grow };
    const height = placed ? object.height : object.height * grow;
    return { ...object, x, z, turn, toRoad, footprint, outline, height, error: themes.get(object.theme).error, tier: object.impact };
  });

  const centroids = plan.districts.map(({ label }) => {
    const members = points.filter(({ theme }) => theme === label);
    const x = members.reduce((sum, point) => sum + point.x, 0) / members.length;
    const z = members.reduce((sum, point) => sum + point.z, 0) / members.length;
    const sessions = members.reduce((sum, point) => sum + point.count, 0);
    const top = Math.max(0, ...members.map((point) => (point.type === 'tree' ? point.height * 1.1 : point.height)));
    return { label, count: sessions, objects: members.length, x, z, top, colour: members[0]?.colour };
  });

  const { districts, bounds, focus, town: ground } = plan;
  return { points, centroids, districts, bounds, focus, palettes, town: ground };
}
