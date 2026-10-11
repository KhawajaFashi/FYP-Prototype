import { randomUUID } from 'node:crypto';
import { SandboxModel, SANDBOX_ID } from '../models/sandbox.model.mjs';
import { prepareArchive, validateIdentity, contentFingerprint, PackageError, SerialMutations } from '../../shared/archive.mjs';

const nameKey = name => name.trim().normalize('NFC').toLowerCase();

// Business rules live here, independent of Express and HTTP requests.
export class SandboxService {
  constructor(directory) {
    this.model = new SandboxModel(directory);
    // Operations run in order: no simultaneous duplicates or half-deleted reads.
    this.operations = new SerialMutations();
  }

  async init() { await this.model.init(); }

  async listRecords() {
    const records = await this.model.findAll();
    const fingerprints = new Map();
    for (const record of records) {
      if (record.status === 'invalid') continue;
      if (!record.fingerprint) {
        try { record.fingerprint = contentFingerprint(await this.model.readContents(record), record.environment); }
        catch { record.fingerprint = null; }
      }
      if (record.fingerprint && fingerprints.has(record.fingerprint)) record.duplicateOf = fingerprints.get(record.fingerprint);
      else if (record.fingerprint) fingerprints.set(record.fingerprint, record.id);
    }
    return records;
  }

  list() { return this.operations.run(() => this.listRecords()); }

  stage(input) {
    return this.operations.run(async () => {
      const identity = validateIdentity(input);
      const prepared = await prepareArchive(input.archiveBytes, identity.environment, input.acknowledgedSecrets);
      const records = await this.listRecords();
      const duplicate = records.find(record => record.fingerprint === prepared.fingerprint && record.environment === identity.environment);
      if (duplicate) return {sandbox: duplicate, alreadyStaged: true};
      if (records.some(record => nameKey(record.name) === nameKey(identity.name))) {
        throw new PackageError(`A sandbox named "${identity.name}" already contains different files. Use a new name for this version.`, 409, 'NAME_CONFLICT');
      }
      const sandbox = {
        id: randomUUID(), ...identity,
        applicationId: typeof input.applicationId === 'string' && SANDBOX_ID.test(input.applicationId) ? input.applicationId : null,
        fingerprint: prepared.fingerprint, status: 'staged', runtimeStatus: 'not_provisioned',
        extractedFilesCount: prepared.entries.length,
        files: prepared.entries.map(entry => entry.path), stagedAt: Date.now()
      };
      await this.model.create(sandbox, prepared.contents);
      return {sandbox, alreadyStaged: false};
    });
  }

  remove(id) {
    return this.operations.run(async () => {
      await this.model.deleteById(id);
      return {removed: id};
    });
  }
}
