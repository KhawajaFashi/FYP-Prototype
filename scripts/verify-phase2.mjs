import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import YAML from 'yaml';
import {createBackend} from '../backend/app.mjs';
import {evaluateDiscovery} from '../backend/services/discovery-accuracy.mjs';
import {runDocker} from '../backend/services/docker-client.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const require=createRequire(path.join(root,'frontend/package.json'));const {_electron}=require('playwright');
const temporary=await mkdtemp(path.join(root,'.phase2-audit-'));const evidenceDir=path.join(root,'docs/phase2-evidence');await mkdir(evidenceDir,{recursive:true});
const evidence={at:new Date().toISOString(),checks:[]};let service,server,desktop,id;const pageErrors=[];
async function check(name,task){await task();evidence.checks.push({name,passed:true});console.log('PASS '+name);}
async function eventually(task,timeout=45000){let last;for(let n=0;n<timeout;n+=1000){try{return await task();}catch(error){last=error;await delay(1000);}}throw last;}
try{
 const backend=await createBackend({sandboxRoot:path.join(temporary,'sandboxes')});service=backend.service;server=backend.app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
 const base='http://127.0.0.1:'+server.address().port;
 async function api(route,method='GET'){try{const response=await fetch(base+'/api'+route,{method,signal:AbortSignal.timeout(240000)});const data=await response.json();if(!response.ok)throw Error(JSON.stringify(data));return data;}catch(error){throw new Error(method+' '+route+' failed: '+error.message,{cause:error});}}
 const fixture=path.join(temporary,'fuxa-package');await mkdir(fixture);
 for(const file of await readdir(path.join(root,'samples/uploaded-fuxa')))await writeFile(path.join(fixture,file),await readFile(path.join(root,'samples/uploaded-fuxa',file)));
 const compose=YAML.parse(await readFile(path.join(fixture,'compose.yaml'),'utf8'));compose.services.application.environment={DISCOVERY_SECRET:'discovery-test-secret-must-not-export'};await writeFile(path.join(fixture,'compose.yaml'),YAML.stringify(compose));
 const env={...process.env,CRUCIBLE_DATA_DIR:path.join(temporary,'desktop'),CRUCIBLE_BACKEND_URL:base,CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({args:[path.join(root,'frontend')],env,timeout:45000});const page=await desktop.firstWindow();page.setDefaultTimeout(30000);page.on('pageerror',error=>pageErrors.push(error.message));
 await page.getByText('Backend connected',{exact:true}).waitFor();
 await check('Phase 2 starts from a native uploaded FUXA with the seven-service Phase 1 layout',async()=>{
  await desktop.evaluate(({dialog},folder)=>{dialog.showOpenDialog=async()=>({canceled:false,filePaths:[folder]});},fixture);
  await page.getByRole('button',{name:'Add application',exact:true}).click();await page.getByRole('tab',{name:'Select folder',exact:true}).click();await page.getByRole('button',{name:'Choose folder',exact:true}).click();
  await eventually(async()=>assert.equal(await page.getByRole('button',{name:'Review package',exact:true}).isEnabled(),true));await page.locator('#app-name').fill('Phase 2 FUXA');
  await page.getByRole('button',{name:'Review package',exact:true}).click();await page.getByRole('button',{name:'Save application',exact:true}).click();await page.getByRole('button',{name:'View application',exact:true}).click();await page.getByRole('button',{name:'Stage package',exact:true}).click();
  await page.getByRole('button',{name:'Start sandbox',exact:true}).waitFor();id=(await service.model.findAll())[0].id;evidence.sandboxId=id;
  await page.getByRole('button',{name:'Start sandbox',exact:true}).click();await page.getByText('Application communication verified',{exact:true}).waitFor({timeout:180000});
  assert.equal((await service.runtime.containers(id)).length,7);
 });
 const truth=JSON.parse(await readFile(path.join(root,'scripts/fixtures/phase2-fuxa-truth.json'),'utf8'));
 let initial,opsUrl;
 async function process(){const containers=await service.runtime.containers(id);const endpoint=containers.find(c=>c.service==='ingress-operations-8080');opsUrl='http://127.0.0.1:'+endpoint.publishers['8080/tcp'][0].HostPort;const response=await fetch(opsUrl+'/api/process');assert.equal(response.status,200);return (await response.json()).process;}
 const before=await eventually(()=>process());
 await check('Native discovery inventories owned assets and confirms real industrial endpoints',async()=>{
  await page.getByRole('tab',{name:'Discovery',exact:true}).click();
  await page.getByRole('button',{name:'Discover assets',exact:true}).click();
  await page.getByText('Discovery completed.',{exact:true}).waitFor({timeout:240000});
  initial=await api(`/sandboxes/${id}/discovery/latest`);assert.equal(initial.status,'complete');assert.equal(initial.isStale,false);assert.equal(initial.assets.length,7);assert.equal(initial.summary.zones,3);assert.equal(initial.assets.filter(a=>a.management).length,2);
  assert.ok(!initial.assets.some(a=>a.service==='fuxa'));assert.ok(initial.observations.some(o=>o.originId==='uploaded-application'&&o.assetId==='modbus-conduit'&&o.protocol?.name==='Modbus/TCP'));
  assert.ok(initial.observations.some(o=>o.assetId==='plc'&&o.protocol?.name==='Modbus/TCP'));assert.ok(initial.observations.some(o=>o.originId==='operations'&&o.assetId==='scada-conduit'&&o.protocol?.name==='HTTP'));
  assert.ok(initial.assets.find(a=>a.id==='uploaded-application').deviceConfigurations.some(d=>d.endpoint?.host==='modbus-conduit'));
  evidence.initial={summary:initial.summary,links:initial.links,scope:initial.scope};
  await page.screenshot({path:path.join(evidenceDir,'discovery-desktop.png'),fullPage:true});
 });
 await check('Known FUXA lab asset, zone, endpoint, path and package-version accuracy matches independent ground truth',async()=>{
  const inspected=JSON.parse((await runDocker(['inspect',...initial.assets.map(a=>a.runtimeId)])).stdout);
  evidence.addressChecks=initial.assets.flatMap(a=>a.interfaces.map(i=>{const raw=inspected.find(c=>c.Id===a.runtimeId);const network=Object.values(raw.NetworkSettings.Networks).find(n=>n.NetworkID===i.networkId);assert.ok(network);assert.equal(i.ipv4,network.IPAddress);return {asset:a.id,network:i.networkKey,addressMatches:true};}));
  evidence.accuracy=evaluateDiscovery(initial,truth);assert.equal(evidence.accuracy.passed,true,JSON.stringify(evidence.accuracy));
  const app=initial.assets.find(a=>a.id==='uploaded-application');assert.ok(app.software.entries.some(e=>e.name==='FUXA'&&e.version==='1.3.6-3032'&&e.source==='installed_package_metadata'));
  assert.ok(initial.assets.find(a=>a.id==='plc').software.entries.some(e=>e.name==='Pymodbus'&&e.version==='3.6.9'&&e.kind==='library'));
  await page.getByRole('heading',{name:'Software and versions',exact:true}).waitFor();
  assert.ok((await page.locator('#discovery-results').innerText()).includes('1.3.6-3032'));
  await page.screenshot({path:path.join(evidenceDir,'discovery-software.png'),fullPage:true});
 });
 await check('Reachability evidence preserves blocked paths without inventing normal traffic',async()=>{
  const denied=initial.observations.filter(o=>o.originId==='operations'&&o.assetId==='plc'&&o.port===502);assert.ok(denied.length);assert.ok(denied.every(o=>o.state!=='open'));
  assert.ok(initial.links.some(l=>l.source==='uploaded-application'&&l.target==='modbus-conduit'&&['probe_confirmed','observed_connection'].includes(l.status)));
  assert.ok(initial.links.some(l=>l.source==='scada-conduit'&&l.target==='uploaded-application'));
  assert.equal(initial.scope.arbitraryTargetsAllowed,false);assert.ok(initial.scope.notes.some(note=>note.includes('not normal application traffic')));
 });
 await check('Discovery does not change controller inputs, outputs or deployed service count',async()=>{
  const after=await eventually(()=>process());for(const field of ['pressureKpa','flowM3h','pumpDemand','valveOpen','highPressureAlarm'])assert.equal(after[field],before[field]);
  assert.ok(after.scan!==before.scan);assert.equal((await service.runtime.containers(id)).length,7);
 });
 await check('Native JSON export excludes secrets and contains the recorded topology',async()=>{
  const destination=path.join(temporary,'discovery-export.json');await desktop.evaluate(({dialog},filename)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});},destination);
  await page.getByRole('button',{name:'Export JSON',exact:true}).click();await page.getByText('Discovery JSON exported.',{exact:true}).waitFor();
  const text=await readFile(destination,'utf8');assert.ok(!text.includes('discovery-test-secret-must-not-export'));assert.ok(!text.includes('DISCOVERY_SECRET'));const report=JSON.parse(text);assert.equal(report.runId,initial.runId);assert.equal(report.assets.length,7);
  await page.getByRole('button',{name:'Close discovery',exact:true}).click();
 });
 let target;
 await check('Application failure makes prior evidence stale and rediscovery records the failed asset',async()=>{
  target=(await service.runtime.containers(id)).find(c=>c.service==='uploaded-application');await runDocker(['stop',target.id]);
  assert.equal((await api(`/sandboxes/${id}/discovery/latest`)).isStale,true);
  const failed=await api(`/sandboxes/${id}/discovery`,'POST');assert.equal(failed.assets.find(a=>a.id==='uploaded-application').state,'exited');assert.equal(failed.assets.find(a=>a.id==='uploaded-application').endpoints.length,0);evidence.failedAssetSummary=failed.summary;
  await runDocker(['start',target.id]);await eventually(()=>process(),60000);
 });
 await check('Saved discovery survives a new backend service instance and records history',async()=>{
  const restored=await createBackend({sandboxRoot:path.join(temporary,'sandboxes')});const saved=await restored.service.discovery.latest(id);assert.equal(saved.assets.length,7);assert.equal((await restored.service.discovery.history(id)).length,2);
 });
 await check('Reset preserves historical evidence and marks the old topology as outdated',async()=>{
  console.log('STEP resetting the experiment');const result=await api(`/sandboxes/${id}/reset`,'POST');console.log('STEP reset completed; checking historical state');assert.equal(result.connectionVerification.status,'application_verified');assert.equal((await api(`/sandboxes/${id}/discovery/latest`)).isStale,true);
  console.log('STEP discovering the recreated experiment');const fresh=await api(`/sandboxes/${id}/discovery`,'POST');assert.equal(fresh.assets.length,7);assert.equal(fresh.status,'complete');assert.deepEqual(fresh.assets.map(a=>a.id),initial.assets.map(a=>a.id));assert.notDeepEqual(fresh.assets.map(a=>a.runtimeId),initial.assets.map(a=>a.runtimeId));
  assert.equal((await api(`/sandboxes/${id}/discovery/history`)).runs.length,3);evidence.finalSummary=fresh.summary;
  await page.getByRole('button',{name:'View topology',exact:true}).click();await page.getByText('Showing recorded discovery.',{exact:true}).waitFor();
  await page.setViewportSize({width:800,height:850});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:path.join(evidenceDir,'discovery-compact.png'),fullPage:true});
 });
 await check('Temporary probes finish without remaining containers or new network privileges',async()=>{
  const probes=await runDocker(['ps','-aq','--filter',`label=io.crucible.discovery=${id}`]);assert.equal(probes.stdout.trim(),'');
  const containers=await service.runtime.containers(id);const inspect=JSON.parse((await runDocker(['inspect',...containers.map(c=>c.id)])).stdout);assert.ok(inspect.every(c=>c.Config.User==='1000:1000'&&!c.HostConfig.Privileged&&c.HostConfig.ReadonlyRootfs));
 });
 assert.deepEqual(pageErrors,[]);
}catch(error){evidence.error=error.stack;process.exitCode=1;console.error(error);if(id&&service)try{evidence.failureLogs=await service.runtime.logs(id);}catch{}}
finally{
 if(desktop)await desktop.close();if(id&&service)try{await service.remove(id);}catch(error){evidence.cleanupError=error.message;}
 if(server)await new Promise(resolve=>server.close(resolve));await writeFile(path.join(evidenceDir,'latest.json'),JSON.stringify(evidence,null,2));console.log('Phase 2 evidence: '+path.join(evidenceDir,'latest.json'));
}

