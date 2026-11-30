// The hover note and the Q&A sheet on the page. Their frames are in index.html (#note, #inspector); the content comes
// from inspect.js. Session text is untrusted, so it is only ever set as text, never as markup.
import { noteOf, sessionCount, sheetOf } from './inspect.js';

const GAP = 14;     // css pixels between the pointer and the note
const EDGE = 8;     // the least room kept between the note and the edge of the page

function element(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

// The note that follows the pointer. Returns { show(record, x, y), move(x, y), hide() }.
export function createNote(el) {
  let shown = null;

  function fill(record) {
    const note = noteOf(record);
    const head = element('div', 'note-head');
    head.append(element('span', 'note-theme', note.theme));
    if (note.kind === 'group') head.append(element('span', 'note-count', sessionCount(note.count)));
    const children = [head, element('div', 'note-when', note.when)];
    if (note.kind === 'single') {
      children.push(element('p', 'note-text', note.text));
    } else {
      const list = element('ul', 'note-rows');
      list.append(...note.rows.map((row) => {
        const li = element('li');
        li.append(element('span', 'note-date', row.date), element('span', 'note-sum', row.text));
        return li;
      }));
      children.push(list);
      if (note.more > 0) children.push(element('div', 'note-more', `+${note.more} more`));
    }
    children.push(element('div', 'note-hint', 'Click to read the Q&A'));
    el.replaceChildren(...children);
  }

  // Beside the pointer, below and to the right; flipped to the other side where the page ends.
  function move(x, y) {
    if (shown === null) return;
    const { width, height } = el.getBoundingClientRect();
    let left = x + GAP, top = y + GAP;
    if (left + width > innerWidth - EDGE) left = x - GAP - width;
    if (top + height > innerHeight - EDGE) top = y - GAP - height;
    el.style.transform = `translate(${Math.round(Math.max(EDGE, left))}px, ${Math.round(Math.max(EDGE, top))}px)`;
  }

  return {
    show(record, x, y) {
      if (shown !== record) {
        shown = record;
        fill(record);
      }
      el.hidden = false;
      move(x, y);
    },
    move,
    hide() {
      shown = null;
      el.hidden = true;
    },
  };
}

function exchangeOf({ q, a, model, showModel }) {
  const li = element('li', 'qa');
  if (showModel) li.append(element('div', 'qa-model', model));
  li.append(element('p', 'qa-q', q), element('p', 'qa-a', a));
  return li;
}

function sessionOf(session, single) {
  const meta = element('div', 'session-meta');
  meta.append(element('span', null, session.when), element('span', null, session.app));
  if (session.impact !== null) {
    const impact = element('span', 'impact', '●'.repeat(session.impact) + '○'.repeat(5 - session.impact));
    impact.title = `Impact ${session.impact} of 5`;
    impact.setAttribute('aria-label', impact.title);
    meta.append(impact);
  }
  const summary = element('p', 'session-summary', session.summary);
  const exchanges = element('ol', 'qa-list');
  exchanges.append(...session.qa.map(exchangeOf));
  if (session.qa.length === 0) exchanges.append(element('li', 'qa-none', 'No Q&A exchanges.'));
  // One session is shown open; several fold, the first one open.
  if (single) {
    const block = element('section', 'session');
    block.append(meta, summary, exchanges);
    return block;
  }
  const block = element('details', 'session');
  block.open = session.open;
  const head = element('summary');
  head.append(meta, summary);
  block.append(head, exchanges);
  return block;
}

// The Q&A sheet. onClose() is called when the reader closes it. Returns { open(record), close(), isOpen() }.
export function createInspector(el, { onClose }) {
  const theme = el.querySelector('.inspector-theme'), when = el.querySelector('.inspector-when');
  const body = el.querySelector('.inspector-body');
  el.querySelector('.inspector-close').addEventListener('click', () => onClose());

  return {
    open(record) {
      const sheet = sheetOf(record);
      theme.textContent = sheet.theme;
      when.textContent = sheet.count > 1 ? `${sessionCount(sheet.count)} · ${sheet.when}` : '';
      when.hidden = sheet.count < 2;
      body.replaceChildren(...sheet.sessions.map((session) => sessionOf(session, sheet.count === 1)));
      el.hidden = false;
      body.scrollTop = 0;
      el.focus({ preventScroll: true });
    },
    close() {
      el.hidden = true;
      body.replaceChildren();
    },
    isOpen: () => !el.hidden,
  };
}
