import { dateRange, detailFor } from '../../world/object-details.js';
import { themeStyle } from '../../world/style.js';

// Boundaries leave positions intact. Describe every base point, including sessions that are not placed.
export function buildObjects(_boundaries, { base }) {
  const datesByTheme = new Map();
  for (const { theme, date } of base.points) {
    if (!datesByTheme.has(theme)) datesByTheme.set(theme, []);
    datesByTheme.get(theme).push(date);
  }
  const detailsByTheme = new Map();
  for (const [theme, dates] of datesByTheme) {
    detailsByTheme.set(theme, { range: dateRange(dates), style: themeStyle(theme) });
  }
  return base.points.map(({ id, theme, date, tier, type, error, problem, x, z }) => {
    const { range, style } = detailsByTheme.get(theme);
    const { height, shade } = detailFor({ date, impact: tier }, range);
    return { id, type, error, problem, height, shade, style, x, z };
  });
}
