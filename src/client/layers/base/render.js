// Draws layer L0: the sessions as points, the theme centroids and the straight Voronoi cells.
import * as THREE from 'three';
import { POINT_RADII } from './model.js';

function marker({ x, z }, y, radius, colour) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: colour, toneMapped: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

export function drawBase(group, { points, centroids, cells }) {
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
}
