import { mkdir, readFile, rename, rmdir } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { addThemeTypes } from '../mapping.js';
import { checkDraft } from './validate.js';

// Moves a valid draft from staging to summaries/<id>/. The directory is renamed, so the
// summary appears all at once. Refuses an invalid draft or an id that already has a summary.
// A valid draft's theme gets an Object type in the mapping file before the rename, if it has none.
// A mapping entry left behind by a failed rename is harmless: an unused type is not an error.
export async function promoteDraft(draftDir, session, { summariesDir, mappingPath }) {
  const problems = await checkDraft(draftDir, session, { summariesDir });
  if (problems.length > 0) return { promoted: false, problems };
  const { theme } = JSON.parse(await readFile(join(draftDir, 'summary.json'), 'utf8'));
  await addThemeTypes(mappingPath, [theme]);

  const id = basename(draftDir);
  const target = join(summariesDir, id);
  await mkdir(summariesDir, { recursive: true });
  // mkdir fails if the target exists, which closes the gap between the check and the rename.
  try {
    await mkdir(target);
  } catch (err) {
    if (err.code === 'EEXIST') {
      return { promoted: false, problems: [{ field: 'id', problem: `a summary for "${id}" already exists` }] };
    }
    throw err;
  }
  try {
    await rename(draftDir, target);
  } catch (err) {
    await rmdir(target); // remove the empty placeholder so a retry can run
    throw err;
  }
  return { promoted: true, problems: [] };
}
