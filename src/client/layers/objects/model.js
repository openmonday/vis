// Layer L2: one Object per base point, of the type its theme maps to, encoded by the base layer (core/encode.js). An
// Object may hold several sessions of one topic (core/aggregate.js); it carries them all, so the page can show them.
// The town stood every building on its street, facing it (base point `turn` and `toRoad`); a building with a street
// side takes a use that may keep a shop there, and its shop name is one of its sessions' keywords. Trees stand upright.
import { shopNameFor, useFor } from '../../core/use.js';

export function buildObjects({ base }) {
  return base.points.map(({
    id, theme, type, error, height, shade, palette, x, z, footprint, outline = null, sessions, count, landmark, score,
    turn = 0, toRoad = null,
  }) => {
    const record = { id, theme, type, error, height, shade, palette, x, z, footprint, sessions, count, landmark, score };
    if (type !== 'building') return { ...record, street: false, turn: 0, toRoad: null, use: null, name: null };
    const street = toRoad !== null;
    // A landmark keeps its ground floor for its own hall, never a shop.
    const use = landmark ? 'office' : useFor(id, street);
    const keywords = [...new Set(sessions.flatMap((session) => session.keywords ?? []))];
    return { ...record, outline, street, turn, toRoad, use, name: shopNameFor(id, use, keywords) };
  });
}
