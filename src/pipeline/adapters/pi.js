import { readFile } from 'node:fs/promises';
import { formatLocalDate } from '../session/date.js';
import { makeSession } from '../session/index.js';
import { extractSvgs } from '../session/svg.js';
import { collectStrings } from '../session/text.js';

// Reads one pi session file, given as text. Only the header and message lines are read;
// any other line, or a line that does not parse, is skipped and counted.
export function readPiSession(text) {
  let header = null;
  const messages = [];
  const scanned = []; // strings where an SVG may appear: message text and tool call arguments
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
    if (obj.type === 'session' && header === null) {
      header = obj;
      continue;
    }
    if (obj.type !== 'message' || !obj.message || typeof obj.message !== 'object') {
      skipped++;
      continue;
    }
    const m = obj.message;
    const timestamp = typeof obj.timestamp === 'string'
      ? obj.timestamp
      : typeof m.timestamp === 'number' ? new Date(m.timestamp).toISOString() : null;
    if (timestamp === null) {
      skipped++;
      continue;
    }
    const texts = [];
    if (typeof m.content === 'string') {
      texts.push(m.content);
      scanned.push(m.content);
    } else if (Array.isArray(m.content)) {
      for (const item of m.content) {
        if (item?.type === 'text' && typeof item.text === 'string') {
          texts.push(item.text);
          scanned.push(item.text);
        } else if (item?.type === 'toolCall') {
          scanned.push(...collectStrings(item.arguments));
        }
      }
    }
    const model = m.role === 'assistant' && typeof m.model === 'string' ? m.model : null;
    if (model !== null) models.add(model);
    messages.push({ role: m.role, text: texts.join('\n'), timestamp, model });
  }

  if (header === null || typeof header.id !== 'string' || typeof header.timestamp !== 'string') {
    throw new Error('pi log has no session header with an id and timestamp');
  }
  return {
    session: makeSession({
      id: header.id,
      date: formatLocalDate(header.timestamp),
      app: 'pi',
      messages,
      svgs: extractSvgs(scanned),
      models: [...models],
    }),
    skipped,
  };
}

export async function readPiSessionFile(path) {
  return readPiSession(await readFile(path, 'utf8'));
}
