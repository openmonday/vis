import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';

// A read-only Vite plugin for the dev server only (apply: 'serve'). It is not part of any build.
// It serves the session summaries and the mapping file from one data folder:
//   GET /data/summaries      -> [{ dir, text }] or [{ dir, error }], one entry per directory in summaries/
//   GET /data/mapping.json   -> the mapping file as it is on disk
// Nothing is written. The client checks the content.

const send = (res, status, type, body) => {
  res.statusCode = status;
  res.setHeader('Content-Type', type);
  res.end(body);
};

const byName = (a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

async function listSummaries(summariesDir) {
  let names;
  try {
    names = await readdir(summariesDir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return [];
    throw err;
  }
  const entries = [];
  for (const entry of names.filter((e) => e.isDirectory()).sort(byName)) {
    try {
      const text = await readFile(join(summariesDir, entry.name, 'summary.json'), 'utf8');
      entries.push({ dir: entry.name, text });
    } catch (err) {
      const error = err.code === 'ENOENT' ? 'summary.json is missing' : `summary.json cannot be read (${err.message})`;
      entries.push({ dir: entry.name, error });
    }
  }
  return entries;
}

// dataDir is the folder that holds summaries/ and mapping.json.
export function dataPlugin(dataDir) {
  return {
    name: 'vis-data',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (req.method !== 'GET') return next();
        const path = req.url?.split('?')[0];
        try {
          if (path === '/data/summaries') {
            return send(res, 200, 'application/json', JSON.stringify(await listSummaries(join(dataDir, 'summaries'))));
          }
          if (path === '/data/mapping.json') {
            try {
              return send(res, 200, 'application/json', await readFile(join(dataDir, 'mapping.json'), 'utf8'));
            } catch (err) {
              if (err.code === 'ENOENT') return send(res, 404, 'text/plain', 'mapping.json not found');
              throw err;
            }
          }
        } catch (err) {
          return send(res, 500, 'text/plain', `data folder cannot be read: ${err.message}`);
        }
        return next();
      });
    },
  };
}
