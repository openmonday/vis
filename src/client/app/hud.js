// DOM helpers for the world page panel.

const $ = (id) => document.getElementById(id);

export function listInto(el, items) {
  el.replaceChildren(...items.map((text) => {
    const li = document.createElement('li');
    li.textContent = text;
    return li;
  }));
}

// Problems are shown as one line per cause, with the number of sessions it affects. The layout has no placement
// failures any more: every Object is placed, so only the mapping errors are left.
export function describeProblems(warnings, records) {
  const lines = warnings.map((w) => `${w.source}: ${w.problem}`);
  const byCause = new Map();
  for (const r of records) {
    if (r.error) byCause.set(r.error, (byCause.get(r.error) ?? 0) + 1);
  }
  for (const [cause, count] of byCause) lines.push(`${count} session${count === 1 ? '' : 's'}: ${cause}`);
  return lines;
}

// A switch at the foot of the panel. names are the method names; labels maps them to the text shown.
export function addSwitch(text, names, labels, initial, onChange) {
  const label = document.createElement('label');
  label.textContent = `${text} `;
  const select = document.createElement('select');
  for (const name of names) {
    const option = document.createElement('option');
    option.value = name;
    option.textContent = labels[name] ?? name;
    select.append(option);
  }
  select.value = initial;
  select.addEventListener('change', () => onChange(select.value));
  label.append(select);
  $('panel').append(label);
}
