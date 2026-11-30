// Builds the scene of the visible layers for the painter (app/painter.js). The ground and the explanatory layers are
// recorded into one flat model, with the plate under them and the shadows of what stands on them; the Objects become
// static standers and the details live ones. Nothing here depends on the camera, so the scene is built once for the
// data and the layer choice, and every paint only projects it.
import { BOARD, mix, soft, tone } from '../app/projection.js';
import { Sketch } from '../app/ink.js';
import { paintBase } from './base/render.js';
import { paintBoundaries } from './boundaries/render.js';
import { paintDetails } from './details/render.js';
import { WATER_DEPTH, paintGround, paintShadows } from './ground/render.js';
import { PAL } from './ground/palette.js';
import { DEFAULT_STYLE, paintObjects } from './objects/render.js';

const SLAB = 0.42;

const LAYERS = ['base', 'boundaries', 'objects', 'ground', 'details'];
// The explanatory layers: shown flat while the ground is not, since they are diagnostics, not part of the place.
const GUIDES = { base: paintBase, boundaries: paintBoundaries };

// The printed base card: the plot the world is drawn on, with its cut edge and a soft contact shadow. Where a canal
// runs off the plate, the cut shows the water down to its bed.
export function paintCard(sketch, { minX, maxX, minZ, maxZ }, canals = []) {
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
    // The water in the cut, over a sandy bed.
    for (const canal of canals) {
      const along = Math.abs(normal[0]) > 0.5 ? 'z' : 'x';
      const edge = along === 'x' ? a[1] : a[0];
      const touches = along === 'x'
        ? (canal.minZ <= edge + 1e-6 && canal.maxZ >= edge - 1e-6)
        : (canal.minX <= edge + 1e-6 && canal.maxX >= edge - 1e-6);
      if (!touches) continue;
      const [lo, hi] = along === 'x' ? [canal.minX, canal.maxX] : [canal.minZ, canal.maxZ];
      const at = (s, h) => (along === 'x' ? [s, edge, h] : [edge, s, h]);
      sketch.shape([at(lo, -WATER_DEPTH), at(hi, -WATER_DEPTH), at(hi, -SLAB * 0.72), at(lo, -SLAB * 0.72)],
        tone(normal, soft(mix(PAL.water, '#3f7f95', 0.28))), 0.6);
      sketch.shape([at(lo, -SLAB * 0.72), at(hi, -SLAB * 0.72), at(hi, -SLAB), at(lo, -SLAB)],
        tone(normal, soft(mix(PAL.sand, PAL.slab, 0.4))), 0.5);
    }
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
  const { bounds, canals } = results.base;
  // The plate shows the canals' water at its edge only when the ground is drawn.
  paintCard(sketch, bounds, terrain ? canals : []);
  if (terrain) paintGround(sketch, results.ground, results);
  const details = visible.includes('details') ? paintDetails(results.details) : { movers: [], standers: [] };
  const objects = visible.includes('objects') ? paintObjects(results.objects, style) : [];
  const standers = [...objects, ...details.standers];
  paintShadows(sketch, standers.map(({ shadow }) => shadow).filter(Boolean));
  if (!terrain) for (const id of visible) if (GUIDES[id]) GUIDES[id](sketch, results[id]);
  return { flat: sketch.finish(), standers, movers: details.movers };
}
