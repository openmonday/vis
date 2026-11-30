import { describe, expect, it } from 'vitest';
import { groupSessions, likeness, MAX_SESSIONS, profileOf, prominence, runsOf } from '../../../src/client/world/aggregate.js';

const session = (id, date, summary, keywords, { theme = 'Tooling', impact = 3 } = {}) => ({
  id, date, summary, keywords, theme, impact, qa: [{ q: 'q', a: 'a', model: 'm' }], source: { app: 'pi' }, images: [],
});

describe('likeness', () => {
  it('is high for sessions on one topic and low for unrelated ones', () => {
    const a = profileOf(session('a', '2025-01-01', 'Fixed a Vite build that failed in CI', ['Vite', 'build', 'CI']));
    const b = profileOf(session('b', '2025-01-03', 'Fixed the Vite build again', ['Vite', 'build']));
    const c = profileOf(session('c', '2025-01-05', 'Planned a week of dinners', ['dinner', 'plan']));
    expect(likeness(a, b)).toBeGreaterThan(0.5);
    expect(likeness(a, c)).toBe(0);
  });

  it('reads Chinese summaries as character pairs', () => {
    const a = profileOf(session('a', '2025-01-01', '修复构建失败的问题', ['构建']));
    const b = profileOf(session('b', '2025-01-02', '再次修复构建失败', ['构建']));
    expect(likeness(a, b)).toBeGreaterThan(0.4);
  });
});

describe('groupSessions', () => {
  const sessions = [
    session('s1', '2025-01-01', 'Fixed a Vite build that failed in CI', ['Vite', 'build']),
    session('s2', '2025-02-01', 'Fixed a Vite build that failed in CI', ['Vite', 'build'], { impact: 5 }),
    session('s3', '2025-03-01', 'Migrated ESLint config to flat config', ['ESLint', 'config']),
    session('s4', '2025-01-10', 'Fixed a Vite build that failed in CI', ['Vite', 'build'], { theme: 'Other' }),
  ];

  it('puts the sessions of one topic and theme in one Object, and keeps themes apart', () => {
    const objects = groupSessions(sessions);
    expect(objects.map(({ id, count }) => [id, count])).toEqual([['s1+1', 2], ['s3', 1], ['s4', 1]]);
    const [vite] = objects;
    expect(vite.sessions.map(({ id }) => id)).toEqual(['s1', 's2']);
    expect(vite).toMatchObject({ theme: 'Tooling', date: '2025-01-01', lastDate: '2025-02-01', impact: 5, weight: 8 });
  });

  it('holds every session exactly once, whatever the input order', () => {
    const ids = (objects) => objects.flatMap((o) => o.sessions.map(({ id }) => id)).sort();
    expect(ids(groupSessions(sessions))).toEqual(['s1', 's2', 's3', 's4']);
    expect(groupSessions([...sessions].reverse())).toEqual(groupSessions(sessions));
  });

  it('cuts a long thread into runs by date', () => {
    const thread = Array.from({ length: 8 }, (_, i) => session(`t${i}`, `2025-01-0${i + 1}`, 'Fixed a Vite build', ['Vite', 'build']));
    const objects = groupSessions(thread);
    expect(objects.map(({ count }) => count)).toEqual([4, 4]);
    expect(objects.every(({ count }) => count <= MAX_SESSIONS)).toBe(true);
    expect(objects[0].sessions.at(-1).date < objects[1].sessions[0].date).toBe(true);
  });
});

describe('runsOf', () => {
  it('makes the fewest near-equal runs', () => {
    expect(runsOf([1, 2, 3, 4, 5, 6, 7], 5).map((r) => r.length)).toEqual([4, 3]);
    expect(runsOf([1, 2, 3], 5)).toEqual([[1, 2, 3]]);
  });
});

describe('prominence', () => {
  it('ranks weight first and age second, from 0 to 1', () => {
    const scores = prominence([
      { id: 'heavy-old', weight: 20, impact: 5, date: '2024-01-01' },
      { id: 'heavy-new', weight: 20, impact: 5, date: '2025-01-01' },
      { id: 'light-old', weight: 2, impact: 2, date: '2023-01-01' },
    ]);
    expect(scores.get('heavy-old')).toBeGreaterThan(scores.get('heavy-new'));
    expect(scores.get('heavy-new')).toBeGreaterThan(scores.get('light-old'));
    for (const value of scores.values()) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
  });
});
