// The town templates the world can be laid out on (scripts/towns/from-scene.mjs makes them). Map data © OpenStreetMap
// contributors, ODbL; see NOTICE.md. Each is loaded only when it is asked for.
export const TOWNS = Object.freeze({
  portofino: () => import('./portofino.json').then((m) => m.default),
  gion: () => import('./gion.json').then((m) => m.default),
  hallstatt: () => import('./hallstatt.json').then((m) => m.default),
  vernazza: () => import('./vernazza.json').then((m) => m.default),
  colmar: () => import('./colmar.json').then((m) => m.default),
  bibury: () => import('./bibury.json').then((m) => m.default),
  annecy: () => import('./annecy.json').then((m) => m.default),
});
// Every town the world may be laid out on by default; layers/base/town/choose.js picks the window that fits best.
export const PREFERENCE = Object.freeze(['portofino', 'gion', 'hallstatt', 'vernazza', 'colmar', 'annecy']);
// Bibury is only on request (?town=bibury): its 18 buildings leave most of the plate empty.

// The towns named by the page's address: ?town=gion for one, ?town=none for the city plan, and by default every town
// in order of preference.
export async function loadTown(search = '') {
  const name = new URLSearchParams(search).get('town');
  if (name === 'none') return null;
  if (name && TOWNS[name]) return TOWNS[name]();
  return Promise.all(PREFERENCE.map((key) => TOWNS[key]()));
}
