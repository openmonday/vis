import * as THREE from 'three';
import { POINT_RADII } from '../layers/base.js';
import { buildObject } from '../object/forms.js';
import { buildGround } from '../world.js';

function marker({ x, z }, y, radius, colour) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: colour, toneMapped: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

function drawBase({ points, centroids, cells }) {
  const group = new THREE.Group();
  const boundaryMaterial = new THREE.LineBasicMaterial({ color: '#786c58', toneMapped: false });
  for (const { label, polygon } of cells) {
    if (polygon.length < 3) continue;
    const geometry = new THREE.BufferGeometry().setFromPoints(polygon.map(({ x, z }) => new THREE.Vector3(x, 0.04, z)));
    const boundary = new THREE.LineLoop(geometry, boundaryMaterial);
    boundary.name = `voronoi:${label}`;
    group.add(boundary);
  }
  for (const point of points) {
    if (point.x === null) continue;
    const mesh = marker(point, 0.06, POINT_RADII[point.tier - 1], point.colour);
    mesh.name = `point:${point.id}`;
    group.add(mesh);
  }
  for (const centroid of centroids) {
    // A smaller red marker stays distinguishable when it shares a single session's location.
    const mesh = marker(centroid, 0.07, 0.21, '#c23135');
    mesh.name = `centroid:${centroid.label}`;
    group.add(mesh);
  }
  return group;
}

function drawBoundaries({ outlines }) {
  const group = new THREE.Group();
  const material = new THREE.LineBasicMaterial({ color: '#285c64', toneMapped: false });
  for (const { label, polygon } of outlines) {
    if (polygon.length < 3) continue;
    const geometry = new THREE.BufferGeometry().setFromPoints(polygon.map(({ x, z }) => new THREE.Vector3(x, 0.05, z)));
    const boundary = new THREE.LineLoop(geometry, material);
    boundary.name = `outline:${label}`;
    group.add(boundary);
  }
  return group;
}

function drawObjects(records, { paper }, { results }) {
  const group = new THREE.Group();
  group.add(buildGround(results.base.bounds, paper));
  for (const { id, type, style, height, shade, x, z } of records) {
    if (x === null) continue;
    const object = buildObject(type, style, id, height, shade, { paper });
    object.position.set(x, 0, z);
    group.add(object);
  }
  return group;
}

// Explanatory layers don't need the paper lens; textured drawers can opt in to it.
const DRAWERS = {
  base: { draw: drawBase },
  boundaries: { draw: drawBoundaries },
  objects: { draw: drawObjects, paper: true },
};

export function usesPaperRig(visible) {
  return visible.some((id) => DRAWERS[id]?.paper);
}

// Only the render step creates three.js objects. A drawer can also read visibility and the lower
// results from context, without coupling the world page to a layer's data shape.
export function drawLayer(id, data, rig, context) {
  if (!Object.hasOwn(DRAWERS, id)) throw new Error(`unknown layer "${id}"`);
  return DRAWERS[id].draw(data, rig, context);
}
