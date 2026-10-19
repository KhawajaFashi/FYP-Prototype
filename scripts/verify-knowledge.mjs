import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {KnowledgeModel} from '../backend/models/knowledge.model.mjs';
import {DiscoveryModel} from '../backend/models/discovery.model.mjs';
import {SandboxModel} from '../backend/models/sandbox.model.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));
const base=process.env.CRUCIBLE_BACKEND_URL||'http://127.0.0.1:5000';
if(!['localhost','127.0.0.1'].includes(new URL(base).hostname))throw Error('This audit requires a local backend.');
const evidenceDir=path.join(root,'docs/knowledge-evidence');await mkdir(evidenceDir,{recursive:true});
const temporary=await mkdtemp(path.join(root,'.knowledge-audit-'));
const evidence={at:new Date().toISOString(),checks:[],note:'Uses the running prepared FUXA demo. Refreshes Phase 2 separately, then builds knowledge without planning or execution.'};
let desktop;
async function api(route,method='GET'){
 const response=await fetch(base+'/api'+route,{method,signal:AbortSignal.timeout(240000)});const value=await response.json();assert.ok(response.ok,JSON.stringify(value));return value;
}
async function check(name,task){await task();evidence.checks.push({name,passed:true});console.log('PASS '+name);}
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
try{
 const {sandboxes}=await api('/sandboxes');
 const sandbox=process.env.CRUCIBLE_AUDIT_SANDBOX_ID?sandboxes.find(s=>s.id===process.env.CRUCIBLE_AUDIT_SANDBOX_ID):sandboxes.find(s=>s.deploymentMode==='fixed-industrial'&&s.application?.verificationAdapter==='fuxa'&&s.runtimeStatus==='running');
 assert.ok(sandbox,'Start the prepared uploaded FUXA demo before this audit.');const id=sandbox.id;evidence.sandboxId=id;
 const route='/sandboxes/'+id;
 const runtime=await api(route+'/runtime');assert.equal(runtime.containers.length,7);
 const gateway=runtime.containers.find(c=>c.service==='ingress-operations-8080');const ops='http://127.0.0.1:'+gateway.publishers['8080/tcp'][0].HostPort;
 async function processValues(){const response=await fetch(ops+'/api/process');assert.ok(response.ok);return (await response.json()).process;}
 const before=await processValues();let discovery,report;
 await check('Fresh Phase 2 setup exists before security knowledge is built',async()=>{
  discovery=await api(route+'/discovery','POST');assert.equal(discovery.status,'complete');assert.equal(discovery.assets.length,7);evidence.discoveryRunId=discovery.runId;
 });
 const model=new SandboxModel(path.join(root,'sandboxes'));const discoveryStore=new DiscoveryModel(model);const original=await discoveryStore.latest(id),discoveryDigest=digest(original);
 await check('Knowledge links to the saved assets/topology and excludes the two older FUXA advisories',async()=>{
  report=await api(route+'/knowledge','POST');assert.equal(report.discovery.runId,discovery.runId);assert.equal(report.catalog.revision,'2026.11.26.1');assert.equal(report.isStale,false);assert.equal(report.summary.records,5);
  const advisories=report.results.filter(r=>r.type==='advisory');assert.equal(advisories.length,2);assert.ok(advisories.every(r=>r.status==='not_applicable'));
  assert.deepEqual(report.assets,discovery.assets);assert.deepEqual(report.links,discovery.links);
 });
 await check('Protocol and technique context retain unknown write/access prerequisites and valid citations',async()=>{
  const protocol=report.results.filter(r=>r.recordId==='MODBUS-PROTOCOL-CONTEXT');assert.equal(protocol.length,2);assert.ok(protocol.every(r=>r.status==='conditions_verified'));
  const modification=report.results.filter(r=>r.recordId==='ICS-MODIFY-PARAMETER');assert.equal(modification.length,2);assert.ok(modification.every(r=>r.status==='potentially_relevant'&&r.conditions.some(c=>c.id==='write_authorization'&&c.status==='unknown')));
  assert.ok(report.results.every(r=>r.sourceIds.every(id=>report.sources.some(s=>s.id===id))));assert.ok(report.results.every(r=>r.vulnerabilityConfirmed===false));assert.equal(report.boundaries.aiPlanning,false);assert.equal(report.boundaries.attackExecution,false);assert.equal(report.boundaries.networkProbing,false);
 });
 const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');const env={...process.env,CRUCIBLE_DATA_DIR:path.join(temporary,'desktop'),CRUCIBLE_BACKEND_URL:base,CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
 const pageErrors=[];
 await check('Native Electron displays and builds sourced security context',async()=>{
  desktop=await _electron.launch({args:[path.join(root,'frontend')],env,timeout:45000});const page=await desktop.firstWindow();page.setDefaultTimeout(30000);page.on('pageerror',e=>pageErrors.push(e.message));
  await page.getByText('Backend connected',{exact:true}).waitFor();await page.getByRole('button',{name:/^Sandboxes/}).click();await page.getByRole('button',{name:'View '+sandbox.name,exact:true}).click();await page.getByRole('button',{name:'Security knowledge',exact:true}).click();await page.getByText('Showing saved security context.',{exact:true}).waitFor();
  await page.getByRole('button',{name:'Build security context',exact:true}).click();await page.getByText('Security context built. No tests were executed.',{exact:true}).waitFor();report=await api(route+'/knowledge/latest');
  await page.getByRole('heading',{name:'Matched security context',exact:true}).waitFor();await page.screenshot({path:path.join(evidenceDir,'security-context.png'),fullPage:true});
 });
 await check('Native JSON export preserves evidence and phase boundaries',async()=>{
  const page=await desktop.firstWindow();const destination=path.join(temporary,'context.json');await desktop.evaluate(({dialog},filename)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});},destination);
  await page.getByRole('button',{name:'Export context JSON',exact:true}).click();await page.getByText('Security context JSON exported.',{exact:true}).waitFor();const exported=JSON.parse(await readFile(destination,'utf8'));assert.equal(exported.runId,report.runId);assert.deepEqual(exported.results,report.results);assert.equal(exported.boundaries.attackExecution,false);assert.equal(exported.summary.confirmedVulnerabilities,0);
  await page.setViewportSize({width:800,height:850});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:path.join(evidenceDir,'security-context-compact.png'),fullPage:true});assert.deepEqual(pageErrors,[]);
 });
 await check('A fresh evidence-store instance reads saved context/history without changing Phase 2',async()=>{
  const saved=await new KnowledgeModel(new SandboxModel(path.join(root,'sandboxes'))).latest(id);assert.equal(saved.runId,report.runId);assert.ok((await api(route+'/knowledge/history')).runs.length>=2);assert.equal(digest(await discoveryStore.latest(id)),discoveryDigest);
 });
 await check('Knowledge matching leaves process values and all seven deployed services unchanged',async()=>{
  const after=await processValues();for(const key of ['pressureKpa','flowM3h','pumpDemand','valveOpen','highPressureAlarm'])assert.equal(after[key],before[key]);assert.equal((await api(route+'/runtime')).containers.length,7);evidence.processUnchanged=true;
 });
 evidence.report={runId:report.runId,discovery:report.discovery,catalog:report.catalog,summary:report.summary,boundaries:report.boundaries,results:report.results,sources:report.sources};
}catch(error){evidence.error=error.stack;process.exitCode=1;console.error(error);}
finally{
 if(desktop)await desktop.close();await writeFile(path.join(evidenceDir,'latest.json'),JSON.stringify(evidence,null,2));console.log('Knowledge evidence: '+path.join(evidenceDir,'latest.json'));
}
