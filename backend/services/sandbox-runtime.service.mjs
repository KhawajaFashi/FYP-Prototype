import { spawn } from 'node:child_process';
import path from 'node:path';
import { lstat } from 'node:fs/promises';
import { PackageError } from '../../shared/archive.mjs';

const COMPOSE_NAMES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

function runCommand(command, args, cwd, timeoutMs = 120000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd, shell: false });
    let stdout = '';
    let stderr = '';
    let timedOut = false;

    const timer = setTimeout(() => {
      timedOut = true;
      child.kill('SIGKILL');
      reject(new Error(`${command} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout?.on('data', chunk => { stdout += chunk.toString(); });
    child.stderr?.on('data', chunk => { stderr += chunk.toString(); });
    child.on('error', err => {
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', code => {
      clearTimeout(timer);
      if (timedOut) return;
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr.trim() || stdout.trim() || `${command} failed with exit code ${code}`));
    });
  });
}

function parseContainers(stdout) {
  if (!stdout || !stdout.trim()) return [];
  try {
    const parsed = JSON.parse(stdout.trim());
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return stdout.trim().split('\n')
      .map(line => { try { return JSON.parse(line.trim()); } catch { return null; } })
      .filter(Boolean);
  }
}

export class SandboxRuntimeService {
  constructor(model) {
    this.model = model;
    this.startingOperations = new Map();
    this.stoppingOperations = new Map();
  }

  async findComposeFile(sandboxDir) {
    for (const name of COMPOSE_NAMES) {
      const fullPath = path.join(sandboxDir, name);
      const exists = await lstat(fullPath).then(s => s.isFile()).catch(() => false);
      if (exists) return name;
    }
    return null;
  }

  projectName(sandboxId) {
    return `crucible_sb_${sandboxId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 12).toLowerCase()}`;
  }

  async start(id, { headless = true } = {}) {
    if (this.startingOperations.has(id)) {
      return this.startingOperations.get(id);
    }

    const opPromise = (async () => {
      await this.model.findById(id);
      const directory = this.model.location(id);
      const composeFile = await this.findComposeFile(directory);

      if (!composeFile) {
        throw new PackageError('No Docker Compose manifest found in this sandbox. Add compose.yaml or docker-compose.yml.', 400, 'NO_COMPOSE_MANIFEST');
      }

      const project = this.projectName(id);
      await this.model.updateMetadata(id, { runtimeStatus: 'provisioning', runtimeError: null, startedAt: Date.now() });

      try {
        // In all server executions, run compose detached (-d) so node is never blocked by streaming logs
        const args = ['compose', '-p', project, '-f', composeFile, 'up', '--build', '--remove-orphans', '-d'];

        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            await runCommand('docker', args, directory, 180000);
            break;
          } catch (err) {
            const conflictMatch = err.message.match(/The container name "(?:\/)?([^"]+)" is already in use by container "([a-f0-9]+)"/i);
            if (conflictMatch && attempt < 4) {
              const conflictingId = conflictMatch[2];
              await runCommand('docker', ['rm', '-f', conflictingId], directory, 10000).catch(() => {});
              continue;
            }
            throw err;
          }
        }

        // Brief delay to let containers enter running/healthy state
        await new Promise(r => setTimeout(r, 600));
        const statusResult = await this.queryDockerContainers(directory, composeFile, project);

        const metadataUpdates = {
          runtimeStatus: 'running',
          headless: Boolean(headless),
          startedAt: Date.now(),
          containers: statusResult.containers,
          runtimeError: null
        };

        await this.model.updateMetadata(id, metadataUpdates);
        return {
          success: true,
          sandboxId: id,
          ...metadataUpdates
        };
      } catch (error) {
        await this.model.updateMetadata(id, {
          runtimeStatus: 'failed',
          runtimeError: error.message
        });
        throw new PackageError(`Sandbox runtime failed to start: ${error.message}`, 500, 'RUNTIME_START_FAILED');
      }
    })();

    this.startingOperations.set(id, opPromise);
    try {
      return await opPromise;
    } finally {
      this.startingOperations.delete(id);
    }
  }

  async stop(id) {
    if (this.stoppingOperations.has(id)) {
      return this.stoppingOperations.get(id);
    }

    const opPromise = (async () => {
      await this.model.findById(id);
      const directory = this.model.location(id);
      const composeFile = await this.findComposeFile(directory);

      if (!composeFile) {
        await this.model.updateMetadata(id, { runtimeStatus: 'stopped', containers: [] });
        return { success: true, sandboxId: id, runtimeStatus: 'stopped', containers: [] };
      }

      const project = this.projectName(id);
      try {
        await runCommand('docker', ['compose', '-p', project, '-f', composeFile, 'down'], directory, 30000);
      } catch (err) {
        console.warn(`Docker compose down notice for ${id}:`, err.message);
      }

      const metadataUpdates = {
        runtimeStatus: 'stopped',
        containers: [],
        stoppedAt: Date.now()
      };
      await this.model.updateMetadata(id, metadataUpdates);

      return {
        success: true,
        sandboxId: id,
        ...metadataUpdates
      };
    })();

    this.stoppingOperations.set(id, opPromise);
    try {
      return await opPromise;
    } finally {
      this.stoppingOperations.delete(id);
    }
  }

  async queryDockerContainers(directory, composeFile, project) {
    try {
      const { stdout } = await runCommand('docker', ['compose', '-p', project, '-f', composeFile, 'ps', '--format', 'json'], directory, 8000);
      const rawContainers = parseContainers(stdout);
      const containers = rawContainers.map(c => ({
        name: c.Name || c.name || c.Service || 'container',
        service: c.Service || c.service || '',
        state: c.State || c.state || (c.Status?.toLowerCase().includes('up') ? 'running' : 'stopped'),
        status: c.Status || c.status || '',
        publishers: c.Publishers || c.publishers || c.Ports || ''
      }));
      return { containers };
    } catch {
      return { containers: [] };
    }
  }

  async status(id) {
    const record = await this.model.findById(id);

    // If currently starting in-process, report provisioning without clobbering
    if (this.startingOperations.has(id)) {
      return {
        sandboxId: id,
        runtimeStatus: 'provisioning',
        containers: record.containers || []
      };
    }

    // If currently stopping in-process, report stopping
    if (this.stoppingOperations.has(id)) {
      return {
        sandboxId: id,
        runtimeStatus: 'stopping',
        containers: record.containers || []
      };
    }

    const directory = this.model.location(id);
    const composeFile = await this.findComposeFile(directory);

    if (!composeFile) {
      return {
        sandboxId: id,
        runtimeStatus: record.runtimeStatus || 'not_provisioned',
        containers: []
      };
    }

    const project = this.projectName(id);
    const { containers } = await this.queryDockerContainers(directory, composeFile, project);
    const isRunning = containers.some(c => c.state?.toLowerCase().includes('running') || c.status?.toLowerCase().includes('up'));

    let runtimeStatus = 'not_provisioned';
    if (isRunning) {
      runtimeStatus = 'running';
    } else if (record.runtimeStatus === 'failed') {
      runtimeStatus = 'failed';
    } else if (containers.length > 0 || record.startedAt || record.stoppedAt || record.runtimeStatus === 'stopped' || record.runtimeStatus === 'provisioning') {
      runtimeStatus = 'stopped';
    } else {
      runtimeStatus = 'not_provisioned';
    }

    await this.model.updateMetadata(id, { runtimeStatus, containers });
    return {
      sandboxId: id,
      runtimeStatus,
      containers
    };
  }
}

