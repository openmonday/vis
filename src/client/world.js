// The world: one record per session, and the three.js objects built from the records.
// describeWorld is pure (no DOM, no three.js) and is what the tests check. buildWorld only turns records into meshes.
import * as THREE from 'three';
import { makeCard } from './paper/paperkit-3d.js';
import { buildObject } from './object/forms.js';
import { dateRange, detailFor, heightFor, typeFor } from './object/details.js';
import { themeStyle } from './object/style.js';
import { arrangeRegions, DEFAULT_METHOD, regionRadius } from './layout/arrange.js';
import { footprintOf, areaOf } from './layout/footprint.js';
import { DEFAULT_PLACEMENT, placeObjects } from './layout/object-placement.js';

// World units of ground past the outermost position, so the ground's edges are out of frame at the default view.
export const GROUND_MARGIN = 4;

// Pure. Lays out the world and returns { regions, records }.
// regions: [{ label, count, x, z, radius }], one per theme, with its circle on the ground.
// records: one per session: { id, type, error, style, height, shade, position, problem }.
// The regions are arranged by the given method (arrange.js). The Objects are placed by the given placement method
// (object-placement.js). position is null, and problem says why, when an Object could not be placed.
// type is null and error says why when the theme has no usable Object type (typeFor).
export function describeWorld(summaries, mapping, method = DEFAULT_METHOD, placement = DEFAULT_PLACEMENT) {
  const byTheme = new Map();
  for (const s of summaries) {
    if (!byTheme.has(s.theme)) byTheme.set(s.theme, []);
    byTheme.get(s.theme).push(s);
  }
  const labels = [...byTheme.keys()].sort();

  // Each Object's footprint comes from its type, height and ID. A region's area is the summed footprint of its Objects.
  const footprints = new Map();
  for (const s of summaries) {
    const { type } = typeFor(s.theme, mapping);
    footprints.set(s.id, footprintOf(type, heightFor(s.impact), s.id));
  }
  const inputs = labels.map((label) => {
    const sessions = byTheme.get(label);
    const area = sessions.reduce((sum, s) => sum + areaOf(footprints.get(s.id)), 0);
    return { label, count: sessions.length, area };
  });
  const centres = arrangeRegions(inputs, method);
  const regions = inputs.map(({ label, count, area }) => ({
    label, count, x: centres.get(label).x, z: centres.get(label).z, radius: regionRadius(area),
  }));
  const regionMap = new Map(regions.map((r) => [r.label, r]));

  const { positions, problems } = placeObjects(placement, summaries, regionMap, footprints);
  const problemOf = new Map(problems.map((p) => [p.id, p.problem]));

  const records = [];
  for (const label of labels) {
    const sessions = byTheme.get(label);
    const range = dateRange(sessions.map((s) => s.date));
    const style = themeStyle(label);
    const { type, error } = typeFor(label, mapping);
    for (const s of sessions) {
      const { height, shade } = detailFor(s, range);
      records.push({
        id: s.id, type, error, style, height, shade,
        position: positions.get(s.id) ?? null,
        problem: problemOf.get(s.id) ?? null,
      });
    }
  }
  return { regions, records };
}

// Pure. The ground's edges: the extent of the placed Objects and the region circles, plus GROUND_MARGIN.
// With nothing to show, a square around the origin.
export function groundBounds(records, regions = []) {
  const placed = records.filter((r) => r.position);
  const xs = [...placed.map((r) => r.position.x), ...regions.flatMap((r) => [r.x - r.radius, r.x + r.radius])];
  const zs = [...placed.map((r) => r.position.z), ...regions.flatMap((r) => [r.z - r.radius, r.z + r.radius])];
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

// A thin ring on the ground, at the edge of a region's circle.
const REGION_RING_SEGMENTS = 160;
const REGION_RING_WIDTH = 0.06;
function buildRegionRing(region) {
  const geometry = new THREE.RingGeometry(
    region.radius - REGION_RING_WIDTH / 2, region.radius + REGION_RING_WIDTH / 2, REGION_RING_SEGMENTS,
  );
  const material = new THREE.MeshBasicMaterial({ color: '#6b5a3c' });
  const ring = new THREE.Mesh(geometry, material);
  ring.rotation.x = -Math.PI / 2;
  ring.position.set(region.x, 0.05, region.z);
  ring.name = `region:${region.label}`;
  return ring;
}

// Builds the ground, one ring per region, and one Object per placed record. Records with no position are not drawn.
// rig comes from makeRig (scene/rig.js); rig.paper is required.
export function buildWorld({ regions, records }, rig) {
  const world = new THREE.Group();
  world.add(buildGround(groundBounds(records, regions), rig.paper));
  for (const region of regions) world.add(buildRegionRing(region));
  for (const r of records) {
    if (!r.position) continue;
    const object = buildObject(r.type, r.style, r.id, r.height, r.shade, { paper: rig.paper });
    object.position.set(r.position.x, 0, r.position.z);
    world.add(object);
  }
  return world;
}
