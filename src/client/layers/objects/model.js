import { dateRange, dateShade } from '../../world/object-details.js';
import { shopNameFor, useFor } from '../../world/use.js';

// Layer L2: one Object per base point, of the type its theme maps to. An Object may hold several sessions of one
// topic (world/aggregate.js); it carries them all, so the page can show them. The plan already stood every building
// on a street, facing it (base point `turn` and `toRoad`); a building with a street side takes a use that may keep a
// shop there, and its shop name is one of its sessions' keywords. Trees stand upright.
export function buildObjects(_boundaries, { base }) {
  const datesByTheme = new Map();
  for (const { theme, date } of base.points) {
    if (!datesByTheme.has(theme)) datesByTheme.set(theme, []);
    datesByTheme.get(theme).push(date);
  }
  const ranges = new Map([...datesByTheme].map(([theme, dates]) => [theme, dateRange(dates)]));
  return base.points.map(({
    id, theme, type, error, date, height, family, x, z, footprint, outline = null, sessions, count, landmark, score, turn = 0,
    toRoad = null,
  }) => {
    const shade = dateShade(date, ranges.get(theme));
    const record = { id, theme, type, error, height, shade, family, x, z, footprint, sessions, count, landmark, score };
    if (type !== 'building') return { ...record, street: false, turn: 0, toRoad: null, use: null, name: null };
    const street = toRoad !== null;
    // A landmark keeps its ground floor for its own hall, never a shop.
    const use = landmark ? 'office' : useFor(id, street);
    const keywords = [...new Set(sessions.flatMap((session) => session.keywords ?? []))];
    return { ...record, outline, street, turn, toRoad, use, name: shopNameFor(id, use, keywords) };
  });
}
