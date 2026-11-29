// Dispatches each layer id to its drawer. A layer can ask for the shared base card, and the
// ground layer can also provide its print.
import * as THREE from 'three';
import { buildBaseCard } from '../render/base-card.js';
import { drawBase } from './base/render.js';
import { drawBoundaries } from './boundaries/render.js';
import { drawDetails } from './details/render.js';
import { paintGround } from './ground/render.js';
import { drawObjects } from './objects/render.js';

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
