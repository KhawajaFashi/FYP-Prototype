import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile, readdir} from 'node:fs/promises';
import JSZip from 'jszip';
import {PackageError} from '../../shared/archive.mjs';

const root = fileURLToPath(new URL('../../samples/', import.meta.url));
export const scenarios = [{id: 'oil-gas-pipeline', name: 'FUXA pipeline demo', description: 'Uploaded FUXA, simulated controller and process dashboard', environment: 'ics'}];

export async function stageScenario(id, service) {
  const scenario = scenarios.find(item => item.id === id);
  if (!scenario) throw new PackageError('Unknown built-in scenario.', 404, 'NOT_FOUND');
  const directory = path.join(root, 'uploaded-fuxa');
  const zip = new JSZip();
  async function add(relative = '') {
    for (const entry of await readdir(path.join(directory, relative), {withFileTypes: true})) {
      const filename = path.posix.join(relative, entry.name);
      if (entry.isSymbolicLink()) throw new PackageError('Scenario source contains a symbolic link.');
      if (entry.isDirectory()) await add(filename);
      else zip.file(filename, await readFile(path.join(directory, filename)));
    }
  }
  await add();
  return service.stage({name: scenario.name, environment: 'ics', archiveBytes: await zip.generateAsync({type: 'nodebuffer'})}, {mode:'fixed-industrial'});
}
