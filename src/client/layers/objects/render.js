// Draws layer L2: one Object for each placed session.
import { buildObject } from './forms/index.js';

export function drawObjects(group, records, { paper }) {
  for (const { id, type, style, height, shade, x, z } of records) {
    if (x === null) continue;
    const object = buildObject(type, style, id, height, shade, { paper });
    object.position.set(x, 0, z);
    group.add(object);
  }
}
