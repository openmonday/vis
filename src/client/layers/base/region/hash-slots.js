// Method C: hashed slots with probing. The regions sit on a grid of equal slots around the origin. Each region hashes
// its label to a slot; if the slot is taken, the next free slot is used. Regions are taken in label order, so the
// order of the input never matters.
//
// Slot size is the largest region's diameter plus the clearance. Every region therefore fits any slot, so the
// "next slot that fits" rule never has to skip one here.
import { hashString } from '../../../world/hash.js';

// sorted: [{ label, radius }] in label order. Returns Map<label, { x, z }>.
export function hashSlots(sorted, clearance) {
  const slot = 2 * Math.max(...sorted.map((r) => r.radius)) + clearance;
  const cols = Math.ceil(Math.sqrt(sorted.length));
  const rows = Math.ceil(sorted.length / cols);
  const count = cols * rows;
  const taken = new Array(count).fill(false);
  const positions = new Map();
  for (const r of sorted) {
    let k = hashString(r.label) % count;
    while (taken[k]) k = (k + 1) % count;
    taken[k] = true;
    const col = k % cols;
    const row = Math.floor(k / cols);
    positions.set(r.label, { x: (col - (cols - 1) / 2) * slot, z: (row - (rows - 1) / 2) * slot });
  }
  return positions;
}
