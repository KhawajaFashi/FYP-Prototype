import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, rename, rm, lstat } from 'node:fs/promises';
import JSZip from 'jszip';
import { MAX_BYTES, MAX_FILES, normalizeEntries, inspectPackage } from '../../src/package.js';

const ID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

export function archiveBuffer(bytes) {
  let buffer;
  if (bytes instanceof ArrayBuffer) buffer = Buffer.from(bytes);
  else if (ArrayBuffer.isView(bytes)) buffer = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  else throw new Error('The package must contain archive bytes.');
  if (!buffer.length || buffer.length > MAX_BYTES) throw new Error('The archive must be nonempty and at most 100 MB.');
  return buffer;
}

export async function checkArchive(buffer, environment, acknowledgedSecrets) {
  let zip;
  try { zip = await JSZip.loadAsync(buffer); } catch { throw new Error('Choose a valid, unencrypted ZIP archive.'); }
  const files = Object.values(zip.files).filter(file => !file.dir);
  if (!files.length || files.length > MAX_FILES) throw new Error('The package must contain between 1 and 3,000 files.');
  const entries = normalizeEntries(files.map(file => ({path: file.unsafeOriginalName || file.name, size: file._data?.uncompressedSize || 0, source: file})));
  if (entries.some(entry => (Number(entry.source.unixPermissions) & 0o170000) === 0o120000)) throw new Error('Symbolic links are not supported.');
  if (entries.reduce((sum, entry) => sum + entry.size, 0) > MAX_BYTES) throw new Error('The unpacked package exceeds 100 MB.');
  const report = inspectPackage(entries, environment);
  if (!report.valid) throw new Error('Required package files are missing: ' + report.checks.filter(check => check.required && !check.ok).map(check => check.label).join(', '));
  if (report.secretPaths.length && acknowledgedSecrets !== true) throw new Error('Review the sensitive-file warning before saving this package.');
  for (const entry of entries.filter(entry => /^(compose|docker-compose|topology|scenario)\.ya?ml$/.test(entry.path))) {
    if (!entry.size || entry.size > 1024 * 1024) throw new Error(`${entry.path} must be nonempty and smaller than 1 MB.`);
    const text = await entry.source.async('string');
    if (!text.trim() || text.includes('\0')) throw new Error(`${entry.path} must contain readable configuration text.`);
  }
  return entries.map(({path, size}) => ({path, size}));
}

export class ApplicationStore {
  constructor(directory) { this.directory = path.resolve(directory); }

  location(id) {
    if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('Invalid application identifier.');
    const target = path.resolve(this.directory, id);
    if (path.dirname(target) !== this.directory) throw new Error('Invalid application location.');
    return target;
  }

  async init() { await mkdir(this.directory, {recursive: true}); }

  async list() {
    await this.init();
    const results = [];
    for (const entry of await readdir(this.directory, {withFileTypes: true})) {
      if (!ID_PATTERN.test(entry.name)) continue;
      if (!entry.isDirectory() || entry.isSymbolicLink()) throw new Error('The application library contains an unsupported entry.');
      const metadata = JSON.parse(await readFile(path.join(this.location(entry.name), 'metadata.json'), 'utf8'));
      if (metadata.id !== entry.name || typeof metadata.name !== 'string' || !Array.isArray(metadata.entries)) throw new Error('An application record could not be read.');
      results.push(metadata);
    }
    return results.sort((a, b) => b.createdAt - a.createdAt);
  }

  async save(input) {
    if (!input || typeof input.name !== 'string' || !input.name.trim() || input.name.trim().length > 80) throw new Error('Use an application name between 1 and 80 characters.');
    if (!['ics', 'web'].includes(input.environment)) throw new Error('Choose an industrial or web application environment.');
    const buffer = archiveBuffer(input.archiveBytes);
    const entries = await checkArchive(buffer, input.environment, input.acknowledgedSecrets);
    const id = randomUUID();
    const filename = String(input.filename || 'application.zip').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 180).replace(/\.zip$/i, '') + '.zip';
    const record = {id, name: input.name.trim(), environment: input.environment, filename, size: buffer.length, entries, createdAt: Date.now(), status: 'saved'};
    await this.init();
    const pending = path.join(this.directory, '.incoming-' + id);
    await mkdir(pending);
    try {
      await writeFile(path.join(pending, 'package.zip'), buffer, {flag: 'wx'});
      await writeFile(path.join(pending, 'metadata.json'), JSON.stringify(record, null, 2), {flag: 'wx'});
      await rename(pending, this.location(id));
      return record;
    } catch (error) {
      if (path.dirname(pending) === this.directory) await rm(pending, {recursive: true, force: true});
      throw error;
    }
  }

  async archivePath(id) {
    const directory = this.location(id);
    if ((await lstat(directory)).isSymbolicLink()) throw new Error('Symbolic links are not supported in the application library.');
    const archive = path.join(directory, 'package.zip');
    const info = await lstat(archive);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error('The saved archive is unavailable.');
    return archive;
  }

  async remove(id) {
    const directory = this.location(id);
    if ((await lstat(directory)).isSymbolicLink()) throw new Error('Symbolic links are not supported in the application library.');
    await rm(directory, {recursive: true});
    return {removed: true};
  }
}
