// Draws layer L2: one Object for each placed session, in the chosen Object style.
import { DEFAULT_STYLE, objectStyle } from './style/index.js';

export { DEFAULT_STYLE };

export function paintObjects(records, styleName = DEFAULT_STYLE) {
  const style = objectStyle(styleName);
  const parts = [];
  for (const record of records) {
    if (record.x === null) continue;
    parts.push(style.object(record));
  }
  return parts;
}
