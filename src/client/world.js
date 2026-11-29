// The world: one record per session, and the three.js objects built from the records.
// The legacy Object view uses the base layer’s layout, then adds the details of each Object.
import * as THREE from 'three';
import { makeCard } from './paper/paperkit-3d.js';
import { buildObject } from './object/forms.js';
import { dateRange, detailFor } from './object/details.js';
import { themeStyle } from './object/style.js';
import { buildBase, groundBounds as baseGroundBounds } from './layers/base.js';

export { GROUND_MARGIN } from './layers/base.js';

// Pure. Adapt the base layout to the legacy Object view’s { regions, records } shape.
export function describeWorld(summaries, mapping, method, placement) {
  const { points, centroids: regions } = buildBase(summaries, mapping, method, placement);
  const datesByTheme = new Map(regions.map(({ label }) => [label, []]));
  for (const { theme, date } of points) datesByTheme.get(theme).push(date);
  const themeDetails = new Map(regions.map(({ label }) => [label, {
    range: dateRange(datesByTheme.get(label)), style: themeStyle(label),
  }]));
  const records = points.map(({ id, date, tier, theme, type, error, x, z, problem }) => {
    const { range, style } = themeDetails.get(theme);
    const { height, shade } = detailFor({ date, impact: tier }, range);
    return { id, type, error, style, height, shade, position: x === null ? null : { x, z }, problem };
  });
  return { regions, records };
}

export function groundBounds(records, regions = []) {
  return baseGroundBounds(records.flatMap(({ position }) => position ? [position] : []), regions);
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
