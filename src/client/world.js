// The world: one record per session, and the three.js objects built from the records.
// describeWorld is pure (no DOM, no three.js) and is what the tests check. buildWorld only turns records into meshes.
import * as THREE from 'three';
import { makeCard } from './paper/paperkit-3d.js';
import { buildObject } from './object/forms.js';
import { dateRange, detailFor, heightFor, typeFor } from './object/details.js';
import { themeStyle } from './object/style.js';
import { arrangeRegions, DEFAULT_METHOD } from './layout/arrange.js';
import { footprintOf, areaOf } from './layout/footprint.js';
import { placeInRegion } from './layout/line.js';

// World units of ground past the outermost position, so the ground's edges are out of frame at the default view.
export const GROUND_MARGIN = 4;

// Pure. One record per session: { id, type, error, style, height, shade, position }.
// The regions are arranged by the given method (arrange.js). Its default is the line arrangement.
// Regions are taken in label order, and Objects within a region in the order placeInRegion gives.
// type is null and error says why when the theme has no usable Object type (typeFor).
export function describeWorld(summaries, mapping, method = DEFAULT_METHOD) {
  const byTheme = new Map();
  for (const s of summaries) {
    if (!byTheme.has(s.theme)) byTheme.set(s.theme, []);
    byTheme.get(s.theme).push(s);
  }
  const labels = [...byTheme.keys()].sort();
  // A region's area is the summed footprint of its Objects, so it comes from the Objects themselves.
  const regions = labels.map((label) => {
    const sessions = byTheme.get(label);
    const { type } = typeFor(label, mapping);
    const area = sessions.reduce((sum, s) => sum + areaOf(footprintOf(type, heightFor(s.impact), s.id)), 0);
    return { label, count: sessions.length, area };
  });
  const centres = arrangeRegions(regions, method);

  const records = [];
  for (const label of labels) {
    const sessions = byTheme.get(label);
    const positions = placeInRegion(sessions, centres.get(label));
    const range = dateRange(sessions.map((s) => s.date));
    const style = themeStyle(label);
    const { type, error } = typeFor(label, mapping);
    for (const s of sessions) {
      const { height, shade } = detailFor(s, range);
      records.push({ id: s.id, type, error, style, height, shade, position: positions.get(s.id) });
    }
  }
  return records;
}

// Pure. The ground's edges: the extent of the positions plus GROUND_MARGIN. With no records, a square around the origin.
export function groundBounds(records) {
  const xs = records.map((r) => r.position.x);
  const zs = records.map((r) => r.position.z);
  return {
    minX: Math.min(0, ...xs) - GROUND_MARGIN,
    maxX: Math.max(0, ...xs) + GROUND_MARGIN,
    minZ: Math.min(0, ...zs) - GROUND_MARGIN,
    maxZ: Math.max(0, ...zs) + GROUND_MARGIN,
  };
}

// The printed ground, laid flat. Its points are in the card's own plane, where local y becomes world -z
// after the -90 degree turn about x. The points run counter-clockwise, as the preview's ground does.
function buildGround({ minX, maxX, minZ, maxZ }, paper) {
  const pts = [[minX, -maxZ], [maxX, -maxZ], [maxX, -minZ], [minX, -minZ]];
  const ground = makeCard(pts, {
    paper, thickness: 0.02, edgeWidth: 0, back: null, folds: ['bottom'], paint: (P) => P.fill('#ece5d2'),
  });
  ground.rotation.x = -Math.PI / 2;
  return ground;
}

// Builds the ground and one Object per record. rig comes from makeRig (scene/rig.js); rig.paper is required.
export function buildWorld(records, rig) {
  const world = new THREE.Group();
  world.add(buildGround(groundBounds(records), rig.paper));
  for (const r of records) {
    const object = buildObject(r.type, r.style, r.id, r.height, r.shade, { paper: rig.paper });
    object.position.set(r.position.x, 0, r.position.z);
    world.add(object);
  }
  return world;
}
