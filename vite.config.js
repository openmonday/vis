import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { dataPlugin } from './scripts/vite-data-plugin.js';

const here = dirname(fileURLToPath(import.meta.url));

// VIS_DATA names a folder under data/ that holds summaries/ and mapping.json. The default is data/ itself.
// Example: VIS_DATA=synthetic/world npm run dev
const dataDir = resolve(here, 'data', process.env.VIS_DATA ?? '');

export default defineConfig({
  root: resolve(here, 'src/client'),
  // Built to the project root, not inside src/: the page is the output, the source stays clean.
  build: { outDir: resolve(here, 'dist'), emptyOutDir: true },
  plugins: [dataPlugin(dataDir)],
});
