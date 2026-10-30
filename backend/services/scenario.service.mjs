import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFile, readdir} from 'node:fs/promises';
import JSZip from 'jszip';
import {PackageError} from '../../shared/archive.mjs';

const root = fileURLToPath(new URL('../../samples/', import.meta.url));
const legacyScenario={id:'oil-gas-pipeline',name:'FUXA pipeline demo',environment:'ics'};
export const scenarios = [{id:'petroleum-tank',name:'FUXA petroleum terminal (study v2)',description:'Buncefield-derived tank parameters, native FUXA and separate inventory process',environment:'ics'}];

export async function stageScenario(id, service) {
  const scenario = scenarios.find(item => item.id === id) || (id==='oil-gas-pipeline'?legacyScenario:null);
  if (!scenario) throw new PackageError('Unknown built-in scenario.', 404, 'NOT_FOUND');
  const directory = path.join(root,id==='petroleum-tank'?'uploaded-fuxa-tank':'uploaded-fuxa');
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
