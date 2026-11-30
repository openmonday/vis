import { dateRange, dateShade } from '../../world/object-details.js';
import { shopNameFor, useFor } from '../../world/use.js';

const DAY_MS = 24 * 60 * 60 * 1000;
// The mean of the sessions' dates, as a date.
function middleDate(sessions = [], fallback) {
  if (!sessions.length) return fallback;
  const mean = sessions.reduce((sum, { date }) => sum + Date.parse(`${date}T00:00:00Z`), 0) / sessions.length;
  return new Date(Math.round(mean / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
}

// Layer L2: one Object per base point, of the type its theme maps to. An Object may hold several sessions of one
// topic (world/aggregate.js); it carries them all, so the page can show them. The plan already stood every building
// on a street, facing it (base point `turn` and `toRoad`); a building with a street side takes a use that may keep a
// shop there, and its shop name is one of its sessions' keywords. Trees stand upright.
export function buildObjects(_boundaries, { base }) {
  // The date shade is one scale for the whole world, from its first session to its last, so a theme that began late
  // is darker than one that began early: the shades of two themes can be compared.
  const range = dateRange(base.points.flatMap(({ sessions = [], date }) => (sessions.length ? sessions.map((s) => s.date) : [date])));
  return base.points.map(({
    id, theme, type, error, date, height, family, x, z, footprint, outline = null, sessions, count, landmark, score, turn = 0,
    toRoad = null,
  }) => {
    // An Object that holds several sessions takes the middle of their dates.
    const shade = dateShade(middleDate(sessions, date), range);
    const record = { id, theme, type, error, height, shade, family, x, z, footprint, sessions, count, landmark, score };
    if (type !== 'building') return { ...record, street: false, turn: 0, toRoad: null, use: null, name: null };
    const street = toRoad !== null;
    // A landmark keeps its ground floor for its own hall, never a shop.
    const use = landmark ? 'office' : useFor(id, street);
    const keywords = [...new Set(sessions.flatMap((session) => session.keywords ?? []))];
    return { ...record, outline, street, turn, toRoad, use, name: shopNameFor(id, use, keywords) };
  });
}
