// The building use: what a building is for. It decides the shopfront, the awning and the shop name. Pure: no DOM, no
// three.js. Chosen from the session ID, so one session always gets the same use. A building that stands on a street is
// more likely to be a shop; the street itself is decided by the layout, not here.
import { hashString, seededRandom } from './hash.js';

export const USES = Object.freeze(['home', 'shop', 'cafe', 'office']);
const STREET_WEIGHTS = Object.freeze([['shop', 0.5], ['cafe', 0.25], ['home', 0.15], ['office', 0.1]]);
const PLAIN_WEIGHTS = Object.freeze([['home', 0.7], ['office', 0.3]]);

function pick(weights, r) {
  let acc = 0;
  for (const [name, weight] of weights) {
    acc += weight;
    if (r < acc) return name;
  }
  return weights.at(-1)[0];
}

// The use of a building. street: true when the building stands on a street (see objects/street.js).
export function useFor(id, street) {
  const r = seededRandom(hashString(`${id}:use`))();
  return pick(street ? STREET_WEIGHTS : PLAIN_WEIGHTS, r);
}

// Whether a use has a shopfront. Only these uses carry a shop name.
export const hasShopfront = (use) => use === 'shop' || use === 'cafe';

// The shop name of a session: one of its keywords, chosen by a hash of its ID. null for a use with no shopfront, or
// when the session has no keywords.
export function shopNameFor(id, use, keywords = []) {
  if (!hasShopfront(use) || keywords.length === 0) return null;
  const r = seededRandom(hashString(`${id}:name`))();
  return keywords[Math.floor(r * keywords.length)];
}
