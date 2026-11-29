import { makeCard } from './paper/paperkit-3d.js';

// The printed ground, laid flat. Its points are in the card's own plane, where local y becomes world -z
// after the -90 degree turn about x. The points run counter-clockwise, as the preview's ground does.
export function buildGround({ minX, maxX, minZ, maxZ }, paper) {
  const pts = [[minX, -maxZ], [maxX, -maxZ], [maxX, -minZ], [minX, -minZ]];
  const ground = makeCard(pts, {
    paper, thickness: 0.02, edgeWidth: 0, back: null, folds: ['bottom'], paint: (P) => P.fill('#ece5d2'),
  });
  ground.rotation.x = -Math.PI / 2;
  return ground;
}
