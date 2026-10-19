import path from 'node:path';
import { mkdir, readdir, readFile, writeFile, lstat, rename, rm } from 'node:fs/promises';
import { normalizeEntries, MAX_BYTES, MAX_METADATA_BYTES } from '../../shared/package.js';
import { PackageError } from '../../shared/archive.mjs';

export const SANDBOX_ID = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;

// This prototype uses folders and JSON instead of database documents.
export class SandboxModel {
  constructor(directory) { this.directory = path.resolve(directory); }
  async init() { await mkdir(this.directory, {recursive: true}); }

  location(id) {
    if (typeof id !== 'string' || !SANDBOX_ID.test(id)) throw new PackageError('Invalid sandbox identifier.');
    const directory = path.resolve(this.directory, id);
    if (path.dirname(directory) !== this.directory) throw new PackageError('Invalid sandbox location.');
    return directory;
  }

  async findById(id) {
    const directory = this.location(id);
    const info = await lstat(directory).catch(error => {
      if (error.code === 'ENOENT') throw new PackageError('This sandbox was not found.', 404, 'NOT_FOUND');
      throw error;
    });
    if (!info.isDirectory() || info.isSymbolicLink()) throw new PackageError('Unsupported sandbox directory.');
    const metadataPath = path.join(directory, 'sandbox-metadata.json');
    const metadataInfo = await lstat(metadataPath);
    if (!metadataInfo.isFile() || metadataInfo.isSymbolicLink() || metadataInfo.size > MAX_METADATA_BYTES) throw new PackageError('This sandbox record is unreadable.');
    const metadata = JSON.parse(await readFile(metadataPath, 'utf8'));
    if (metadata.id !== id || typeof metadata.name !== 'string' || !Array.isArray(metadata.files) || metadata.files.length > 3000) throw new PackageError('This sandbox record is invalid.');
    return {
      ...metadata,
      status: metadata.status || 'staged',
      runtimeStatus: metadata.runtimeStatus || 'not_provisioned'
    };
  }

  async updateMetadata(id, updates) {
    const directory = this.location(id);
    const metadataPath = path.join(directory, 'sandbox-metadata.json');
    const existing = await this.findById(id);
    const updated = { ...existing, ...updates };
    const temporary = metadataPath + '.' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.tmp';
    await writeFile(temporary, JSON.stringify(updated, null, 2), {flag: 'wx'});
    await rename(temporary, metadataPath);
    return updated;
  }

  async findAll() {
    await this.init();
    const records = [];
    for (const entry of await readdir(this.directory, {withFileTypes: true})) {
      if (!SANDBOX_ID.test(entry.name)) continue;
      try { records.push(await this.findById(entry.name)); }
      catch { records.push({id: entry.name, name: 'Unreadable sandbox', environment: 'unknown', status: 'invalid', runtimeStatus: 'unknown', files: [], extractedFilesCount: 0}); }
    }
    return records.sort((a, b) => (b.stagedAt || 0) - (a.stagedAt || 0));
  }

  // Older records lack hashes. Read their files so the service can hash them.
  async readContents(record) {
    const contents = new Map();
    const entries = normalizeEntries(record.files.map(filename => ({path: filename})));
    const directory = this.location(record.id);
    let total = 0;
    for (let i = 0; i < entries.length; i++) {
      let target = directory;
      for (const segment of record.files[i].split('/')) {
        target = path.join(target, segment);
        if ((await lstat(target)).isSymbolicLink()) throw new PackageError('Unsupported symbolic link.');
      }
      const info = await lstat(target);
      if (!info.isFile() || (total += info.size) > MAX_BYTES) throw new PackageError('Unsupported package contents.');
      const content = await readFile(target);
      if (content.length !== info.size) throw new PackageError('The package changed while reading it.');
      contents.set(entries[i].path, content);
    }
    return contents;
  }

  async create(sandbox, contents) {
    await this.init();
    const directory = this.location(sandbox.id);
    const pending = path.join(this.directory, '.incoming-' + sandbox.id);
    await mkdir(pending);
    try {
      for (const [filename, content] of contents) {
        const target = path.resolve(pending, filename);
        if (!target.startsWith(pending + path.sep)) throw new PackageError('Unsafe extraction path.');
        await mkdir(path.dirname(target), {recursive: true});
        await writeFile(target, content, {flag: 'wx'});
      }
      await writeFile(path.join(pending, 'sandbox-metadata.json'), JSON.stringify(sandbox, null, 2), {flag: 'wx'});
      // Publish only after every file has been written successfully.
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          await rename(pending, directory);
          break;
        } catch (err) {
          if ((err.code === 'EPERM' || err.code === 'EBUSY') && attempt < 4) {
            await new Promise(r => setTimeout(r, 40 * (attempt + 1)));
          } else {
            throw err;
          }
        }
      }
      return sandbox;
    } catch (error) {
      if (path.dirname(pending) === this.directory) await rm(pending, {recursive: true, force: true});
      throw error;
    }
  }

  async deleteById(id) {
    await this.findById(id);
    await rm(this.location(id), {recursive: true});
  }
}
