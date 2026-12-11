// Opens one local browser tab per town, using the existing synthetic data for that town.
import { access, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { TOWNS } from '../../src/client/towns/index.js';
import { dataPlugin } from '../vite-data-plugin.js';

const root = fileURLToPath(new URL('../../', import.meta.url));
const demos = Object.keys(TOWNS).map((town) => {
  const path = `data/synthetic/${town}`;
  return { town, path, dir: join(root, path) };
});

async function hasDemo(dir) {
  try {
    await access(join(dir, 'mapping.json'));
    const entries = await readdir(join(dir, 'summaries'), { withFileTypes: true });
    return entries.some((entry) => entry.isDirectory());
  } catch (err) {
    if (err.code === 'ENOENT' || err.code === 'ENOTDIR') return false;
    throw err;
  }
}

const missing = (await Promise.all(demos.map(async ({ path, dir }) => (await hasDemo(dir) ? null : path)))).filter(Boolean);
if (missing.length) {
  throw new Error(`Missing local demo datasets (each needs mapping.json and a nonempty summaries/):\n  ${missing.join('\n  ')}`);
}

// Each server reads a different data directory. Use free local ports and keep all servers in this process.
const servers = [];
try {
  for (const { town, dir } of demos) {
    const page = `/?town=${encodeURIComponent(town)}`;
    const server = await createServer({
      configFile: false,
      root: join(root, 'src/client'),
      cacheDir: join(root, 'node_modules/.vite-town-demos', town),
      plugins: [dataPlugin(dir)],
      server: { host: '127.0.0.1', port: 0, open: page },
    });
    servers.push(server);
    await server.listen();
    console.log(`${town}: ${new URL(page, server.resolvedUrls.local[0])}`);
  }
  console.log('Press Ctrl+C to stop all demo servers.');
} catch (err) {
  await Promise.allSettled(servers.map((server) => server.close()));
  throw err;
}
