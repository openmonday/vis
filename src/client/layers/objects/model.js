import { dateRange, detailFor } from '../../world/object-details.js';
import { shopNameFor, useFor } from '../../world/use.js';
import { themeStyle } from '../../world/style.js';

// Layer L2: one Object per base point, of the type its theme maps to. The plan already stood every building on a
// street, facing it (base point `turn` and `toRoad`); a building with a street side takes a use that may keep a shop
// there, and its shop name is one of its session's keywords. Trees stand upright.
// summaries: the session summaries, read for their keywords.
export function buildObjects(_boundaries, { base }, summaries = []) {
  const keywordsById = new Map(summaries.map(({ id, keywords }) => [id, keywords ?? []]));
  const datesByTheme = new Map();
  for (const { theme, date } of base.points) {
    if (!datesByTheme.has(theme)) datesByTheme.set(theme, []);
    datesByTheme.get(theme).push(date);
  }
  const detailsByTheme = new Map();
  for (const [theme, dates] of datesByTheme) {
    detailsByTheme.set(theme, { range: dateRange(dates), style: themeStyle(theme) });
  }
  return base.points.map(({ id, theme, date, tier, type, error, x, z, footprint, turn = 0, toRoad = null }) => {
    const { range, style } = detailsByTheme.get(theme);
    const { height, shade } = detailFor({ date, impact: tier }, range);
    const record = { id, theme, type, error, height, shade, style, x, z, footprint };
    if (type !== 'building') return { ...record, street: false, turn: 0, toRoad: null, use: null, name: null };
    const street = toRoad !== null;
    const use = useFor(id, street);
    return { ...record, street, turn, toRoad, use, name: shopNameFor(id, use, keywordsById.get(id)) };
  });
}
