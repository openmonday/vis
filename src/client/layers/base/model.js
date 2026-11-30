// Layer L0, the layout. The sessions are grouped into Objects (world/aggregate.js), and every Object is placed.
// Pure: no DOM, no three.js.
//
// On a real town (town/), the town decides how many Objects there are: a window of one of the towns is chosen
// (town/choose.js), and the sessions are joined until there is one Object for each of its buildings and trees, so
// everything drawn holds at least one session (town/fit.js places them). Without a town that fits, the sessions are
// grouped by topic alone and the city plan (city/index.js) lays them out. Either way the most prominent Objects stand
// nearest the centre, and the theme regions are the districts the layout makes for them.
import { groupSessions, groupToCount, prominence } from '../../world/aggregate.js';
import { assignColours, mainColour } from '../../world/palette.js';
import { objectHeight } from '../../world/object-details.js';
import { compareText } from '../../world/text.js';
import { typeFor } from '../../world/types.js';
import { footprintOf } from './footprint.js';
import { planCity } from './city/index.js';
import { chooseTown } from './town/choose.js';
import { planTown } from './town/fit.js';

// Point radii in world units, in ascending impact tier. Colour and size are provisional.
export const POINT_RADII = Object.freeze([0.34, 0.46, 0.59, 0.71, 0.84]);
// The share of the buildings, the most prominent, that are drawn as landmarks.
const LANDMARK_SHARE = 0.1;
const LANDMARK_WIDTH = 1.22;

const byId = (a, b) => compareText(a.id, b.id);

// The Objects with their sizes, prominence and landmarks. widen: whether a landmark is drawn wider than its height
// makes it (only where the layout sizes the ground from the Objects).
function sizeObjects(objects, types, widen) {
  const scores = prominence(objects);
  const buildings = objects.filter(({ theme }) => types.get(theme).type === 'building')
    .sort((a, b) => scores.get(b.id) - scores.get(a.id) || compareText(a.id, b.id));
  const landmarks = new Set(buildings.slice(0, Math.max(1, Math.round(buildings.length * LANDMARK_SHARE)))
    .filter(({ count }) => count > 1 || buildings.length < 4).map(({ id }) => id));
  return objects.map((object) => {
    const { type } = types.get(object.theme);
    const height = objectHeight(object.impact, object.count);
    const landmark = landmarks.has(object.id);
    const base = footprintOf(type, height, object.id);
    const footprint = landmark && widen ? { w: base.w * LANDMARK_WIDTH, d: base.d * LANDMARK_WIDTH } : base;
    return { ...object, type, height, landmark, footprint, score: scores.get(object.id) };
  });
}

const nodesOf = (sized) => sized.map(({ id, theme, date, type, score, footprint, height }) => ({
  id, theme, date, type, score, height, ...footprint,
}));

// Lays the world out on the best window of the towns, or returns null when none fits (town/choose.js).
function onTown(summaries, types, towns) {
  const isTree = ({ theme }) => types.get(theme).type === 'tree';
  const trees = summaries.filter(isTree);
  const buildings = summaries.filter((summary) => !isTree(summary));
  const choice = chooseTown(towns, {
    buildingSessions: buildings.length,
    buildingThemes: new Set(buildings.map(({ theme }) => theme)).size,
    naturalBuildings: groupSessions(buildings).length,
    treeSessions: trees.length,
    treeThemes: new Set(trees.map(({ theme }) => theme)).size,
  });
  if (!choice) return null;
  const objects = [...groupToCount(buildings, choice.buildings), ...groupToCount(trees, choice.trees)].sort(byId);
  const sized = sizeObjects(objects, types, false);
  const plan = planTown(nodesOf(sized), choice.town);
  return plan && { sized, plan };
}

// Every summary belongs to one Object, and every Object gets a point with a real position: the plan never rejects one.
// town: a town template (town/), or a list of them; the world is laid out on the best window of them that fits.
export function buildBase(summaries, mapping, { town = null } = {}) {
  const types = new Map();
  const firstDates = new Map();
  for (const { theme, date } of [...summaries].sort((a, b) => compareText(a.date, b.date))) {
    if (!types.has(theme)) types.set(theme, typeFor(theme, mapping));
    if (!firstDates.has(theme)) firstDates.set(theme, date);
  }
  const families = assignColours([...types].map(([label, { type }]) => ({ label, type, date: firstDates.get(label) })));

  const towns = town ? [town].flat() : [];
  let laid = towns.length ? onTown(summaries, types, towns) : null;
  if (!laid) {
    const sized = sizeObjects(groupSessions(summaries), types, true);
    laid = { sized, plan: planCity(nodesOf(sized)) };
  }
  const { sized, plan } = laid;

  const points = sized.map((object) => {
    const { type, error } = types.get(object.theme);
    const family = families.get(object.theme);
    const { x, z, turn, toRoad, footprint: placed = null, outline = null, grow = 1 } = plan.placements.get(object.id);
    // On a real town the building is the town's own: its footprint is the building's. Its height is the Object's
    // alone, so height says importance and nothing else; the most important Objects took the largest buildings
    // (town/regions.js), so a tall building stands on a wide footprint. A tree there may grow to fill the room round it.
    const footprint = placed ?? { w: object.footprint.w * grow, d: object.footprint.d * grow };
    const height = placed ? object.height : object.height * grow;
    return {
      ...object, x, z, turn, toRoad, footprint, outline, height, type, error, tier: object.impact, family, colour: mainColour(family),
    };
  });

  const centroids = plan.districts.map(({ label }) => {
    const members = points.filter(({ theme }) => theme === label);
    const x = members.reduce((sum, point) => sum + point.x, 0) / members.length;
    const z = members.reduce((sum, point) => sum + point.z, 0) / members.length;
    const sessions = members.reduce((sum, point) => sum + point.count, 0);
    const top = Math.max(0, ...members.map((point) => (point.type === 'tree' ? point.height * 1.1 : point.height)));
    return { label, count: sessions, objects: members.length, x, z, top, colour: members[0]?.colour };
  });

  const { districts, blocks, plazas, ponds, canals, network, city, bounds, focus, town: ground = null } = plan;
  return { points, centroids, districts, blocks, plazas, ponds, canals, network, city, bounds, focus, families, town: ground };
}
