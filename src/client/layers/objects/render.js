// Draws layer L2: one stander for each placed Object, in ink (ink/).
import { inkObject } from './ink/index.js';
import { crownsFor } from './crowns.js';

export function paintObjects(records) {
  // The crown budget is decided here, from every tree in the world, and each tree is drawn with what it gives.
  const crowns = crownsFor(records.filter((record) => record.type === 'tree').length);
  return records.map((record) => inkObject(record, { crowns }));
}
