import path from 'node:path';
import {mkdir, lstat, writeFile, appendFile, readFile, readdir, rename} from 'node:fs/promises';
import {PackageError, SerialMutations} from '../../shared/archive.mjs';
import {validateCompose} from './compose-policy.mjs';
import {runDocker} from './docker-client.mjs';
import {assembleFixedEnvironment} from './fixed-environment.service.mjs';
import {decodeCommandCoils,qualifyCommandBaseline} from './verification-baseline.mjs';

const COMPOSE_NAMES = ['compose.yaml', 'compose.yml', 'docker-compose.yaml', 'docker-compose.yml'];

export function assessRuntime(containers, required, previouslyStarted = false) {
  if (!containers.length) return previouslyStarted ? 'stopped' : 'not_provisioned';
  if (containers.every(c => ['exited','dead','created'].includes(c.state))) return 'stopped';
  if (required.some(name => !containers.some(c => c.service === name))) return 'degraded';
  if (containers.some(c => c.state !== 'running' || c.health === 'unhealthy' || c.restartCount > 0 && c.health !== 'healthy')) return 'degraded';
  if (containers.some(c => c.health === 'starting')) return 'provisioning';
  // A process with no health check is not evidence of application readiness.
  if (containers.some(c => c.health !== 'healthy')) return 'unverified';
  return 'running';
}

export class SandboxRuntimeService {
  constructor(model, {docker = runDocker} = {}) {
    this.model = model;
    this.docker = docker;
    this.queues = new Map();
    this.active = new Map();
    this.runtimeRoot = model.directory + '-runtime';
  }

  projectName(id) {this.model.location(id);return `crucible_sb_${id.replaceAll('-', '')}`;}

  async recordEvent(id, event, details = {}) {
    await appendFile(path.join(this.runtimeRoot,id,'events.jsonl'), JSON.stringify({sandboxId:id,event,at:new Date().toISOString(),...details}) + '\n');
  }

  operation(id, action, task) {
    this.model.location(id);
    if (!this.queues.has(id)) this.queues.set(id, new SerialMutations());
    return this.queues.get(id).run(async () => {
      this.active.set(id, action);
      try {return await task();}
      finally {this.active.delete(id);}
    });
  }

  async prepare(id) {
    const record = await this.model.findById(id);
    if(record.deploymentMode==='fixed-baseline')throw new PackageError('This older built-in scenario contains a retired SCADA service. Add the FUXA demo again to use the single-application environment.',409,'LEGACY_SCENARIO');
    const directory = this.model.location(id);
    let file;
    for (const name of COMPOSE_NAMES) if (await lstat(path.join(directory, name)).then(s => s.isFile()).catch(() => false)) {file = name;break;}
    if (!file) throw new PackageError('No Docker Compose manifest found.', 400, 'NO_COMPOSE_MANIFEST');
    const assembled = record.deploymentMode === 'fixed-industrial' ? await assembleFixedEnvironment(directory,file) : null;
    const config = assembled ? assembled.config : await validateCompose(directory, file);
    for (const service of Object.values(config.services)) {
      if (service.build) service.build.context = path.resolve(directory, service.build.context);
      service.labels = {'io.crucible.sandbox': id, 'io.crucible.managed': 'true'};
    }
    for (const network of Object.values(config.networks)) network.labels = {'io.crucible.sandbox': id};
    for (const name of Object.keys(config.volumes)) config.volumes[name] = {labels: {'io.crucible.sandbox': id}};
    const runtimeDir = path.join(this.runtimeRoot, id);
    await mkdir(runtimeDir, {recursive: true});
    const manifest = path.join(runtimeDir, 'compose.json');
    await writeFile(manifest + '.tmp', JSON.stringify(config, null, 2));
    await rename(manifest + '.tmp', manifest);
    return {manifest, directory, required: Object.keys(config.services), application:assembled?.application || null};
  }

  async containers(id) {
    const project = this.projectName(id);
    const {stdout} = await this.docker(['ps', '-aq', '--filter', `label=com.docker.compose.project=${project}`]);
    const ids = stdout.trim().split(/\s+/).filter(Boolean);
    if (!ids.length) return [];
    const result = await this.docker(['inspect', ...ids]);
    return JSON.parse(result.stdout).map(container => {
      if (container.Config.Labels?.['io.crucible.sandbox'] !== id) throw new PackageError('Container ownership could not be verified. Existing resources were kept.', 409, 'OWNERSHIP_CONFLICT');
      return {id: container.Id, name: container.Name.replace(/^\//, ''), service: container.Config.Labels['com.docker.compose.service'], state: container.State.Status, health: container.State.Health?.Status || null, restartCount:container.RestartCount || 0, exitCode: container.State.ExitCode, publishers: container.NetworkSettings.Ports || {}};
    });
  }

  async verifyResources(id) {
    const legacyProject = `crucible_sb_${id.replaceAll('-', '').slice(0, 12)}`;
    const legacy = await this.docker(['ps', '-aq', '--filter', `label=com.docker.compose.project=${legacyProject}`]);
    if (legacy.stdout.trim()) throw new PackageError('This record has a legacy runtime without ownership labels. Migrate or remove that runtime explicitly before using the new lifecycle controls.', 409, 'LEGACY_RUNTIME');
    await this.containers(id);
    const project = this.projectName(id);
    for (const type of ['network', 'volume']) {
      const {stdout} = await this.docker([type, 'ls', '-q', '--filter', `label=com.docker.compose.project=${project}`]);
      const ids = stdout.trim().split(/\s+/).filter(Boolean);
      if (!ids.length) continue;
      const {stdout: details} = await this.docker([type, 'inspect', ...ids]);
      for (const resource of JSON.parse(details)) if (resource.Labels?.['io.crucible.sandbox'] !== id) throw new PackageError('Resource ownership could not be verified.', 409, 'OWNERSHIP_CONFLICT');
    }
  }

  async compose(id, manifest, args) {
    return this.docker(['compose', '-p', this.projectName(id), '-f', manifest, ...args], {cwd: this.model.location(id)});
  }

  async removeRetiredReferenceVolume(id) {
    const project=this.projectName(id), name=project+'_fuxa-data';
    const listed=await this.docker(['volume','ls','-q','--filter',`label=com.docker.compose.project=${project}`]);
    if(!listed.stdout.trim().split(/\s+/).includes(name))return;
    const [volume]=JSON.parse((await this.docker(['volume','inspect',name])).stdout);
    if(volume.Labels?.['io.crucible.sandbox']!==id || volume.Labels?.['com.docker.compose.project']!==project || volume.Labels?.['com.docker.compose.volume']!=='fuxa-data')throw new PackageError('Retired SCADA volume ownership could not be verified. Data was kept.',409,'OWNERSHIP_CONFLICT');
    // Only the retired reference volume; the uploaded application's data volume
    // has its own uploaded- prefix and is retained during this upgrade.
    await this.docker(['volume','rm',name]);
    await this.recordEvent(id,'retired_reference_removed');
  }

  start(id) {return this.operation(id, 'provisioning', () => this.startNow(id));}

  async startNow(id) {
    await this.model.findById(id);
    const prepared = await this.prepare(id); // Policy rejection happens before Docker is invoked.
    await this.verifyResources(id);
    await this.recordEvent(id,'provisioning');
    await this.model.updateMetadata(id, {runtimeStatus: 'provisioning', runtimeError: null, requiredServices: prepared.required, application:prepared.application, connectionVerification:null});
    try {
      // Ownership was verified above. Preserve logs before removing retired
      // services from an earlier version of this same owned experiment.
      if((await this.containers(id)).length)await this.logs(id);
      await this.compose(id, prepared.manifest, ['up', '--build', '--detach', '--remove-orphans', '--wait', '--wait-timeout', '120']);
      if(prepared.application && !prepared.required.includes('fuxa'))await this.removeRetiredReferenceVolume(id);
      const containers = await this.containers(id);
      const runtimeStatus = assessRuntime(containers, prepared.required, true);
      if (!['running','unverified'].includes(runtimeStatus)) throw new Error('Required scenario services did not become ready.');
      const updates = {runtimeStatus, containers, startedAt: Date.now(), runtimeError: null};
      await this.model.updateMetadata(id, updates);
      await this.recordEvent(id,'started',{runtimeStatus});
      const connectionVerification = prepared.application ? await this.verifyApplicationNow(id).catch(async error => {
        const result={status:'failed',error:error.message,checkedAt:new Date().toISOString()};
        await this.model.updateMetadata(id,{connectionVerification:result});return result;
      }) : null;
      return {success: true, sandboxId: id, ...updates, application:prepared.application, connectionVerification};
    } catch (error) {
      await this.recordEvent(id,'start_failed',{error:error.message});
      await this.model.updateMetadata(id, {runtimeStatus: 'failed', runtimeError: error.message});
      throw new PackageError(`Sandbox start failed: ${error.message}`, 502, 'RUNTIME_START_FAILED');
    }
  }

  stop(id) {return this.operation(id, 'stopping', () => this.stopNow(id));}

  async stopNow(id, {volumes = false} = {}) {
    const record = await this.model.findById(id);
    await this.verifyResources(id);
    const manifest = path.join(this.runtimeRoot, id, 'compose.json');
    const exists = await lstat(manifest).then(s => s.isFile()).catch(() => false);
    if (!exists) {
      if ((await this.containers(id)).length) throw new PackageError('Managed deployment manifest is missing. Resources were kept.', 409, 'MISSING_RUNTIME_MANIFEST');
    } else {
      await this.logs(id);
      await this.compose(id, manifest, ['down', '--remove-orphans', ...(volumes ? ['--volumes'] : [])]);
      if ((await this.containers(id)).length) throw new PackageError('Sandbox containers remain. Deletion was cancelled.', 502, 'RUNTIME_STOP_FAILED');
    }
    const updates = {runtimeStatus: 'stopped', containers: [], stoppedAt: Date.now(), runtimeError: null};
    await this.model.updateMetadata(id, updates);
    if (exists) await this.recordEvent(id,volumes ? 'runtime_removed' : 'stopped');
    return {success: true, sandboxId: record.id, ...updates};
  }

  reset(id) {return this.operation(id, 'resetting', async () => {await this.stopNow(id, {volumes: true});return this.startNow(id);});}

  remove(id, deleteFiles) {return this.operation(id, 'removing', async () => {
    await this.stopNow(id, {volumes: true});
    await deleteFiles();
    return {removed: id};
  });}

  async status(id) {
    const record = await this.model.findById(id);
    if (this.active.has(id)) return {sandboxId: id, runtimeStatus: this.active.get(id), containers: record.containers || []};
    try {
      const containers = await this.containers(id);
      let runtimeStatus = assessRuntime(containers, record.requiredServices || [], Boolean(record.startedAt || record.stoppedAt));
      if (record.runtimeStatus === 'failed' && runtimeStatus !== 'running') runtimeStatus = 'failed';
      return {sandboxId: id, runtimeStatus, containers, runtimeError: record.runtimeError || null, application:record.application || null, connectionVerification:record.connectionVerification || null};
    } catch (error) {
      return {sandboxId: id, runtimeStatus: 'unknown', containers: [], runtimeError: error.message};
    }
  }

  async logs(id) {
    await this.model.findById(id);
    const containers = await this.containers(id);
    const directory = path.join(this.runtimeRoot, id, 'evidence');
    if (!containers.length) {
      const files = await readdir(directory).catch(error => {if (error.code === 'ENOENT') return [];throw error;});
      const latest = files.filter(file => /^logs-\d+\.json$/.test(file)).sort().at(-1);
      if (latest) return {sandboxId:id, ...JSON.parse(await readFile(path.join(directory,latest),'utf8')), historical:true};
    }
    const entries = [];
    for (const container of containers) {
      const result = await this.docker(['logs', '--timestamps', '--tail', '200', container.id]);
      entries.push({service: container.service, stdout: result.stdout, stderr: result.stderr});
    }
    await mkdir(directory, {recursive: true});
    const capturedAt = new Date().toISOString();
    await writeFile(path.join(directory, `logs-${Date.now()}.json`), JSON.stringify({capturedAt, entries}, null, 2));
    return {sandboxId: id, capturedAt, entries};
  }

  verify(id) {return this.operation(id,'verifying',()=>this.verifyApplicationNow(id));}

  async verifyApplicationNow(id) {
    const record=await this.model.findById(id);
    if(!record.application) throw new PackageError('This sandbox has no uploaded application attached to the fixed infrastructure.',409,'NO_UPLOADED_APPLICATION');
    const containers=await this.containers(id);
    const target=containers.find(container=>container.service===record.application.service);
    if(!target || target.state!=='running') throw new PackageError('Start the uploaded application before checking its infrastructure connection.',409,'APPLICATION_NOT_RUNNING');
    const source=(await readFile(new URL('../probes/application-infrastructure.mjs',import.meta.url),'utf8')).replace('/* COMMAND_BASELINE_HELPERS */',decodeCommandCoils.toString()+'\n'+qualifyCommandBaseline.toString());
    const settings=JSON.stringify({service:record.application.service,port:record.application.port,verificationPath:record.application.verificationPath,verificationAdapter:record.application.verificationAdapter});
    const result=await this.docker(['run','--rm','-i','--pull','never','--label',`io.crucible.verification=${id}`,'--network',`container:${target.id}`,'--user','1000:1000','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--memory','128m','--cpus','0.5','--pids-limit','64','-e',`CRUCIBLE_PROBE_SETTINGS=${settings}`,'--entrypoint','node','crucible-pipeline-gateway:phase1','--input-type=module','-'],{input:source,timeout:40000});
    let verification;
    try {verification=JSON.parse(result.stdout);}
    catch {throw new PackageError('The infrastructure check returned an unreadable result.',502,'VERIFICATION_FAILED');}
    await this.model.updateMetadata(id,{connectionVerification:verification});
    const evidence=path.join(this.runtimeRoot,id,'evidence');await mkdir(evidence,{recursive:true});
    await writeFile(path.join(evidence,`connection-${Date.now()}.json`),JSON.stringify(verification,null,2));
    await this.recordEvent(id,'connection_checked',{status:verification.status});
    return verification;
  }
}
