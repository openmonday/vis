// Draws layer L2: one stander for each placed session, in the chosen Object style.
import { DEFAULT_STYLE, objectStyle } from './style/index.js';
import { crownsFor } from './crowns.js';

export { DEFAULT_STYLE };

export function paintObjects(records, styleName = DEFAULT_STYLE) {
  const style = objectStyle(styleName);
  // The crown budget is decided here, from every tree in the world, and each tree is drawn with what it gives.
  const crowns = crownsFor(records.filter((record) => record.type === 'tree').length);
  return records.map((record) => style.object(record, { crowns }));
}

