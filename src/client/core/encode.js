// The encoding: how an Object's data shows. Computed by the client from the summaries and the mapping file; nothing
// here is stored. Pure: no DOM, no three.js.
//
//   theme      the colour (core/palette.js), and the region of the town it stands in (layers/base/town/regions.js)
//   importance the height: from the impact of its sessions and how many they are
//   date       the shade of its colour: earlier lighter, later darker, on one scale for the whole world
//   prominence where it stands in its region: the most important take the largest, most central places
// Each data value has one look, and no look says two things.
import { prominence } from './aggregate.js';
import { mainColour } from './palette.js';
import { compareText } from './text.js';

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

// The height of an Object that holds `count` sessions, the highest of them of `impact`: each doubling of the sessions
// adds about one impact level, so a thread of five sessions stands a little over two levels above its best one.
export const STOREY_GAIN = 1.0;
export const OBJECT_HEIGHT_MAX = HEIGHT_MIN + ((5 + STOREY_GAIN * Math.log2(5) - 1) / 4) * (HEIGHT_MAX - HEIGHT_MIN);
export function objectHeight(impact, count = 1) {
  const level = heightFor(impact);
  if (!Number.isInteger(count) || count < 1) throw new Error(`count must be a positive integer, got ${count}`);
  return level + (STOREY_GAIN * Math.log2(count) / 4) * (HEIGHT_MAX - HEIGHT_MIN);
}

// The date range of a set of sessions: the earliest and latest date. Dates are YYYY-MM-DD, so string order is date
// order.
export function dateRange(dates) {
  if (dates.length === 0) throw new Error('a date range needs at least one date');
  const sorted = [...dates].sort();
  return { minDate: sorted[0], maxDate: sorted[sorted.length - 1] };
}

const DAY_MS = 24 * 60 * 60 * 1000;
const dayNumber = (date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;

// 0 for the range's earliest date, 1 for its latest. A range whose dates all match gives the middle shade, 0.5.
export function dateShade(date, region) {
  const span = dayNumber(region.maxDate) - dayNumber(region.minDate);
  if (span === 0) return 0.5;
  return (dayNumber(date) - dayNumber(region.minDate)) / span;
}

// The mean of the sessions' dates, as a date: the date of an Object that holds several.
export function middleDate(sessions) {
  const mean = sessions.reduce((sum, { date }) => sum + Date.parse(`${date}T00:00:00Z`), 0) / sessions.length;
  return new Date(Math.round(mean / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
}

// The share of the buildings, the most prominent, that are drawn as landmarks.
export const LANDMARK_SHARE = 0.1;

// objects: the Objects (core/aggregate.js). typeOf(theme): the Object type of a theme; palettes: Map<theme, palette
// entry>. Returns each Object with its type, height, date shade, palette entry and colour, its prominence (`score`),
// and whether it is a landmark: one of the most prominent buildings that holds more than one session.
export function encodeObjects(objects, typeOf, palettes) {
  const scores = prominence(objects);
  const range = dateRange(objects.flatMap(({ sessions }) => sessions.map(({ date }) => date)));
  const buildings = objects.filter(({ theme }) => typeOf(theme) === 'building')
    .sort((a, b) => scores.get(b.id) - scores.get(a.id) || compareText(a.id, b.id));
  const landmarks = new Set(buildings.slice(0, Math.max(1, Math.round(buildings.length * LANDMARK_SHARE)))
    .filter(({ count }) => count > 1 || buildings.length < 4).map(({ id }) => id));
  return objects.map((object) => {
    const palette = palettes.get(object.theme);
    return {
      ...object,
      type: typeOf(object.theme),
      height: objectHeight(object.impact, object.count),
      shade: dateShade(middleDate(object.sessions), range),
      palette,
      colour: mainColour(palette),
      score: scores.get(object.id),
      landmark: landmarks.has(object.id),
    };
  });
}
