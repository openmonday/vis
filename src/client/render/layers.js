import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { POINT_RADII } from '../layers/base.js';
import { buildObject } from '../object/forms.js';
import { buildBaseCard } from '../world.js';

function marker({ x, z }, y, radius, colour) {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 24),
    new THREE.MeshBasicMaterial({ color: colour, toneMapped: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, y, z);
  return mesh;
}

function drawBase(group, { points, centroids, cells }) {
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

function drawBoundaries(group, { outlines }) {
  const material = new THREE.LineBasicMaterial({ color: '#285c64', toneMapped: false });
  for (const { label, polygon } of outlines) {
    if (polygon.length < 3) continue;
    const geometry = new THREE.BufferGeometry().setFromPoints(polygon.map(({ x, z }) => new THREE.Vector3(x, 0.05, z)));
    const boundary = new THREE.LineLoop(geometry, material);
    boundary.name = `outline:${label}`;
    group.add(boundary);
  }
}

function drawObjects(group, records, { paper }) {
  for (const { id, type, style, height, shade, x, z } of records) {
    if (x === null) continue;
    const object = buildObject(type, style, id, height, shade, { paper });
    object.position.set(x, 0, z);
    group.add(object);
  }
}

const ROAD_INKS = {
  asphalt: {
    outline: '#5a5d65', curb: '#e0d1b6', surface: '#7d8797', inset: 0.15,
    marks: { colour: '#c9c1ad', width: 0.045, dash: [0.26, 0.50] },
  },
  brick: {
    outline: '#92715f', curb: '#e8d7b8', surface: '#be8d76', inset: 0.13,
    marks: { colour: '#b0816e', width: 0.65, dash: [0.018, 0.23] },
  },
  earth: { outline: '#977e60', curb: '#cdb58f', surface: '#bca080', inset: 0.085 },
  gravel: { outline: '#929179', curb: '#d7cbaa', surface: '#b7b297', inset: 0.075 },
};

function trace(path, points) {
  for (const [i, { x, z }] of points.entries()) {
    // The flat card rotates local (x, -z) onto world (x, z).
    if (i === 0) path.moveTo(x, -z);
    else path.lineTo(x, -z);
  }
}

function paintGround({ regionColours, roads }, { boundaries }) {
  return (P) => P.draw((ctx) => {
    for (const { label, polygon } of boundaries.outlines) {
      if (polygon.length < 3) continue;
      ctx.beginPath();
      trace(ctx, polygon);
      ctx.closePath();
      ctx.fillStyle = regionColours.get(label);
      ctx.fill();
    }

    // Batch equal strokes onto one print, not overlapping planes/meshes. Round joins bound acute
    // bends to the half-width even on repaired seams; the paper kit clips the print to the card.
    const batches = new Map();
    for (const { edge, type, width } of roads) {
      if (edge.path.length < 2) continue;
      const key = `${type}:${width}`;
      if (!batches.has(key)) batches.set(key, { path: new Path2D(), width, ink: ROAD_INKS[type] });
      trace(batches.get(key).path, edge.path);
    }

    ctx.lineJoin = ctx.lineCap = 'round';
    const stroke = (path, colour, width) => {
      ctx.strokeStyle = colour;
      ctx.lineWidth = width;
      ctx.stroke(path);
    };
    // All casings first, then the pavement: connecting seams don't draw a heavy curb across a junction.
    for (const { path, width, ink } of batches.values()) stroke(path, ink.outline, width);
    for (const { path, width, ink } of batches.values()) stroke(path, ink.curb, width - 0.065);
    for (const { path, width, ink } of batches.values()) stroke(path, ink.surface, width - 2 * ink.inset);
    ctx.lineCap = 'butt';
    for (const { path, ink } of batches.values()) {
      if (!ink.marks) continue;
      const { colour, width, dash } = ink.marks;
      ctx.setLineDash(dash);
      ctx.lineDashOffset = -dash[1] / 2;
      stroke(path, colour, width);
    }
  });
}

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

function drawDetails(group, details, _rig, context) {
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

// A layer can ask for the shared card, and a terrain layer can also provide its print.
const DRAWERS = {
  base: { draw: drawBase, guide: true },
  boundaries: { draw: drawBoundaries, guide: true },
  objects: { draw: drawObjects, baseCard: true },
  ground: { baseCard: true, paintCard: paintGround },
  details: { draw: drawDetails, baseCard: true },
};

export function usesPaperRig(visible) {
  return visible.some((id) => DRAWERS[id]?.baseCard);
}

// The page still calls one drawer per visible ID. The first card consumer owns the single card;
// a visible terrain print replaces diagnostic overlays without changing their results or isolated views.
export function drawLayer(id, data, rig, context) {
  if (!Object.hasOwn(DRAWERS, id)) throw new Error(`unknown layer "${id}"`);
  const { draw, guide, baseCard } = DRAWERS[id];
  const visible = context?.visible ?? [id];
  const terrain = visible.find((layer) => DRAWERS[layer]?.paintCard);
  const group = new THREE.Group();
  if (baseCard && id === visible.find((layer) => DRAWERS[layer]?.baseCard)) {
    const { results } = context;
    const paint = terrain ? DRAWERS[terrain].paintCard(results[terrain], results) : undefined;
    group.add(buildBaseCard(results.base.bounds, rig.paper, paint));
  }
  if (!(guide && terrain)) draw?.(group, data, rig, context);
  return group;
}
