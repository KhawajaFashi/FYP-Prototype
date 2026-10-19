import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, writeFile, rm} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {validateCompose} from '../services/compose-policy.mjs';
import {assessRuntime, SandboxRuntimeService} from '../services/sandbox-runtime.service.mjs';

test('uploaded Compose cannot request host privileges, mounts, networking or external config', async t => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'crucible-policy-'));
  t.after(() => rm(directory, {recursive: true, force: true}));
  const safe = () => ({services: {app: {image: 'node:22-alpine', ports: [8080]}}});
  const attacks = [
    c => {c.services.app.privileged = true;},
    c => {c.services.app.network_mode = 'host';},
    c => {c.services.app.pid = 'host';},
    c => {c.services.app.cap_add = ['SYS_ADMIN'];},
    c => {c.services.app.devices = ['/dev/sda'];},
    c => {c.services.app.volumes = ['/var/run/docker.sock:/var/run/docker.sock'];},
    c => {c.services.app.volumes = ['/:/host'];},
    c => {c.services.app.env_file = ['/etc/passwd'];},
    c => {c.include = ['/outside/compose.yaml'];},
    c => {c.services.app.extends = {file: '/outside/config.yaml'};},
    c => {c.services.app.container_name = 'another-application';},
    c => {c.services.app.ports = ['0.0.0.0:9000:8080'];},
    c => {c.networks = {default: {external: true}};},
    c => {c.networks = {default: {internal: false}};},
    c => {c.networks = {'crucible-ingress':{internal:true}};c.services.app.networks=['crucible-ingress'];delete c.services.app.ports;},
    c => {c.services.app.user = 'root';},
    c => {c.services.app.build = {context: '../outside'};},
    c => {c.services.app.build = {context: '.',dockerfile:'/etc/passwd'};},
    c => {c.services.app.build = {context: '.',dockerfile:'https://outside/Dockerfile'};},
    c => {c.services.app.build = {context: '.',dockerfile:'../Dockerfile'};},
    c => {c.services.app.environment = {PATH: '${HOST_PATH}'};},
    c => {c.volumes = {data: {driver_opts: {device: '/', type: 'none', o: 'bind'}}};}
  ];
  for (const attack of attacks) {
    const config = safe();attack(config);
    await writeFile(path.join(directory, 'compose.yaml'), JSON.stringify(config));
    await assert.rejects(validateCompose(directory, 'compose.yaml'), error => error.code === 'UNSAFE_DEPLOYMENT');
  }
  await writeFile(path.join(directory, 'compose.yaml'), JSON.stringify(safe()));
  const config = await validateCompose(directory, 'compose.yaml');
  assert.equal(config.networks.default.internal, true);
  assert.deepEqual(config.services.app.ports, []);
  assert.equal(config.services['ingress-app-8080'].ports[0].host_ip, '127.0.0.1');
  assert.equal(config.services['ingress-app-8080'].ports[0].published, '0');
  assert.equal(config.services.app.user, '1000:1000');
  assert.equal(config.services.app.read_only, true);
  assert.equal(config.services.app.mem_limit, '512m');
});

test('all required services and health checks determine status', () => {
  const healthy = {service: 'plc', state: 'running', health: 'healthy'};
  assert.equal(assessRuntime([healthy], ['plc','hmi']), 'degraded');
  assert.equal(assessRuntime([healthy, {service: 'hmi', state: 'exited', health: null}], ['plc','hmi']), 'degraded');
  assert.equal(assessRuntime([{...healthy, health: 'unhealthy'}], ['plc']), 'degraded');
  assert.equal(assessRuntime([{...healthy, health: null}], ['plc']), 'unverified');
  assert.equal(assessRuntime([{...healthy, health: null, restartCount:1}], ['plc']), 'degraded');
  assert.equal(assessRuntime([healthy], ['plc']), 'running');
});

test('Docker status failure remains unknown and does not overwrite last metadata', async () => {
  const runtime = new SandboxRuntimeService({directory: '/tmp/audit', location: () => '/tmp/audit/id', findById: async () => ({id: 'id', startedAt: 1})}, {docker: async () => {throw new Error('Daemon unreachable');}});
  assert.equal((await runtime.status('id')).runtimeStatus, 'unknown');
});

test('unowned containers and legacy resources are kept', async () => {
  const model = {directory: '/tmp/audit', location: () => '/tmp/audit/id'};
  const commands = [];
  const runtime = new SandboxRuntimeService(model, {docker: async args => {
    commands.push(args);
    if (args[0] === 'ps') return {stdout: 'foreign-id'};
    return {stdout: JSON.stringify([{Id:'foreign-id', Config:{Labels:{}}, State:{Status:'running'}}])};
  }});
  await assert.rejects(runtime.containers('id'), error => error.code === 'OWNERSHIP_CONFLICT');
  await assert.rejects(runtime.verifyResources('id'), error => error.code === 'LEGACY_RUNTIME');
  assert.equal(commands.some(args => args.includes('rm') || args.includes('down')), false);
});

test('failed stop prevents deletion of package files', async () => {
  const runtime = new SandboxRuntimeService({directory:'/tmp/audit', location: () => '/tmp/audit/id'});
  runtime.stopNow = async () => {throw new Error('Failed to stop');};
  let removed = false;
  await assert.rejects(runtime.remove('id', async () => {removed = true;}), /Failed to stop/);
  assert.equal(removed, false);
});

test('a restart-looping application cannot hide a recorded startup failure', async () => {
  const model={directory:'/tmp/audit',location:()=>'/tmp/audit/id',findById:async()=>({id:'id',runtimeStatus:'failed',runtimeError:'Startup failed',requiredServices:['app']})};
  const docker=async args=>({stdout:args[0]==='ps'?'container':JSON.stringify([{Id:'container',Name:'/app',Config:{Labels:{'io.crucible.sandbox':'id','com.docker.compose.service':'app'}},State:{Status:'running',ExitCode:0},NetworkSettings:{Ports:{}}}])});
  assert.equal((await new SandboxRuntimeService(model,{docker}).status('id')).runtimeStatus,'failed');
});

test('logs remain retrievable after runtime containers are removed', async t => {
  const root=await mkdtemp(path.join(os.tmpdir(),'crucible-log-history-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const runtime=new SandboxRuntimeService({directory:root,findById:async()=>({id:'id'})});
  runtime.runtimeRoot=root;runtime.containers=async()=>[];
  const directory=path.join(root,'id','evidence');await mkdir(directory,{recursive:true});
  await writeFile(path.join(directory,'logs-123.json'),JSON.stringify({capturedAt:'saved',entries:[{service:'plc',stdout:'process evidence',stderr:''}]}));
  const result=await runtime.logs('id');
  assert.equal(result.historical,true);assert.equal(result.entries[0].stdout,'process evidence');
});
