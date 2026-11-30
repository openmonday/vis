// Builds the town templates in src/client/towns/ from OpenStreetMap, as listed in scripts/towns/towns.json.
// Developer tooling: run it by hand. See scripts/towns/README.md.
//
//   node scripts/towns/build.mjs [name ...] [--fetch] [--check]
//
// For each town: fetch the map (pocket-city fetch_osm.py; only when the work directory has none, or with --fetch),
// clean it (clean-osm.mjs), fix the square (plot.py --slide 0), make the scene (prep.py), convert it to world units
// (from-scene.mjs) into src/client/towns/<name>.json, and print its counts and draw a top-view preview. With --check
// the template is written to the work directory only. A pocket-city example town is converted from its scene as it is.
//
// The pocket-city scripts are not part of this repository: POCKET_CITY must point at a checkout of the skill, and
// PYTHON at a Python with shapely (default: python3). Work files go to data/towns-work (local, not committed).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, '../..');
if (!process.env.POCKET_CITY) throw new Error('set POCKET_CITY to a checkout of the pocket-city skill');
const POCKET = resolve(process.env.POCKET_CITY);
const PYTHON = process.env.PYTHON ?? 'python3';
const WORK = resolve(root, process.env.TOWNS_WORK ?? 'data/towns-work');

const args = process.argv.slice(2);
const fetchAgain = args.includes('--fetch');
const check = args.includes('--check');
const { towns } = JSON.parse(readFileSync(join(here, 'towns.json'), 'utf8'));
const names = args.filter((a) => !a.startsWith('--'));
for (const name of names) if (!towns[name]) throw new Error(`no town "${name}" in towns.json`);

const run = (cmd, argv) => execFileSync(cmd, argv, { cwd: root, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
const py = (script, argv) => run(PYTHON, [join(POCKET, 'scripts', script), ...argv]);
const node = (script, argv) => run(process.execPath, [join(here, script), ...argv]);

for (const name of names.length ? names : Object.keys(towns)) {
  const town = towns[name];
  const dir = join(WORK, name);
  mkdirSync(dir, { recursive: true });
  let scene = join(dir, 'scene.json');
  if (town.example) {
    scene = join(POCKET, 'assets/examples', town.example, 'scene.json');
  } else {
    const osm = join(dir, 'osm.json'), clean = join(dir, 'clean.json'), plot = join(dir, 'plot.json');
    const { fetch: f, plot: p } = town;
    if (fetchAgain || !existsSync(osm)) {
      console.log(py('fetch_osm.py', ['--lat', f.lat, '--lon', f.lon, '--size', f.size, '--out', osm].map(String)));
    }
    console.log(node('clean-osm.mjs', [osm, clean]));
    py('plot.py', ['--osm', clean, '--lat', p.lat, '--lon', p.lon, '--rotate', p.rotate, '--size', p.size, '--slide', 0, '--out', plot].map(String));
    console.log(py('prep.py', ['--osm', clean, '--plot', plot, '--drive', town.drive, ...town.prep, '--out', scene]).split('\n').filter((l) => l.startsWith('Scene')).join('\n'));
  }
  const out = check ? join(dir, 'town.json') : join(root, 'src/client/towns', `${name}.json`);
  node('from-scene.mjs', [scene, out, name, String(town.boatGap ?? 0)]);
  console.log(node('counts.mjs', [out]));
  node('preview.mjs', [out, join(dir, 'town-preview.svg')]);
}
