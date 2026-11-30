// Draws the ground into the flat sketch: the town's own ground (town.js) and the shadows of what stands on it. It is
// recorded once for the data and replayed for every camera (render/ink.js).
import { SHADOW } from '../../render/projection.js';
import { paintTownGround } from './town.js';

export function paintGround(sketch, ground) {
  if (ground) paintTownGround(sketch, ground);
}

export function paintShadows(sketch, shadows) {
  if (!shadows.length) return;
  sketch.section();
  sketch.path(shadows.map((ring) => ring.map(([x, z]) => [x, z, 0.002])), { fill: SHADOW, alpha: 0.24 });
}
