import { describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, stat, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readPiSession, readPiSessionFile } from '../../../src/pipeline/adapters/pi.js';

// Local noon on 2026-03-14, so the local date is the same in every time zone.
const at = (sec) => new Date(2026, 2, 14, 12, 0, sec).toISOString();

const header = { type: 'session', version: 3, id: 'pi-session-1', timestamp: at(0), cwd: '/work' };
const userMsg = (text, ts = at(1)) => ({
  type: 'message', id: 'u1', timestamp: ts,
  message: { role: 'user', content: [{ type: 'text', text }], timestamp: Date.parse(ts) },
});
const jsonl = (...objs) => objs.map((o) => (typeof o === 'string' ? o : JSON.stringify(o))).join('\n') + '\n';

const SVG_A = '<svg xmlns="http://www.w3.org/2000/svg"><circle r="4"/></svg>';
const SVG_B = '<svg viewBox="0 0 2 2"><rect width="1" height="1"/></svg>';

describe('pi adapter', () => {
  it('scenario 1: a pi session file gives one session with the header id, local date, and app pi', () => {
    const { session } = readPiSession(jsonl(header, userMsg('hello')));
    expect(session.id).toBe('pi-session-1');
    expect(session.date).toBe('2026-03-14');
    expect(session.app).toBe('pi');
  });

  it('gives messages as role, text, and timestamp', () => {
    const { session } = readPiSession(jsonl(header, userMsg('hello')));
    expect(session.messages).toEqual([{ role: 'user', text: 'hello', timestamp: at(1), model: null }]);
  });

  it('each message carries the model that answered it; switches show where the model changes', () => {
    const answer = (model, ts) => ({
      type: 'message', id: 'a' + ts, timestamp: ts,
      message: { role: 'assistant', model, content: [{ type: 'text', text: 'ok' }], timestamp: Date.parse(ts) },
    });
    const { session } = readPiSession(jsonl(
      header,
      userMsg('q1', at(1)),
      answer('model-a', at(2)),
      userMsg('q2', at(3)),
      answer('model-b', at(4)),
    ));
    expect(session.messages.map((m) => [m.role, m.model])).toEqual([
      ['user', null],
      ['assistant', 'model-a'],
      ['user', null],
      ['assistant', 'model-b'],
    ]);
  });

  it('lists the model IDs that answered, distinct, in first-appearance order', () => {
    const answer = (model, ts) => ({
      type: 'message', id: 'a' + ts, timestamp: ts,
      message: { role: 'assistant', model, content: [{ type: 'text', text: 'ok' }], timestamp: Date.parse(ts) },
    });
    const { session } = readPiSession(jsonl(
      header,
      answer('model-a', at(2)),
      userMsg('again'),
      answer('model-b', at(3)),
      answer('model-a', at(4)),
      { type: 'model_change', id: 'mc', timestamp: at(5), modelId: 'model-c' },
    ));
    expect(session.models).toEqual(['model-a', 'model-b']);
  });

  it('a session with no answers has no models', () => {
    const { session } = readPiSession(jsonl(header, userMsg('question only')));
    expect(session.models).toEqual([]);
  });

  it('scenario 3: lists each distinct SVG once, with markup identical to the raw text, from message text and tool call arguments', () => {
    const assistant = {
      type: 'message', id: 'a1', timestamp: at(2),
      message: {
        role: 'assistant', timestamp: Date.parse(at(2)),
        content: [
          { type: 'text', text: `Here is one:\n${SVG_A}\nand another ${SVG_B}` },
          { type: 'toolCall', id: 'c1', name: 'write', arguments: { path: 'x.svg', content: SVG_B } },
          { type: 'toolCall', id: 'c2', name: 'write', arguments: { path: 'y.svg', content: SVG_A } },
        ],
      },
    };
    const { session } = readPiSession(jsonl(header, assistant));
    expect(session.svgs.map((s) => s.markup)).toEqual([SVG_A, SVG_B]);
    expect(session.svgs[0].name).toMatch(/^svg-[0-9a-f]{12}\.svg$/);
    expect(session.svgs[0].name).not.toBe(session.svgs[1].name);
  });

  it('scenario 4: a session with no SVG gives an empty SVG list', () => {
    const { session } = readPiSession(jsonl(header, userMsg('no pictures here')));
    expect(session.svgs).toEqual([]);
  });

  it('scenario 5: an unparseable line or an unknown type is skipped, the rest is read, and the count is returned', () => {
    const text = jsonl(header, '{"type":"message", broken', { type: 'mystery', x: 1 }, userMsg('still here'));
    const { session, skipped } = readPiSession(text);
    expect(session.messages.map((m) => m.text)).toEqual(['still here']);
    expect(skipped).toBe(2);
  });

  it('scenario 7: the same text gives the same session every time', () => {
    const text = jsonl(header, userMsg('hello'));
    expect(readPiSession(text)).toEqual(readPiSession(text));
  });

  it('scenario 6: reading a file does not change, move, or copy it', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'pi-adapter-'));
    try {
      const file = join(dir, 'session.jsonl');
      await writeFile(file, jsonl(header, userMsg('hello')));
      const before = await readFile(file);
      const beforeStat = await stat(file);
      const beforeListing = await readdir(dir);
      const { session } = await readPiSessionFile(file);
      expect(session.id).toBe('pi-session-1');
      expect(await readFile(file)).toEqual(before);
      expect((await stat(file)).mtimeMs).toBe(beforeStat.mtimeMs);
      expect(await readdir(dir)).toEqual(beforeListing);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });

  it('rejects text with no session header, because it has no ID', () => {
    expect(() => readPiSession(jsonl(userMsg('orphan')))).toThrow(/session header/);
  });
});
