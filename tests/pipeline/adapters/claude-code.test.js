import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, stat, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readClaudeCodeSession, readClaudeCodeSessionFile } from '../../../src/pipeline/adapters/claude-code.js';

// Local noon on 2026-03-14, so the local date is the same in every time zone.
const at = (sec) => new Date(2026, 2, 14, 12, 0, sec).toISOString();

const SID = 'cc-session-9';
const user = (content, ts = at(1)) => ({
  parentUuid: null, isSidechain: false, type: 'user', uuid: 'u' + ts, timestamp: ts, sessionId: SID,
  message: { role: 'user', content },
});
const assistant = (content, ts = at(2)) => ({
  type: 'assistant', uuid: 'a' + ts, timestamp: ts, sessionId: SID,
  message: { role: 'assistant', model: 'claude-sonnet-5-5', content },
});
const jsonl = (...objs) => objs.map((o) => (typeof o === 'string' ? o : JSON.stringify(o))).join('\n') + '\n';

const SVG_A = '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>';

describe('claude-code adapter', () => {
  it('scenario 2: a Claude Code session file gives one session with sessionId as its id and app claude-code', () => {
    const { session } = readClaudeCodeSession(jsonl(
      { type: 'mode', mode: 'default', sessionId: SID },
      user('hi'),
      assistant([{ type: 'text', text: 'hello' }]),
    ));
    expect(session.id).toBe(SID);
    expect(session.app).toBe('claude-code');
    expect(session.date).toBe('2026-03-14');
  });

  it('gives messages as role, text, and timestamp, with string and array content', () => {
    const { session } = readClaudeCodeSession(jsonl(
      user('plain string'),
      assistant([{ type: 'thinking', thinking: 'hmm' }, { type: 'text', text: 'answer' }]),
    ));
    expect(session.messages).toEqual([
      { role: 'user', text: 'plain string', timestamp: at(1), model: null },
      { role: 'assistant', text: 'answer', timestamp: at(2), model: 'claude-sonnet-5-5' },
    ]);
  });

  it('lists the model IDs that answered, distinct, in first-appearance order', () => {
    const answer = (model, ts) => ({
      type: 'assistant', uuid: 'a' + ts, timestamp: ts, sessionId: SID,
      message: { role: 'assistant', model, content: [{ type: 'text', text: 'ok' }] },
    });
    const { session } = readClaudeCodeSession(jsonl(
      user('hi'),
      answer('model-a', at(2)),
      answer('model-b', at(3)),
      answer('model-a', at(4)),
    ));
    expect(session.models).toEqual(['model-a', 'model-b']);
  });

  it('each assistant message carries its model, and a switch shows where it changes', () => {
    const answer = (model, ts) => ({
      type: 'assistant', uuid: 'a' + ts, timestamp: ts, sessionId: SID,
      message: { role: 'assistant', model, content: [{ type: 'text', text: 'ok' }] },
    });
    const { session } = readClaudeCodeSession(jsonl(user('q1', at(1)), answer('model-a', at(2)), answer('model-b', at(3))));
    expect(session.messages.map((m) => m.model)).toEqual([null, 'model-a', 'model-b']);
  });

  it('scenario 3: lists each distinct SVG once, from text and from tool call input', () => {
    const { session } = readClaudeCodeSession(jsonl(
      assistant([
        { type: 'text', text: SVG_A },
        { type: 'tool_use', id: 't1', name: 'Write', input: { file_path: 'a.svg', content: SVG_A } },
      ]),
    ));
    expect(session.svgs.map((s) => s.markup)).toEqual([SVG_A]);
  });

  it('scenario 4: a session with no SVG gives an empty SVG list', () => {
    const { session } = readClaudeCodeSession(jsonl(user('no pictures'), assistant([{ type: 'text', text: 'none' }])));
    expect(session.svgs).toEqual([]);
  });

  it('scenario 5: an unparseable line or an unknown type is skipped, the rest is read, and the count is returned', () => {
    const { session, skipped } = readClaudeCodeSession(jsonl(
      { type: 'mode', mode: 'default', sessionId: SID },
      '{"type":"user", broken',
      { type: 'attachment', sessionId: SID, timestamp: '2026-03-14T12:00:00.500Z' },
      user('still here'),
    ));
    expect(session.messages.map((m) => m.text)).toEqual(['still here']);
    expect(skipped).toBe(3);
  });

  it('scenario 7: the same text gives the same session every time', () => {
    const text = jsonl(user('hi'), assistant([{ type: 'text', text: 'yo' }]));
    expect(readClaudeCodeSession(text)).toEqual(readClaudeCodeSession(text));
  });

  it('scenario 6: reading a file does not change, move, or copy it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'cc-adapter-'));
    try {
      const file = join(dir, 'session.jsonl');
      await writeFile(file, jsonl(user('hi')));
      const before = await readFile(file);
      const beforeStat = await stat(file);
      const beforeListing = await readdir(dir);
      const { session } = await readClaudeCodeSessionFile(file);
      expect(session.id).toBe(SID);
      expect(await readFile(file)).toEqual(before);
      expect((await stat(file)).mtimeMs).toBe(beforeStat.mtimeMs);
      expect(await readdir(dir)).toEqual(beforeListing);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects text with no sessionId, because it has no ID', () => {
    expect(() => readClaudeCodeSession(jsonl({ type: 'cost-state', totalCostUSD: 0 }))).toThrow(/sessionId/);
  });
});
