import {PlanningService} from './planning.service.mjs';
import {ApplicationAnalysisService} from './application-analysis.service.mjs';
import { randomUUID } from 'node:crypto';
import { SandboxModel, SANDBOX_ID } from '../models/sandbox.model.mjs';
import { SandboxRuntimeService } from './sandbox-runtime.service.mjs';
import {KnowledgeService} from './knowledge.service.mjs';
import {DiscoveryService} from './discovery.service.mjs';
import { prepareArchive, validateIdentity, contentFingerprint, PackageError, SerialMutations } from '../../shared/archive.mjs';

const nameKey = name => name.trim().normalize('NFC').toLowerCase();

// Business rules live here, independent of Express and HTTP requests.
export class SandboxService {
  constructor(directory) {
    this.model = new SandboxModel(directory);
    this.runtime = new SandboxRuntimeService(this.model);
    this.discovery = new DiscoveryService(this.model,this.runtime);
    this.analysis = new ApplicationAnalysisService(this.model,this.runtime,this.discovery);
    this.knowledge = new KnowledgeService(this.model,this.runtime,this.discovery,this.analysis);
    this.planning = new PlanningService(this.model,this.runtime,this.knowledge);
    // Operations run in order: no simultaneous duplicates or half-deleted reads.
    this.operations = new SerialMutations();
  }

  async init() { await this.model.init(); }

  start(id, options) {
    return this.runtime.start(id, options);
  }

  stop(id) {
    return this.runtime.stop(id);
  }

  runtimeStatus(id) {
    return this.runtime.status(id);
  }

  reset(id) { return this.runtime.reset(id); }
  logs(id) { return this.runtime.logs(id); }
  verify(id) { return this.runtime.verify(id); }

  async listRecords() {
    const records = await this.model.findAll();
    const fingerprints = new Map();
    await Promise.all(records.map(async record => {
      if (record.status === 'invalid') return;
      try {
        const live = await this.runtime.status(record.id);
        record.runtimeStatus = live.runtimeStatus;
        record.containers = live.containers || [];
      } catch {
        // Fallback to existing metadata if docker status query fails
      }
    }));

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

  stage(input, {mode = 'standalone'} = {}) {
    return this.operations.run(async () => {
      const identity = validateIdentity(input);
      const prepared = await prepareArchive(input.archiveBytes, identity.environment, input.acknowledgedSecrets);
      const records = await this.listRecords();
      const duplicate = records.find(record => record.fingerprint === prepared.fingerprint && record.environment === identity.environment && ((record.deploymentMode || 'standalone') === mode || mode === 'fixed-baseline' && !record.deploymentMode));
      if (duplicate) return {sandbox: duplicate, alreadyStaged: true};
      const previous = records.find(record => record.fingerprint === prepared.fingerprint && record.environment === identity.environment && (record.deploymentMode || 'standalone') !== mode);
      if (mode === 'fixed-industrial' && previous && records.some(record=>nameKey(record.name)===nameKey(identity.name))) {
        const base=identity.name.slice(0,60);
        identity.name=base+' (fixed pipeline)';
        let version=2;
        while(records.some(record=>nameKey(record.name)===nameKey(identity.name))) identity.name=base+` (fixed pipeline ${version++})`;
      }
      if (records.some(record => nameKey(record.name) === nameKey(identity.name))) {
        throw new PackageError(`A sandbox named "${identity.name}" already contains different files. Use a new name for this version.`, 409, 'NAME_CONFLICT');
      }
      const sandbox = {
        id: randomUUID(), ...identity, deploymentMode:mode,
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
      return this.runtime.remove(id, () => this.model.deleteById(id));
    });
  }
}
