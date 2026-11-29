// The Object with no type (mapping problem, scenario 6): a plain grey block, not a guessed type.
import * as THREE from 'three';

export function placeholderForm(height) {
  const group = new THREE.Group();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, height, 0.6),
    new THREE.MeshLambertMaterial({ color: '#9a958c' }),
  );
  mesh.position.y = height / 2;
  group.add(mesh);
  return group;
}
