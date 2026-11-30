// Builds the scene of the visible layers for the painter (app/painter.js). The ground and the explanatory layers are
// recorded into one flat model, with the plate under them and the shadows of what stands on them; the Objects become
// static standers and the details live ones. Nothing here depends on the camera, so the scene is built once for the
// data and the layer choice, and every paint only projects it.
import { BOARD, mix, soft, tone } from '../app/projection.js';
import { Sketch } from '../app/ink.js';
import { paintBase } from './base/render.js';
import { paintDetails } from './details/render.js';
import { paintGround, paintShadows } from './ground/render.js';
import { PAL } from './ground/palette.js';
import { DEFAULT_STYLE, paintObjects } from './objects/render.js';

const SLAB = 0.42;

const LAYERS = ['base', 'objects', 'ground', 'details'];
// The base layer's points: shown flat until the town's ground covers them, since they explain the layout and are not
// part of the place.

// The printed base card: the plot the world is drawn on, with its cut edge and a soft contact shadow.
export function paintCard(sketch, { minX, maxX, minZ, maxZ }) {
  const ring = (z, grow = 0) => [
    [minX - grow, minZ - grow, z], [maxX + grow, minZ - grow, z],
    [maxX + grow, maxZ + grow, z], [minX - grow, maxZ + grow, z],
  ];
  sketch.section();
  for (let i = 6; i > 0; i--) sketch.fill(ring(-SLAB - i * 0.35, i * 0.06), 'rgba(87,78,91,.03)');
  const corners = ring(0);
  const slab = soft(PAL.slab);
  for (let i = 0; i < 4; i++) {
    const a = corners[i], b = corners[(i + 1) % 4];
    const normal = [b[1] - a[1], a[0] - b[0], 0].map((v) => v / Math.hypot(b[0] - a[0], b[1] - a[1]));
    sketch.facing(normal);
    sketch.shape([[a[0], a[1], -SLAB], [b[0], b[1], -SLAB], [b[0], b[1], 0], [a[0], a[1], 0]], tone(normal, slab), 0.7);
  }
  sketch.facing(null);
  sketch.shape(ring(0), mix(PAL.ground, BOARD.l, 0.3), 0.75);
}

function checkLayers(visible) {
  for (const id of visible) {
    if (!LAYERS.includes(id)) throw new Error(`unknown layer "${id}"`);
  }
}

// scene: { flat: model, standers: [static], movers: [live] }
export function buildScene({ visible, results, style = DEFAULT_STYLE }) {
  checkLayers(visible);
  const terrain = visible.includes('ground');
  const sketch = new Sketch();
  paintCard(sketch, results.base.bounds);
  if (terrain) paintGround(sketch, results.ground);
  const details = visible.includes('details') ? paintDetails(results.details) : { movers: [], standers: [] };
  const objects = visible.includes('objects') ? paintObjects(results.objects, style) : [];
  const standers = [...objects, ...details.standers];
  paintShadows(sketch, standers.map(({ shadow }) => shadow).filter(Boolean));
  if (!terrain) paintBase(sketch, results.base);
  return { flat: sketch.finish(), standers, movers: details.movers };
}
