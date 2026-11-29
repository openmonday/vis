import { makeCard } from '../paper/paperkit-3d.js';

// The printed base card, laid flat. In its print coordinates, local y becomes world -z.
export function buildBaseCard({ minX, maxX, minZ, maxZ }, paper, paint) {
  const pts = [[minX, -maxZ], [maxX, -maxZ], [maxX, -minZ], [minX, -minZ]];
  const plainThickness = 0.02;
  const thickness = paint ? 0.28 : plainThickness;
  const card = makeCard(pts, {
    paper, thickness, edgeWidth: 0, back: null, folds: ['bottom'],
    paint: (P) => {
      P.fill('#ece5d2');
      paint?.(P);
    },
  });
  card.rotation.x = -Math.PI / 2;
  // Thicken the printed terrain downwards without changing the surface where Objects stand.
  card.position.y = (plainThickness - thickness) / 2;
  return card;
}
