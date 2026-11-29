import { readFile } from 'node:fs/promises';
import { formatLocalDate } from '../session/date.js';
import { makeSession } from '../session/index.js';
import { extractSvgs } from '../session/svg.js';
import { collectStrings } from '../session/text.js';

// Reads one Claude Code session file, given as text. The session ID is taken from
// `sessionId`, which most line types carry. Only `user` and `assistant` lines are read;
// any other line, or a line that does not parse, is skipped and counted.
export function readClaudeCodeSession(text) {
  let id = null;
  const messages = [];
  const scanned = []; // strings where an SVG may appear: message text and tool call input
  const models = new Set(); // model IDs on assistant messages, the answers
  let skipped = 0;

  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let obj;
    try {
      obj = JSON.parse(line);
    } catch {
      skipped++;
      continue;
    }
    if (!obj || typeof obj !== 'object') {
      skipped++;
      continue;
    }
    if (id === null && typeof obj.sessionId === 'string') id = obj.sessionId;
    const isMessage = (obj.type === 'user' || obj.type === 'assistant')
      && obj.message && typeof obj.message === 'object' && typeof obj.timestamp === 'string';
    if (!isMessage) {
      skipped++;
      continue;
    }
    const m = obj.message;
    const texts = [];
    if (typeof m.content === 'string') {
      texts.push(m.content);
      scanned.push(m.content);
    } else if (Array.isArray(m.content)) {
      for (const item of m.content) {
        if (item?.type === 'text' && typeof item.text === 'string') {
          texts.push(item.text);
          scanned.push(item.text);
        } else if (item?.type === 'tool_use') {
          scanned.push(...collectStrings(item.input));
        }
      }
    }
    const model = m.role === 'assistant' && typeof m.model === 'string' ? m.model : null;
    if (model !== null) models.add(model);
    messages.push({ role: m.role, text: texts.join('\n'), timestamp: obj.timestamp, model });
  }

  if (id === null) throw new Error('claude-code log has no sessionId');
  if (messages.length === 0) throw new Error(`claude-code session ${id} has no messages with a timestamp`);
  return {
    session: makeSession({
      id,
      date: formatLocalDate(messages[0].timestamp),
      app: 'claude-code',
      messages,
      svgs: extractSvgs(scanned),
      models: [...models],
    }),
    skipped,
  };
}

export async function readClaudeCodeSessionFile(path) {
  return readClaudeCodeSession(await readFile(path, 'utf8'));
}
