// Draws layer L1: each theme region's refined outline.
import * as THREE from 'three';

export function drawBoundaries(group, { outlines }) {
  const material = new THREE.LineBasicMaterial({ color: '#285c64', toneMapped: false });
  for (const { label, polygon } of outlines) {
    if (polygon.length < 3) continue;
    const geometry = new THREE.BufferGeometry().setFromPoints(polygon.map(({ x, z }) => new THREE.Vector3(x, 0.05, z)));
    const boundary = new THREE.LineLoop(geometry, material);
    boundary.name = `outline:${label}`;
    group.add(boundary);
  }
}
