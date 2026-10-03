import path from 'node:path';
import { lstat, readdir, readFile } from 'node:fs/promises';
import { MAX_BYTES, MAX_FILES } from '../../src/package.js';

function bytes(buffer) { return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength); }

export async function readSelectedArchive(filename) {
  const info = await lstat(filename);
  if (!info.isFile() || info.isSymbolicLink() || !filename.toLowerCase().endsWith('.zip')) throw new Error('Choose a ZIP file, not a symbolic link.');
  if (!info.size || info.size > MAX_BYTES) throw new Error('Choose a nonempty archive smaller than 100 MB.');
  const content = await readFile(filename);
  if (content.length > MAX_BYTES) throw new Error('The archive exceeds 100 MB.');
  return {filename: path.basename(filename), archiveBytes: bytes(content)};
}

export async function readSelectedFolder(folder) {
  const root = path.resolve(folder);
  const info = await lstat(root);
  if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Choose a project folder, not a symbolic link.');
  const files = [];
  let size = 0;
  async function walk(directory) {
    for (const entry of await readdir(directory, {withFileTypes: true})) {
      const filename = path.join(directory, entry.name);
      if (entry.isSymbolicLink()) throw new Error('The selected folder contains a symbolic link. Include the actual files instead.');
      if (entry.isDirectory()) { await walk(filename); continue; }
      if (!entry.isFile()) throw new Error('The selected folder contains an unsupported file.');
      if (files.length >= MAX_FILES) throw new Error('The folder exceeds 3,000 files. Remove dependencies and build outputs.');
      const fileInfo = await lstat(filename);
      size += fileInfo.size;
      if (size > MAX_BYTES) throw new Error('The folder exceeds 100 MB. Remove dependencies and build outputs.');
      const content = await readFile(filename);
      if (content.length !== fileInfo.size) throw new Error('A file changed while the folder was being read. Try again.');
      const relative = path.relative(root, filename);
      if (relative.startsWith('..') || path.isAbsolute(relative)) throw new Error('A file is outside the selected project folder.');
      files.push({path: path.basename(root) + '/' + relative.split(path.sep).join('/'), bytes: bytes(content)});
    }
  }
  await walk(root);
  if (!files.length) throw new Error('The selected folder is empty.');
  return {filename: path.basename(root), files};
}
