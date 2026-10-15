import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile, readdir, rename, rm, lstat } from 'node:fs/promises';
import { prepareArchive, validateIdentity, SerialMutations } from '../../../shared/archive.mjs';
import { MAX_METADATA_BYTES } from '../../../shared/package.js';
export { archiveBuffer, checkArchive } from '../../../shared/archive.mjs';

const ID_PATTERN = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const normalizedName = name => name.trim().normalize('NFC').toLowerCase();

export class ApplicationStore {
  constructor(directory) { this.directory = path.resolve(directory); this.mutations = new SerialMutations(); }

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
      const filename = path.join(this.location(entry.name), 'metadata.json');
      const info = await lstat(filename);
      if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_METADATA_BYTES) throw new Error('An application record could not be read.');
      const metadata = JSON.parse(await readFile(filename, 'utf8'));
      if (metadata.id !== entry.name || typeof metadata.name !== 'string' || !Array.isArray(metadata.entries)) throw new Error('An application record could not be read.');
      results.push(metadata);
    }
    return results.sort((a, b) => b.createdAt - a.createdAt);
  }

  save(input) {
    return this.mutations.run(async () => {
      const identity = validateIdentity(input);
      const existing = await this.list();
      const sameName = existing.find(record => normalizedName(record.name) === normalizedName(identity.name));
      if (sameName) throw new Error(`An application named "${sameName.name}" is already saved in your workspace. Open that application or choose a unique name.`);
      const prepared = await prepareArchive(input.archiveBytes, identity.environment, input.acknowledgedSecrets);
      for (const record of existing) {
        if (record.environment !== identity.environment) continue;
        const fingerprint = record.fingerprint || (await prepareArchive(await readFile(await this.archivePath(record.id)), record.environment, true)).fingerprint;
        if (fingerprint === prepared.fingerprint) throw new Error(`These files are already saved as "${record.name}". Open the existing application instead.`);
      }
      const id = randomUUID();
      const filename = String(input.filename || 'application.zip').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(0, 180).replace(/\.zip$/i, '') + '.zip';
      const record = {id, ...identity, filename, size: prepared.buffer.length, entries: prepared.entries, fingerprint: prepared.fingerprint, acknowledgedSecrets: input.acknowledgedSecrets === true, createdAt: Date.now(), status: 'saved'};
      const pending = path.join(this.directory, '.incoming-' + id);
      await mkdir(pending);
      try {
        await writeFile(path.join(pending, 'package.zip'), prepared.buffer, {flag: 'wx'});
        await writeFile(path.join(pending, 'metadata.json'), JSON.stringify(record, null, 2), {flag: 'wx'});
        let renamed = false;
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            await rename(pending, this.location(id));
            renamed = true;
            break;
          } catch (err) {
            if ((err.code === 'EPERM' || err.code === 'EBUSY') && attempt < 4) {
              await new Promise(r => setTimeout(r, 40 * (attempt + 1)));
            } else {
              throw err;
            }
          }
        }
        return record;
      } catch (error) {
        if (path.dirname(pending) === this.directory) await rm(pending, {recursive: true, force: true});
        throw error;
      }
    });
  }

  async archivePath(id) {
    const directory = this.location(id);
    if ((await lstat(directory)).isSymbolicLink()) throw new Error('Symbolic links are not supported in the application library.');
    const archive = path.join(directory, 'package.zip');
    const info = await lstat(archive);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error('The saved archive is unavailable.');
    return archive;
  }

  remove(id) {
    return this.mutations.run(async () => {
      const directory = this.location(id);
      if ((await lstat(directory)).isSymbolicLink()) throw new Error('Symbolic links are not supported in the application library.');
      await rm(directory, {recursive: true});
      return {removed: true};
    });
  }
}
