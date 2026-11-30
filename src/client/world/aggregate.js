// Object grouping: which sessions share one Object. Pure: no DOM, no three.js.
//
// Sessions of one theme that talk about the same thing (shared keywords, shared words in their summaries) become one
// Object: a building with a storey for each of them, an older and larger tree. The grouping is agglomerative with
// average linkage, so a thread grows only while its sessions stay alike on average and a chain of loose likenesses
// does not pull unrelated sessions together. A thread longer than MAX_SESSIONS is cut by date into near-equal runs, so
// one long-running topic becomes a few neighbouring Objects rather than a single tower.
//
// The result depends only on the summaries: the same input always gives the same Objects and the same Object IDs.
import { compareText } from './text.js';

export const MAX_SESSIONS = 5;      // the most sessions one Object holds
export const MERGE_AT = 0.5;        // the least average likeness at which two groups join

const STOP = new Set(('a an the and or of for to in on with at by from into my your our its is was were be been how '
  + 'what which why when who this that these those it as up out over via vs about after before than then using use')
  .split(' '));

// A rough stem, so "builds", "built" and "building" do not all count as different words. Good enough for likeness;
// it is never shown.
const stem = (word) => word.replace(/(ings?|ed|es|s)$/u, '') || word;

function wordsOf(text) {
  const out = new Set();
  for (const word of text.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (word.length < 3 || STOP.has(word)) continue;
    out.add(stem(word));
  }
  return out;
}

// CJK text has no spaces: its words are read as overlapping character pairs.
function pairsOf(text) {
  const out = new Set();
  const runs = text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+/gu) ?? [];
  for (const run of runs) for (let i = 0; i + 1 < run.length; i++) out.add(run.slice(i, i + 2));
  return out;
}

function jaccard(a, b) {
  if (!a.size && !b.size) return 0;
  let shared = 0;
  for (const x of a) if (b.has(x)) shared += 1;
  return shared / (a.size + b.size - shared);
}

// How alike two sessions are, from 0 to 1: half their keywords, half the words of their summaries.
export function likeness(a, b) {
  return 0.5 * jaccard(a.keys, b.keys) + 0.5 * jaccard(a.words, b.words);
}

export function profileOf(summary) {
  const keys = new Set((summary.keywords ?? []).map((k) => stem(k.toLowerCase())));
  const words = wordsOf(summary.summary ?? '');
  for (const pair of pairsOf(summary.summary ?? '')) words.add(pair);
  return { keys, words };
}

const byDate = (a, b) => compareText(a.date, b.date) || compareText(a.id, b.id);

// The groups of one theme's sessions, each a list of indices. Average linkage, updated by the Lance–Williams rule.
function groupTheme(profiles) {
  const n = profiles.length;
  const sim = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) sim[i][j] = sim[j][i] = likeness(profiles[i], profiles[j]);
  const members = Array.from({ length: n }, (_, i) => [i]);
  const alive = new Array(n).fill(true);
  for (;;) {
    let best = -1, bi = -1, bj = -1;
    for (let i = 0; i < n; i++) {
      if (!alive[i]) continue;
      const row = sim[i];
      for (let j = i + 1; j < n; j++) {
        if (alive[j] && row[j] > best) { best = row[j]; bi = i; bj = j; }
      }
    }
    if (bi < 0 || best < MERGE_AT) break;
    const ni = members[bi].length, nj = members[bj].length;
    for (let k = 0; k < n; k++) {
      if (!alive[k] || k === bi || k === bj) continue;
      sim[bi][k] = sim[k][bi] = (ni * sim[bi][k] + nj * sim[bj][k]) / (ni + nj);
    }
    members[bi] = members[bi].concat(members[bj]);
    alive[bj] = false;
  }
  return members.filter((_, i) => alive[i]);
}

// Cuts a thread, in date order, into the fewest near-equal runs of at most `most` sessions.
export function runsOf(sessions, most = MAX_SESSIONS) {
  const count = Math.ceil(sessions.length / most);
  const runs = [];
  for (let k = 0; k < count; k++) {
    runs.push(sessions.slice(Math.round((k * sessions.length) / count), Math.round(((k + 1) * sessions.length) / count)));
  }
  return runs;
}

// An Object's ID: its earliest session's ID, marked when it holds more than one, so it never equals a session ID that
// is not its own.
export const groupId = (sessions) => (sessions.length === 1 ? sessions[0].id : `${sessions[0].id}+${sessions.length - 1}`);

// summaries: valid session summaries. Returns [{ id, theme, sessions, date, lastDate, impact, weight, count }], with
// sessions in date order, `date` the earliest and `lastDate` the latest, `impact` the highest, `weight` the sum of the
// impacts. Sorted by ID.
export function groupSessions(summaries, { most = MAX_SESSIONS } = {}) {
  const byTheme = new Map();
  for (const summary of [...summaries].sort((a, b) => compareText(a.id, b.id))) {
    if (!byTheme.has(summary.theme)) byTheme.set(summary.theme, []);
    byTheme.get(summary.theme).push(summary);
  }
  const objects = [];
  for (const [theme, list] of byTheme) {
    const groups = groupTheme(list.map(profileOf));
    for (const group of groups) {
      const thread = group.map((i) => list[i]).sort(byDate);
      for (const sessions of runsOf(thread, most)) objects.push(objectOf(theme, sessions));
    }
  }
  return objects.sort((a, b) => compareText(a.id, b.id));
}

const DAY_MS = 86400000;
const dayOf = (date) => Date.parse(`${date}T00:00:00Z`) / DAY_MS;
const DATE_PULL = 0.15;     // how much nearness in time counts, beside likeness
const DATE_SCALE = 45;      // days over which that pull fades to a third
const SIZE_PUSH = 0.03;     // how much a bigger pair is held back, so the Objects of a theme stay alike in size

function objectOf(theme, sessions) {
  return {
    id: groupId(sessions),
    theme,
    sessions,
    count: sessions.length,
    date: sessions[0].date,
    lastDate: sessions.at(-1).date,
    impact: Math.max(...sessions.map(({ impact }) => impact)),
    weight: sessions.reduce((sum, { impact }) => sum + impact, 0),
  };
}

// The sessions grouped into exactly `target` Objects (no fewer than one per theme, no more than one per session).
// Every theme starts with one Object per session; the most alike pair of Objects of one theme is joined, again and
// again, until `target` are left. Alike means: the average likeness of their sessions (world/aggregate.js
// likeness), with a small pull toward sessions near in time, so that once the topics are joined, the sessions of one
// period go together; a bigger pair is held back a little, so that no Object swallows its theme. This is how a world
// is fitted to a town with a fixed number of buildings: every building holds at least one session.
// Returns Objects as groupSessions does, sorted by ID.
export function groupToCount(summaries, target) {
  const byTheme = new Map();
  for (const summary of [...summaries].sort((a, b) => compareText(a.id, b.id))) {
    if (!byTheme.has(summary.theme)) byTheme.set(summary.theme, []);
    byTheme.get(summary.theme).push(summary);
  }
  const themes = [...byTheme].map(([theme, list]) => {
    const profiles = list.map(profileOf);
    const days = list.map(({ date }) => dayOf(date));
    const n = list.length;
    const sim = Array.from({ length: n }, () => new Float64Array(n));
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const near = Math.exp(-Math.abs(days[i] - days[j]) / DATE_SCALE);
        sim[i][j] = sim[j][i] = likeness(profiles[i], profiles[j]) + DATE_PULL * near;
      }
    }
    return { theme, list, sim, members: list.map((_, i) => [i]), alive: new Array(n).fill(true), best: null };
  });
  // The best pair of one theme, or null when it has one Object left.
  const bestOf = (t) => {
    let best = null;
    const n = t.list.length;
    for (let i = 0; i < n; i++) {
      if (!t.alive[i]) continue;
      for (let j = i + 1; j < n; j++) {
        if (!t.alive[j]) continue;
        const score = t.sim[i][j] - SIZE_PUSH * (t.members[i].length + t.members[j].length);
        if (!best || score > best.score + 1e-12) best = { i, j, score };
      }
    }
    return best;
  };
  for (const t of themes) t.best = bestOf(t);
  let count = summaries.length;
  const least = Math.max(themes.length, Math.min(target, count));
  while (count > least) {
    let pick = null;
    for (const t of themes) if (t.best && (!pick || t.best.score > pick.best.score + 1e-12)) pick = t;
    if (!pick) break;
    const { i, j } = pick.best;
    const ni = pick.members[i].length, nj = pick.members[j].length;
    for (let k = 0; k < pick.list.length; k++) {
      if (!pick.alive[k] || k === i || k === j) continue;
      pick.sim[i][k] = pick.sim[k][i] = (ni * pick.sim[i][k] + nj * pick.sim[j][k]) / (ni + nj);
    }
    pick.members[i] = pick.members[i].concat(pick.members[j]);
    pick.alive[j] = false;
    pick.best = bestOf(pick);
    count -= 1;
  }
  const objects = [];
  for (const t of themes) {
    t.members.forEach((members, i) => {
      if (!t.alive[i]) return;
      objects.push(objectOf(t.theme, members.map((k) => t.list[k]).sort(byDate)));
    });
  }
  return objects.sort((a, b) => compareText(a.id, b.id));
}

// Each Object's prominence, from 0 to 1: how much it weighs (its sessions' impacts together) and how early it began,
// both as ranks among all Objects, so the score does not depend on how many sessions there are. Weight counts for
// more than age. Returns Map<id, score>.
export function prominence(objects) {
  const n = objects.length;
  if (n === 0) return new Map();
  if (n === 1) return new Map([[objects[0].id, 1]]);
  const rank = (values) => {
    // Ties share their mean rank, scaled to 0..1.
    const order = values.map((v, i) => [v, i]).sort((a, b) => a[0] - b[0]);
    const out = new Array(n);
    for (let i = 0; i < n;) {
      let j = i;
      while (j + 1 < n && order[j + 1][0] === order[i][0]) j += 1;
      for (let k = i; k <= j; k++) out[order[k][1]] = (i + j) / 2 / (n - 1);
      i = j + 1;
    }
    return out;
  };
  const day = (date) => Date.parse(`${date}T00:00:00Z`) / 86400000;
  const weight = rank(objects.map((o) => o.weight + 0.5 * o.impact));
  const early = rank(objects.map((o) => -day(o.date)));
  return new Map(objects.map((o, i) => [o.id, 0.65 * weight[i] + 0.35 * early[i]]));
}
