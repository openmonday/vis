// What the page shows of an Object: the hover note and the Q&A sheet. Pure: it turns an Object record into plain
// content (strings and lists), and the page (inspector.js) puts that content on the page as text.
//
// An Object may hold several sessions of one topic. The note then shows the theme, the count, the date span and a
// short dated list; the sheet shows every session in date order, the first one open.
import { compareText } from '../world/text.js';

// How many sessions the hover note lists before "+N more".
export const NOTE_ROWS = 4;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const APPS = { pi: 'pi', 'claude-code': 'Claude Code', codex: 'Codex' };

// A summary date ('YYYY-MM-DD') as its parts, or null when it is not one.
function partsOf(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date ?? '');
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

// 'Mar 4, 2025'; with { year: false }, 'Mar 4'. A date that cannot be read is shown as it is.
export function formatDate(date, { year = true } = {}) {
  const p = partsOf(date);
  if (!p) return String(date ?? '');
  const short = `${MONTHS[p.month - 1]} ${p.day}`;
  return year ? `${short}, ${p.year}` : short;
}

// The span of two dates, said once: 'Mar 4, 2025', 'Mar 4 – 19, 2025', 'Mar 4 – Apr 2, 2025' or
// 'Dec 3, 2024 – Jan 4, 2025'.
export function formatSpan(first, last) {
  const a = partsOf(first), b = partsOf(last);
  if (!a || !b) return first === last || !last ? formatDate(first) : `${formatDate(first)} – ${formatDate(last)}`;
  if (first === last) return formatDate(first);
  if (a.year !== b.year) return `${formatDate(first)} – ${formatDate(last)}`;
  if (a.month !== b.month) return `${formatDate(first, { year: false })} – ${formatDate(last)}`;
  return `${formatDate(first, { year: false })} – ${b.day}, ${b.year}`;
}

export const appName = (app) => APPS[app] ?? String(app ?? 'unknown');

export const sessionCount = (n) => `${n} session${n === 1 ? '' : 's'}`;

// The sessions of a record, oldest first (the record keeps them so already; this does not rely on it).
export function sessionsOf(record) {
  return [...(record?.sessions ?? [])].sort((a, b) => compareText(a.date ?? '', b.date ?? '') || compareText(a.id ?? '', b.id ?? ''));
}

// The hover note of an Object. One session: its date and summary. Several: the theme, the count, the span, and the
// first `rows` sessions as 'date — summary', with how many more there are.
// Returns { theme, kind: 'single' | 'group', when, count, text?, rows?, more? }.
export function noteOf(record, { rows = NOTE_ROWS } = {}) {
  const sessions = sessionsOf(record);
  const theme = record?.theme ?? '';
  if (sessions.length === 0) return { theme, kind: 'single', when: '', count: 0, text: '' };
  if (sessions.length === 1) {
    const [session] = sessions;
    return { theme, kind: 'single', when: formatDate(session.date), count: 1, text: session.summary ?? '' };
  }
  const first = sessions[0].date, last = sessions.at(-1).date;
  const oneYear = partsOf(first) && partsOf(last) && partsOf(first).year === partsOf(last).year;
  const shown = sessions.slice(0, Math.max(0, rows));
  return {
    theme,
    kind: 'group',
    when: formatSpan(first, last),
    count: sessions.length,
    rows: shown.map((session) => ({ date: formatDate(session.date, { year: !oneYear }), text: session.summary ?? '' })),
    more: sessions.length - shown.length,
  };
}

// The Q&A sheet of an Object: every session oldest first, each with its date, summary, source app, impact and its
// exchanges. An exchange names its model where the model changes (and at the first), so a switch mid-session shows
// where it happens. Returns { theme, count, when, sessions: [{ id, when, summary, app, impact, open, qa }] }.
export function sheetOf(record) {
  const sessions = sessionsOf(record);
  const when = sessions.length ? formatSpan(sessions[0].date, sessions.at(-1).date) : '';
  return {
    theme: record?.theme ?? '',
    count: sessions.length,
    when,
    sessions: sessions.map((session, index) => {
      const qa = Array.isArray(session.qa) ? session.qa : [];
      return {
        id: session.id,
        when: formatDate(session.date),
        summary: session.summary ?? '',
        app: appName(session.source?.app),
        impact: Number.isInteger(session.impact) ? Math.max(0, Math.min(5, session.impact)) : null,
        open: index === 0,
        qa: qa.map((exchange, i) => ({
          q: exchange?.q ?? '',
          a: exchange?.a ?? '',
          model: exchange?.model ?? '',
          showModel: Boolean(exchange?.model) && (i === 0 || exchange.model !== qa[i - 1]?.model),
        })),
      };
    }),
  };
}
