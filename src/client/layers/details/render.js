// Draws layer L4: the small moving and still details around the world.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// The models are cut from a few flat-coloured forms and merged before instancing. Keep them
// inside the ground-plane envelopes in the details layer; none is a session Object.
const box = (colour, x, y, z, w, h, d) => [new THREE.BoxGeometry(w, h, d).translate(x, y, z), colour];
const sphere = (colour, x, y, z, r, squash = 1) => [
  new THREE.SphereGeometry(r, 7, 5).scale(1, squash, 1).translate(x, y, z), colour,
];
const blade = (colour, x, z, w, h, lean) => [
  new THREE.ConeGeometry(w, h, 3).rotateZ(lean).translate(x, h / 2, z), colour,
];

const DETAIL_FORMS = {
  grass: () => [
    blade('#697b56', -0.08, 0.025, 0.10, 0.32, 0.38),
    blade('#879465', 0.07, 0.06, 0.085, 0.24, -0.48),
    blade('#a0a272', 0.04, -0.07, 0.08, 0.34, -0.13),
  ],
  flower: () => [
    blade('#647d55', 0, 0, 0.105, 0.24, 0),
    ...[[0.13, 0.06, 0.28, '#b36678'], [-0.11, 0.04, 0.22, '#d79487'], [0, -0.12, 0.31, '#b8758a']]
      .flatMap(([x, z, y, colour]) => [
        box('#698256', x, y / 2, z, 0.04, y, 0.04),
        sphere(colour, x, y, z, 0.115, 0.46),
        sphere('#f1c67a', x, y + 0.043, z, 0.046, 0.48),
      ]),
  ],
  person: () => [
    box('#333e4c', -0.047, 0.114, -0.01, 0.075, 0.228, 0.08),
    box('#333e4c', 0.047, 0.114, 0.01, 0.075, 0.228, 0.08),
    box('#3d737e', 0, 0.358, 0, 0.205, 0.29, 0.14),
    box('#477784', -0.128, 0.346, 0, 0.053, 0.23, 0.07),
    box('#477784', 0.128, 0.346, 0, 0.053, 0.23, 0.07),
    sphere('#b47e65', 0, 0.57, 0, 0.094),
    sphere('#343c48', 0, 0.629, -0.026, 0.094, 0.61),
  ],
  car: () => [
    box('#3e4249', 0, 0.089, 0, 0.45, 0.15, 0.61),
    box('#af6252', 0, 0.185, 0, 0.42, 0.17, 0.89),
    box('#415563', 0, 0.303, -0.035, 0.365, 0.10, 0.45),
    box('#d4866f', 0, 0.374, -0.035, 0.34, 0.066, 0.34),
    box('#f6deb2', -0.13, 0.181, 0.445, 0.09, 0.06, 0.017),
    box('#f6deb2', 0.13, 0.181, 0.445, 0.09, 0.06, 0.017),
  ],
};

function inkGeometry(parts) {
  const inks = parts.map(([geometry, colour]) => {
    const ink = new THREE.Color(colour);
    const colours = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colours.length; i += 3) ink.toArray(colours, i);
    geometry.setAttribute('color', new THREE.BufferAttribute(colours, 3));
    return geometry;
  });
  const geometry = mergeGeometries(inks);
  for (const part of inks) part.dispose();
  return geometry;
}

export function drawDetails(group, details, _rig, context) {
  if (!details.length) return;
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96, flatShading: true });
  const matrix = new THREE.Matrix4();
  const tracks = [];
  const y = 0.012;
  for (const [kind, form] of Object.entries(DETAIL_FORMS)) {
    const records = details.filter((detail) => detail.kind === kind);
    if (!records.length) continue;
    const mesh = new THREE.InstancedMesh(inkGeometry(form()), material, records.length);
    mesh.name = `details:${kind}`;
    mesh.receiveShadow = true;
    group.add(mesh);
    const movers = [];
    for (const [i, { x, z, heading, path }] of records.entries()) {
      mesh.setMatrixAt(i, matrix.makeRotationY(heading).setPosition(x, y, z));
      if (!path) continue;
      const { from, to, phase, speed } = path;
      const dx = to.x - from.x, dz = to.z - from.z;
      movers.push({ i, from, dx, dz, phase, rate: speed / Math.hypot(dx, dz),
        forward: matrix.clone(), backward: new THREE.Matrix4().makeRotationY(heading + Math.PI) });
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (!movers.length) continue;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    // These small batches span the card; starting-pose bounds wouldn't cover every later pose.
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    tracks.push({ mesh, movers });
  }
  if (tracks.length) context?.registerAnimation?.((seconds) => {
    for (let i = 0; i < tracks.length; i++) {
      const { mesh, movers } = tracks[i];
      for (let j = 0; j < movers.length; j++) {
        const { i: index, from, dx, dz, phase, rate, forward, backward } = movers[j];
        // Turn in place at each end. A half-turn leaves the tested ground envelope unchanged.
        const cycle = (phase + seconds * rate) % 2;
        const returning = cycle >= 1;
        const step = returning ? 2 - cycle : cycle;
        const pose = returning ? backward : forward;
        pose.setPosition(from.x + dx * step, y, from.z + dz * step);
        mesh.setMatrixAt(index, pose);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }
  });
}
