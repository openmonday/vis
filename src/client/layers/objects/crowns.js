// The crown budget: how many leaf sprays the whole world may draw at full size. Decided here, where the Objects of
// type tree are all known, and passed down to each tree. Pure: no DOM, no three.js.
//
// Up to CROWN_BUDGET trees, every crown has the kit's FULL_SPRAYS sprays. Past that, each crown gets fewer sprays,
// in proportion to the budget, but never fewer than MIN_SPRAYS. Each spray is scaled up by sqrt(FULL / count), so a
// crown with fewer sprays still covers about the same area (the total leaf area stays the same).
// Above the budget, the total number of sprays is FULL_SPRAYS * CROWN_BUDGET, or MIN_SPRAYS per tree once there are
// more than CROWN_BUDGET * FULL_SPRAYS / MIN_SPRAYS trees (about 1430).
export const FULL_SPRAYS = 43; // the kit's count per crown
export const CROWN_BUDGET = 300; // full-size crowns for the whole world (each is drawn into a sprite, not every paint)
export const MIN_SPRAYS = 9;
export const FULL_CROWN = Object.freeze({ count: FULL_SPRAYS, scale: 1 });

// { count, scale } for a crown when the world has treeCount trees.
export function crownsFor(treeCount) {
  if (treeCount <= CROWN_BUDGET) return FULL_CROWN;
  const count = Math.max(MIN_SPRAYS, Math.round(FULL_SPRAYS * CROWN_BUDGET / treeCount));
  return { count, scale: Math.sqrt(FULL_SPRAYS / count) };
}
