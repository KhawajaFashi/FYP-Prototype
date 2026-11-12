import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdtemp,mkdir,readFile,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {setTimeout as delay} from 'node:timers/promises';
import {createBackend} from '../backend/app.mjs';
import {evaluateDiscovery} from '../backend/services/discovery-accuracy.mjs';
import {runDocker} from '../backend/services/docker-client.mjs';
import {runtimeSourceReader} from '../backend/services/application-analysis.service.mjs';
const root=fileURLToPath(new URL('..',import.meta.url)),temporary=await mkdtemp(path.join(root,'.nmap-audit-'));
const folder=path.join(root,'docs/phase3-code-evidence/catalog-compatibility');await mkdir(folder,{recursive:true});
const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');
const evidence={at:new Date().toISOString(),checks:[]};let desktop,server,service,id;
async function check(name,fn){console.log('STEP '+name);await fn();evidence.checks.push({name,passed:true});console.log('PASS '+name);}
try{
 const backend=await createBackend({sandboxRoot:path.join(temporary,'sandboxes')});service=backend.service;server=backend.app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const env={...process.env,CRUCIBLE_DATA_DIR:path.join(temporary,'desktop'),CRUCIBLE_BACKEND_URL:'http://127.0.0.1:'+server.address().port,CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({args:[path.join(root,'frontend')],env,timeout:45000});const page=await desktop.firstWindow();page.setDefaultTimeout(30000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await check('Native desktop stages and starts the current eight-service study tank',async()=>{
  await page.getByText('Backend connected',{exact:true}).waitFor();await page.getByRole('button',{name:/^Sandboxes/}).click();await page.getByRole('button',{name:'Add FUXA demo',exact:true}).click();
  await page.getByRole('button',{name:'Start sandbox',exact:true}).waitFor();id=(await service.model.findAll())[0].id;
  await page.getByRole('button',{name:'Start sandbox',exact:true}).click();await page.getByText('Application communication verified',{exact:true}).waitFor({timeout:180000});assert.equal((await service.runtime.containers(id)).length,8);
 });
 await check('Workspace panels separate phases, preserve navigation on refresh and support keyboard navigation',async()=>{
  assert.equal(await page.getByRole('tab',{name:'Overview',exact:true}).getAttribute('aria-selected'),'true');assert.equal(await page.getByRole('button',{name:'Discover assets',exact:true}).isVisible(),false);
  await page.getByRole('tab',{name:'Services',exact:true}).click();await page.getByText('Tank controller',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'Start sandbox',exact:true}).isVisible(),false);
  await delay(16000);assert.equal(await page.getByRole('tab',{name:'Services',exact:true}).getAttribute('aria-selected'),'true');
  await page.getByRole('tab',{name:'Services',exact:true}).focus();await page.keyboard.press('ArrowDown');assert.equal(await page.getByRole('tab',{name:'Discovery',exact:true}).getAttribute('aria-selected'),'true');
  await page.getByRole('tab',{name:'Maintenance',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Remove sandbox',exact:true}).isVisible(),true);
  await page.getByRole('tab',{name:'Overview',exact:true}).click();assert.equal(await page.getByRole('button',{name:'Remove sandbox',exact:true}).isVisible(),false);
  await page.screenshot({path:path.join(folder,'workspace-overview.png'),fullPage:true});
  await page.setViewportSize({width:800,height:850});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));await page.screenshot({path:path.join(folder,'workspace-compact.png'),fullPage:true});await page.setViewportSize({width:1400,height:1000});
 });
 let snapshot;
 await check('Nmap discovery and read-only OT enrichment match the independent petroleum oracle',async()=>{
  await page.getByRole('tab',{name:'Discovery',exact:true}).click();await page.getByRole('button',{name:'Discover assets',exact:true}).click();await page.getByText('Discovery completed.',{exact:true}).waitFor({timeout:240000});
  snapshot=await service.discovery.latest(id);assert.equal(snapshot.status,'complete',JSON.stringify(snapshot.passive?.errors));assert.ok(snapshot.passive.observations.some(o=>o.kind==='modbus'));assert.ok(Date.parse(snapshot.passive.captureEndedAt)<=Date.parse(snapshot.activeStartedAt));assert.equal(snapshot.isStale,false);assert.equal(snapshot.assets.length,8);
  assert.ok(snapshot.scope.engines.length>0);assert.ok(snapshot.scope.engines.every(e=>e.name==='Nmap'&&e.version==='7.99'&&e.serviceDetection===false));
  assert.ok(snapshot.observations.every(o=>o.engine==='Nmap'));
  const truth=JSON.parse(await readFile(path.join(root,'scripts/fixtures/petroleum-tank-truth.json'),'utf8'));const accuracy=evaluateDiscovery(snapshot,truth);assert.equal(accuracy.passed,true,JSON.stringify(accuracy));evidence.accuracy=accuracy;evidence.summary=snapshot.summary;evidence.passive=snapshot.passive;
  await page.screenshot({path:path.join(folder,'discovery-nmap.png'),fullPage:true});
 });
 await check('Actual Modbus is confirmed, prohibited paths stay closed and package versions retain their evidence source',async()=>{
  assert.ok(snapshot.observations.some(o=>o.assetId==='plc'&&o.protocol?.name==='Modbus/TCP'));
  const denied=snapshot.observations.filter(o=>o.originId==='uploaded-application'&&o.assetId==='tank-process'&&o.port===9001);assert.ok(denied.length);assert.ok(denied.every(o=>o.state!=='open'));
  assert.ok(snapshot.assets.find(a=>a.id==='uploaded-application').software.entries.some(e=>e.name==='FUXA'&&e.version==='1.3.6-3032'&&e.source==='installed_package_metadata'));
  const live=await service.runtime.status(id),port=Object.values(live.containers.find(c=>c.service==='ingress-operations-8080').publishers).flat().find(p=>p.HostIp==='127.0.0.1').HostPort;
  const state=await (await fetch('http://127.0.0.1:'+port+'/api/process')).json();assert.equal(state.process.level,50);assert.equal(state.process.inflow,0);assert.equal(state.process.outflow,0);evidence.processAfterDiscovery=state.process;
 });
 await check('Native JSON export includes Nmap provenance and no arbitrary scan controls',async()=>{
  const destination=path.join(temporary,'export.json');await desktop.evaluate(({dialog},filename)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});},destination);
  await page.getByRole('button',{name:'Export JSON',exact:true}).click();await page.getByText('Discovery JSON exported.',{exact:true}).waitFor();const exported=JSON.parse(await readFile(destination,'utf8'));assert.equal(exported.runId,snapshot.runId);assert.equal(exported.scope.arbitraryTargetsAllowed,false);assert.ok(exported.scope.engines.every(e=>e.name==='Nmap'));
 });
 await check('Saved discovery survives reopening and temporary Nmap probes leave no containers',async()=>{
  await page.getByRole('button',{name:'Close discovery',exact:true}).click();await page.getByRole('button',{name:'View topology',exact:true}).click();await page.getByText('Showing recorded discovery.',{exact:true}).waitFor();assert.ok((await page.locator('#discovery-results').textContent()).includes('Nmap 7.99'));
  const probes=await runDocker(['ps','-aq','--filter',`label=io.crucible.discovery=${id}`]);assert.equal(probes.stdout.trim(),'');assert.deepEqual(errors,[]);
 });
 await check('Phase 3 builds offline context from the current Zeek discovery without changing its facts',async()=>{
  const original=JSON.stringify(await service.discovery.store.latest(id));
  const docker=service.knowledge.runtime.docker;const beforeCalls=[];service.knowledge.runtime.docker=async(...args)=>{beforeCalls.push(args[0]);return docker(...args);};
  const report=await service.knowledge.build(id);service.knowledge.runtime.docker=docker;
  assert.equal(report.summary.records,32);assert.equal(report.catalog.reviewCoverage.reviewed,29);assert.equal(report.catalog.reviewCoverage.resolvedPackageMappings,8);assert.equal(report.summary.not_applicable,28);assert.equal(report.summary.insufficient_information,1);assert.equal(report.summary.confirmedVulnerabilities,0);assert.ok(report.catalog.upstream.stix.sha256);
  assert.equal(JSON.stringify(await service.discovery.store.latest(id)),original);
  assert.ok(beforeCalls.every(args=>['ps','inspect','network','volume'].includes(args[0])||args[0]==='exec'&&args.at(-1)===runtimeSourceReader()),'Context building may use only the fixed filesystem reader; no probes or application-module execution');
  await page.getByRole('button',{name:'Close discovery',exact:true}).click();await page.getByRole('tab',{name:'Security knowledge',exact:true}).click();await page.getByRole('button',{name:'Security knowledge',exact:true}).click();
  await page.getByText('Showing saved security context.',{exact:true}).waitFor();await page.getByRole('button',{name:'Build security context',exact:true}).click();await page.getByText('Security context built. No tests were executed.',{exact:true}).waitFor();
  assert.ok((await page.locator('#knowledge-results').textContent()).includes('29/29'));assert.ok((await page.locator('#knowledge-results').textContent()).includes('Structured affected-version metadata'));await page.locator('.knowledge-card').filter({has:page.locator('.knowledge-label.not_applicable')}).first().locator('details').evaluate(e=>e.open=true);assert.ok((await page.locator('#knowledge-results').textContent()).includes('Not evaluated: version excluded'));await page.screenshot({path:path.join(folder,'knowledge-official.png'),fullPage:true});
  const destination=path.join(temporary,'context.json');await desktop.evaluate(({dialog},filename)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});},destination);
  await page.getByRole('button',{name:'Export context JSON',exact:true}).click();await page.getByText('Security context JSON exported.',{exact:true}).waitFor();
  const exported=JSON.parse(await readFile(destination,'utf8'));assert.equal(exported.catalog.upstream.advisories.sha256,report.catalog.upstream.advisories.sha256);assert.equal(exported.boundaries.attackExecution,false);
  evidence.knowledge=report.summary;await writeFile(path.join(folder,'context.json'),JSON.stringify(report,null,2));
 });
 await writeFile(path.join(folder,'snapshot.json'),JSON.stringify(snapshot,null,2));
}catch(error){evidence.error=error.stack;process.exitCode=1;console.error(error);}
finally{if(desktop)await desktop.close();if(id&&service)try{await service.remove(id);}catch(e){evidence.cleanupError=e.message;process.exitCode=1;}if(server)await new Promise(r=>server.close(r));await writeFile(path.join(folder,'workflow.json'),JSON.stringify(evidence,null,2));}


