// The town templates the world can be laid out on (scripts/town-from-scene.mjs makes them). Map data © OpenStreetMap
// contributors, ODbL; see NOTICE.md. Each is loaded only when it is asked for.
export const TOWNS = Object.freeze({
  portofino: () => import('./portofino.json').then((m) => m.default),
  gion: () => import('./gion.json').then((m) => m.default),
});
// In order of preference: the world takes the first that has room for all its Objects.
export const PREFERENCE = Object.freeze(['portofino', 'gion']);

// The towns named by the page's address: ?town=gion for one, ?town=none for the city plan, and by default every town
// in order of preference.
export async function loadTown(search = '') {
  const name = new URLSearchParams(search).get('town');
  if (name === 'none') return null;
  if (name && TOWNS[name]) return TOWNS[name]();
  return Promise.all(PREFERENCE.map((key) => TOWNS[key]()));
}
