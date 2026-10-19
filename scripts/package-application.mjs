import path from 'node:path';
import {readFile, readdir, writeFile, lstat} from 'node:fs/promises';
import JSZip from 'jszip';

const [directoryInput, runtime, entry = runtime === 'python' ? 'app.py' : 'server.js', output = 'application.zip'] = process.argv.slice(2);
if (!directoryInput || !['node','python'].includes(runtime)) throw new Error('Usage: node scripts/package-application.mjs DIRECTORY node|python ENTRY OUTPUT.zip');
if (!/^[a-zA-Z0-9_./-]+$/.test(entry) || entry.split('/').includes('..') || path.isAbsolute(entry)) throw new Error('Use a package-relative entry file.');
const directory = path.resolve(directoryInput), zip = new JSZip();
if (!(await lstat(path.join(directory, entry))).isFile()) throw new Error('Entry file was not found.');
let files = 0, bytes = 0;
async function add(relative = '') {
  for (const item of await readdir(path.join(directory, relative), {withFileTypes: true})) {
    if (['.git','node_modules','.venv','venv','__pycache__'].includes(item.name) || item.name.startsWith('.env') && item.name !== '.env.example') continue;
    const filename = path.posix.join(relative, item.name);
    if (item.isSymbolicLink()) throw new Error('Symbolic links are unsupported.');
    if (item.isDirectory()) await add(filename);
    else {
      const data = await readFile(path.join(directory, filename));bytes += data.length;files++;
      if (files > 2998 || bytes > 100 * 1024 * 1024) throw new Error('Package exceeds prototype limits.');
      zip.file('application/' + filename, data);
    }
  }
}
await add();
const image = runtime === 'node' ? 'node:22-alpine' : 'python:3.11-slim-bookworm';
const executable = runtime === 'node' ? 'node' : 'python';
const dependencies = runtime === 'node' && zip.file('application/package-lock.json') ? 'RUN npm ci --offline --ignore-scripts --omit=dev --cache ./npm-cache\n' : runtime === 'python' && zip.file('application/requirements.txt') ? 'RUN pip install --no-index --find-links=./wheels -r requirements.txt\n' : '';
zip.file('Dockerfile', `FROM ${image}\nWORKDIR /app\nCOPY application/ ./\n${dependencies}USER 1000:1000\nENV PORT=8080\nCMD ${JSON.stringify([executable, entry])}\n`);
zip.file('compose.yaml', JSON.stringify({services: {application: {build: '.', ports: [8080]}}}, null, 2));
await writeFile(path.resolve(output), await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE'}));
console.log('Created ' + path.resolve(output));
