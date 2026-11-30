import { describe, expect, it } from 'vitest';
import { appName, formatDate, formatSpan, noteOf, sessionCount, sheetOf } from '../../../src/client/app/inspect.js';

const session = (id, date, extra = {}) => ({
  id, date, summary: `Summary ${id}`, source: { app: 'claude-code' }, impact: 3,
  qa: [{ q: `Q ${id}`, a: `A ${id}`, model: 'm1' }], theme: 'Tooling', keywords: [], images: [], ...extra,
});

describe('dates', () => {
  it('formats a summary date', () => {
    expect(formatDate('2025-03-04')).toBe('Mar 4, 2025');
    expect(formatDate('2025-12-31', { year: false })).toBe('Dec 31');
  });

  it('shows a date it cannot read as it is', () => {
    expect(formatDate('sometime')).toBe('sometime');
    expect(formatDate('2025-13-01')).toBe('2025-13-01');
    expect(formatDate(undefined)).toBe('');
  });

  it('says a span once', () => {
    expect(formatSpan('2025-03-04', '2025-03-04')).toBe('Mar 4, 2025');
    expect(formatSpan('2025-03-04', '2025-03-19')).toBe('Mar 4 – 19, 2025');
    expect(formatSpan('2025-03-04', '2025-04-02')).toBe('Mar 4 – Apr 2, 2025');
    expect(formatSpan('2024-12-03', '2025-01-04')).toBe('Dec 3, 2024 – Jan 4, 2025');
    expect(formatSpan('x', 'y')).toBe('x – y');
  });
});

describe('names', () => {
  it('names the apps', () => {
    expect(appName('claude-code')).toBe('Claude Code');
    expect(appName('pi')).toBe('pi');
    expect(appName('codex')).toBe('Codex');
    expect(appName('other')).toBe('other');
  });

  it('counts sessions', () => {
    expect(sessionCount(1)).toBe('1 session');
    expect(sessionCount(3)).toBe('3 sessions');
  });
});

describe('noteOf', () => {
  it('shows one session as its date and summary', () => {
    const note = noteOf({ theme: 'Tooling', sessions: [session('a', '2025-03-04')] });
    expect(note).toEqual({ theme: 'Tooling', kind: 'single', when: 'Mar 4, 2025', count: 1, text: 'Summary a' });
  });

  it('lists several sessions oldest first, with the span and how many more', () => {
    const sessions = ['2025-05-01', '2025-01-02', '2025-03-03', '2025-02-04', '2025-04-05', '2025-06-06']
      .map((date, i) => session(`s${i}`, date));
    const note = noteOf({ theme: 'Data', sessions });
    expect(note.kind).toBe('group');
    expect(note.count).toBe(6);
    expect(note.when).toBe('Jan 2 – Jun 6, 2025');
    expect(note.rows.map((row) => row.date)).toEqual(['Jan 2', 'Feb 4', 'Mar 3', 'Apr 5']);
    expect(note.rows[0].text).toBe('Summary s1');
    expect(note.more).toBe(2);
  });

  it('keeps the year on each row when the span crosses one', () => {
    const note = noteOf({ theme: 'Data', sessions: [session('a', '2024-12-30'), session('b', '2025-01-02')] });
    expect(note.rows.map((row) => row.date)).toEqual(['Dec 30, 2024', 'Jan 2, 2025']);
    expect(note.more).toBe(0);
  });

  it('copes with a record without sessions', () => {
    expect(noteOf({ theme: 'T', sessions: [] }).count).toBe(0);
    expect(noteOf(null).count).toBe(0);
  });
});

describe('sheetOf', () => {
  it('lists every session oldest first, the first one open', () => {
    const sheet = sheetOf({ theme: 'Tooling', sessions: [session('b', '2025-03-09'), session('a', '2025-03-04')] });
    expect(sheet.theme).toBe('Tooling');
    expect(sheet.count).toBe(2);
    expect(sheet.when).toBe('Mar 4 – 9, 2025');
    expect(sheet.sessions.map((s) => s.id)).toEqual(['a', 'b']);
    expect(sheet.sessions.map((s) => s.open)).toEqual([true, false]);
    expect(sheet.sessions[0]).toMatchObject({ when: 'Mar 4, 2025', summary: 'Summary a', app: 'Claude Code', impact: 3 });
  });

  it('names the model at the first exchange and where it changes', () => {
    const qa = [
      { q: 'q1', a: 'a1', model: 'm1' },
      { q: 'q2', a: 'a2', model: 'm1' },
      { q: 'q3', a: 'a3', model: 'm2' },
      { q: 'q4', a: 'a4', model: 'm2' },
    ];
    const [only] = sheetOf({ theme: 'T', sessions: [session('a', '2025-01-01', { qa })] }).sessions;
    expect(only.qa.map((x) => x.showModel)).toEqual([true, false, true, false]);
    expect(only.qa[2]).toEqual({ q: 'q3', a: 'a3', model: 'm2', showModel: true });
  });

  it('tolerates missing fields', () => {
    const [only] = sheetOf({ theme: 'T', sessions: [{ id: 'x', date: '2025-01-01' }] }).sessions;
    expect(only).toMatchObject({ summary: '', app: 'unknown', impact: null, qa: [] });
  });
});
