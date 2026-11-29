import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { dataPlugin } from './src/client/data/dev-plugin.js';

const here = dirname(fileURLToPath(import.meta.url));

// VIS_DATA names a folder under data/ that holds summaries/ and mapping.json. The default is data/ itself.
// Example: VIS_DATA=synthetic/world npm run dev
const dataDir = resolve(here, 'data', process.env.VIS_DATA ?? '');

export default defineConfig({
  root: resolve(here, 'src/client'),
  plugins: [dataPlugin(dataDir)],
});
