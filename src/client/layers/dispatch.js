// Draws the visible layers in paint order. The ground is a flat print under everything; the Objects and the details
// stand on it and are ordered by depth. The base card and its contact shadows are drawn first, by whoever is first.
import { BOARD, mix, shape } from '../app/projection.js';
import { paintBase } from './base/render.js';
import { paintBoundaries } from './boundaries/render.js';
import { paintDetails } from './details/render.js';
import { paintGround } from './ground/render.js';
import { DEFAULT_STYLE, paintObjects } from './objects/render.js';

const SLAB = 0.22;

const DRAWERS = {
  base: { paint: paintBase, guide: true },
  boundaries: { paint: paintBoundaries, guide: true },
  objects: { paint: (records, _results, style) => paintObjects(records, style) },
  ground: { paint: paintGround },
  details: { paint: (details) => paintDetails(details) },
};

// A layer whose result stands up in the world: ordered by depth, so a person can stand in front of a building.
const stands = (id) => id === 'objects' || id === 'details';

// The printed base card: the plot the world is drawn on, with its cut edge and a soft contact shadow.
export function paintCard({ minX, maxX, minZ, maxZ }) {
  const ring = (z, grow = 0) => [
    [minX - grow, minZ - grow, z], [maxX + grow, minZ - grow, z],
    [maxX + grow, maxZ + grow, z], [minX - grow, maxZ + grow, z],
  ];
  let svg = '';
  for (let i = 6; i > 0; i--) {
    svg += shape(ring(-SLAB - i * 0.35, i * 0.06), 'rgba(87,78,91,.03)', 0);
  }
  // the two visible side faces of the slab, then its top
  svg += shape([[minX, minZ, 0], [maxX, minZ, 0], [maxX, minZ, -SLAB], [minX, minZ, -SLAB]], BOARD.m, 0.6);
  svg += shape([[maxX, minZ, 0], [maxX, maxZ, 0], [maxX, maxZ, -SLAB], [maxX, minZ, -SLAB]], BOARD.d, 0.6);
  svg += shape(ring(0), BOARD.l, 0.9);
  return svg;
}

// The flat markup: the base card, then the layers drawn flat, in paint order. It depends on the camera and the data
// only, so the page builds it once per camera key.
export function buildFlat({ visible, results }) {
  checkLayers(visible);
  const terrain = visible.includes('ground');
  const flat = [paintCard(results.base.bounds)];
  for (const id of visible) {
    if (stands(id) || DRAWERS[id].guide) continue;
    flat.push(DRAWERS[id].paint(results[id], results));
  }
  // The explanatory layers (the sessions as points, the region outlines) are replaced by the ground print while it
  // is shown: they are diagnostics, not part of the place.
  for (const id of visible) {
    if (!DRAWERS[id].guide || terrain) continue;
    flat.push(DRAWERS[id].paint(results[id], results));
  }
  return flat.filter(Boolean);
}

// The parts that stand on the ground, ordered by the painter. The moving ones carry a live build.
export function buildStanders({ visible, results, style = DEFAULT_STYLE }) {
  checkLayers(visible);
  const standers = [];
  for (const id of visible) {
    if (!stands(id)) continue;
    const drawn = DRAWERS[id].paint(results[id], results, style);
    if (Array.isArray(drawn)) standers.push(...drawn);
  }
  return standers;
}

// stage: { flat: [markup], standers: [{ key, at, build, live }] }
export function buildStage({ visible, results, style = DEFAULT_STYLE }) {
  return { flat: buildFlat({ visible, results }), standers: buildStanders({ visible, results, style }) };
}

function checkLayers(visible) {
  for (const id of visible) {
    if (!Object.hasOwn(DRAWERS, id)) throw new Error(`unknown layer "${id}"`);
  }
}
