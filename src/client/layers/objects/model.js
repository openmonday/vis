import { dateRange, detailFor } from '../../world/object-details.js';
import { shopNameFor, useFor } from '../../world/use.js';
import { themeStyle } from '../../world/style.js';
import { streetOf } from './street.js';

// Boundaries leave positions intact. Describe every base point; the layout places all of them.
// A building takes its street from the boundaries' shared edges (the transition roads): it stands on a street when a
// road runs along its front, and then it turns to face that road. Only buildings are turned; trees stay upright.
// summaries: the session summaries, read for their keywords (the shop name is one of them).
export function buildObjects({ edges = [] } = {}, { base }, summaries = []) {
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
  return base.points.map(({ id, theme, date, tier, type, error, x, z, footprint }) => {
    const { range, style } = detailsByTheme.get(theme);
    const { height, shade } = detailFor({ date, impact: tier }, range);
    const record = { id, type, error, height, shade, style, x, z, footprint };
    if (type !== 'building' || x === null) {
      return { ...record, street: false, turn: 0, toRoad: null, use: null, name: null };
    }
    const fact = streetOf({ x, z }, footprint.d / 2, edges);
    const use = useFor(id, fact.street);
    return { ...record, ...fact, use, name: shopNameFor(id, use, keywordsById.get(id)) };
  });
}
