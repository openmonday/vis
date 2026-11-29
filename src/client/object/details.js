// Object details computed at render time from the summary and the mapping file.
// Nothing here is stored. Pure: no DOM, no three.js.

// World units. Set by the first render review; provisional until then.
export const HEIGHT_MIN = 1.0;
export const HEIGHT_MAX = 2.6;

// impact is an integer 1 to 5 (validated by the pipeline). Linear within the height range.
export function heightFor(impact) {
  if (!Number.isInteger(impact) || impact < 1 || impact > 5) {
    throw new Error(`impact must be an integer from 1 to 5, got ${impact}`);
  }
  return HEIGHT_MIN + ((impact - 1) / 4) * (HEIGHT_MAX - HEIGHT_MIN);
}

// The date range of a theme region: the earliest and latest date of its sessions.
// Dates are YYYY-MM-DD, so string order is date order.
export function dateRange(dates) {
  if (dates.length === 0) throw new Error('a theme region needs at least one date');
  const sorted = [...dates].sort();
  return { minDate: sorted[0], maxDate: sorted[sorted.length - 1] };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

// 0 for the region's earliest date, 1 for its latest. A region whose dates all match
// gives the middle shade, 0.5.
export function dateShade(date, region) {
  const span = dayNumber(region.maxDate) - dayNumber(region.minDate);
  if (span === 0) return 0.5;
  return (dayNumber(date) - dayNumber(region.minDate)) / span;
}

// The details of one Object: its height and its date shade.
export function detailFor(summary, region) {
  return {
    height: heightFor(summary.impact),
    shade: dateShade(summary.date, region),
  };
}

// The Object type of a theme, from the mapping file. Returns { type, error }.
// If the theme has no entry, or its entry is not in types, type is null and error says why.
// The Object is then drawn with no type.
export function typeFor(theme, mapping) {
  if (!Object.hasOwn(mapping.themes, theme)) {
    return { type: null, error: `theme "${theme}" has no Object type in the mapping file` };
  }
  const type = mapping.themes[theme];
  if (!mapping.types.includes(type)) {
    return { type: null, error: `theme "${theme}" maps to "${type}", which is not in types` };
  }
  return { type, error: null };
}
