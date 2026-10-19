import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {assembleFixedEnvironment} from '../services/fixed-environment.service.mjs';

async function fixture(t, config, settings) {
  const root=await mkdtemp(path.join(os.tmpdir(),'crucible-upload-compose-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await writeFile(path.join(root,'compose.yaml'),JSON.stringify(config));
  if(settings!==undefined)await writeFile(path.join(root,'crucible.json'),JSON.stringify(settings));
  return root;
}
test('an application-only package receives the fixed infrastructure and controlled connection settings',async t=>{
  const root=await fixture(t,{services:{application:{image:'node:22-alpine',ports:[8080],environment:{CRUCIBLE_MODBUS_HOST:'outside-host'}}}});
  const {config,application}=await assembleFixedEnvironment(root,'compose.yaml');
  assert.equal(Object.keys(config.services).length,4);
  assert.ok(config.services.plc);assert.ok(!config.services.fuxa && !config.services.operations);
  assert.ok(!Object.hasOwn(config.volumes,'fuxa-data'));
  assert.deepEqual(config.services['uploaded-application'].networks,{'uploaded-default':{aliases:['application']},control:{}});
  assert.equal(config.services['uploaded-application'].environment.CRUCIBLE_MODBUS_HOST,'modbus-conduit');
  assert.equal(config.services['uploaded-application'].environment.CRUCIBLE_SCADA_URL,'');
  assert.ok(!config.services['uploaded-application'].depends_on.fuxa);
  assert.ok(!Object.hasOwn(config.services['uploaded-application'].networks,'field'));
  assert.equal(config.services['ingress-uploaded-application-8080'].environment.UPSTREAM,'http://uploaded-application:8080');
  assert.equal(application.port,8080);assert.equal(application.verificationPath,'/crucible/infrastructure');
});
test('uploaded service, volume and network names cannot replace industrial assets',async t=>{
  const root=await fixture(t,{services:{fuxa:{image:'node:22-alpine',networks:['field'],volumes:['data:/data']}},networks:{field:{internal:true}},volumes:{data:{}}});
  const {config,application}=await assembleFixedEnvironment(root,'compose.yaml');
  assert.equal(config.services.fuxa,undefined);
  assert.equal(config.services['uploaded-fuxa'].image,'node:22-alpine');
  assert.deepEqual(config.services['uploaded-fuxa'].networks['uploaded-field'],{});
  assert.deepEqual(config.services['uploaded-fuxa'].volumes,['uploaded-data:/data']);
  assert.ok(config.networks['uploaded-field']);assert.equal(application.service,'uploaded-fuxa');
});
test('multi-service upload places only its selected application in the control zone',async t=>{
  const root=await fixture(t,{services:{api:{image:'node:22-alpine',depends_on:['database'],ports:[8080]},database:{image:'redis:alpine'}}},{applicationService:'api'});
  const {config}=await assembleFixedEnvironment(root,'compose.yaml');
  assert.ok(Object.hasOwn(config.services['uploaded-api'].networks,'control'));
  assert.ok(!Object.hasOwn(config.services['uploaded-database'].networks,'control'));
  assert.deepEqual(config.services['uploaded-database'].networks['uploaded-default'].aliases,['database']);
  assert.ok(config.services['uploaded-api'].depends_on['uploaded-database']);
});
test('ambiguous services, unexposed ports and external verification URLs are rejected',async t=>{
  const config={services:{one:{image:'node:22-alpine'},two:{image:'node:22-alpine'}}};
  const missing=await fixture(t,config);
  await assert.rejects(assembleFixedEnvironment(missing,'compose.yaml'),/applicationService/);
  const port=await fixture(t,config,{applicationService:'one',applicationPort:1234});
  await assert.rejects(assembleFixedEnvironment(port,'compose.yaml'),/applicationPort/);
  const url=await fixture(t,config,{applicationService:'one',verificationPath:'http://outside-host/'});
  await assert.rejects(assembleFixedEnvironment(url,'compose.yaml'),/local HTTP path/);
});

test('native FUXA verification is available without changing the uploaded application code',async t=>{
  const root=await fixture(t,{services:{application:{image:'crucible-pipeline-fuxa:phase1',ports:[1881]}}},{verificationAdapter:'fuxa'});
  const {application,config}=await assembleFixedEnvironment(root,'compose.yaml');
  assert.equal(application.verificationAdapter,'fuxa');assert.equal(application.port,1881);
  assert.equal(Object.keys(config.services).length,7);
  assert.equal(Object.values(config.services).filter(service=>service.image==='crucible-pipeline-fuxa:phase1').length,1);
  assert.equal(config.services['ingress-fuxa-1881'],undefined);
  assert.equal(config.services.fuxa,undefined);
  assert.equal(config.services['uploaded-application'].environment.CRUCIBLE_SCADA_URL,'http://uploaded-application:1881');
  assert.equal(config.services['uploaded-application'].depends_on.fuxa,undefined);
  assert.equal(config.services.operations.depends_on.fuxa,undefined);
  assert.equal(application.dashboardSource,'uploaded');
  assert.equal(config.services['scada-conduit'].environment.UPSTREAM,'http://uploaded-application:1881');
  assert.deepEqual(config.services['scada-conduit'].depends_on,{'uploaded-application':{condition:'service_healthy'}});
  assert.equal(config.services.operations.environment.SCADA_SERVICE,'uploaded-application');
  const noPort=await fixture(t,{services:{application:{image:'crucible-pipeline-fuxa:phase1'}}},{verificationAdapter:'fuxa'});
  await assert.rejects(assembleFixedEnvironment(noPort,'compose.yaml'),/HTTP container port/);
});
