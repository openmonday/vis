// Prints the counts of a town template: size, buildings (whole and cut), trees, routes, water, boats, file size.
//   node scripts/towns/counts.mjs <town.json> ...
import { readFileSync, statSync } from 'node:fs';
for (const f of process.argv.slice(2)) {
  const t = JSON.parse(readFileSync(f, 'utf8')); const b = t.buildings;
  console.log([t.name, 'half', t.half, 'side_m', Math.round(t.half*2/0.16), 'bld', b.filter(x=>!x.cut).length, 'cut', b.filter(x=>x.cut).length,
    'famous', b.filter(x=>x.famous).length, 'trees', t.trees.length, 'routes', t.routes.length, 'water', t.water.length, 'lawns', t.lawns.length,
    'boats', t.boats.length, 'KB', Math.round(statSync(f).size/1024)].join(' '));
}
