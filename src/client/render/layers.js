import * as THREE from 'three';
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

// A layer can ask for the shared card, and a terrain layer can also provide its print.
// Details can use `baseCard: true` without repeating the card or the Ground painter.
const DRAWERS = {
  base: { draw: drawBase, guide: true },
  boundaries: { draw: drawBoundaries, guide: true },
  objects: { draw: drawObjects, baseCard: true },
  ground: { baseCard: true, paintCard: paintGround },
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
