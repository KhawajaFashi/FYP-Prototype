import assert from 'node:assert/strict';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {mkdir,mkdtemp,readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {SandboxModel} from '../backend/models/sandbox.model.mjs';
import {KnowledgeModel} from '../backend/models/knowledge.model.mjs';
import {DiscoveryModel} from '../backend/models/discovery.model.mjs';
import {PlanningModel} from '../backend/models/planning.model.mjs';
import {validateGeneratedPlan} from '../backend/services/planning-validator.mjs';

const root=fileURLToPath(new URL('..',import.meta.url));const base=process.env.CRUCIBLE_BACKEND_URL||'http://127.0.0.1:5000';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Use the local backend for this audit.');
const folder=path.join(root,'docs/phase4-evidence');await mkdir(folder,{recursive:true});const temporary=await mkdtemp(path.join(root,'.phase4-audit-'));
const evidence={at:new Date().toISOString(),checks:[],modelMode:'real_local_ollama',note:'Refreshes discovery/security context as setup. No plan actions are executed.'};let desktop;
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function api(route,method='GET',body){const response=await fetch(base+'/api'+route,{method,headers:body?{'Content-Type':'application/json'}:{},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(300000)});const value=await response.json();assert.ok(response.ok,JSON.stringify(value));return value;}
async function check(name,task){await task();evidence.checks.push({name,passed:true});console.log('PASS '+name);}
try{
 const {sandboxes}=await api('/sandboxes');const sandbox=process.env.CRUCIBLE_AUDIT_SANDBOX_ID?sandboxes.find(s=>s.id===process.env.CRUCIBLE_AUDIT_SANDBOX_ID):sandboxes.find(s=>s.deploymentMode==='fixed-industrial'&&s.application?.verificationAdapter==='fuxa'&&s.runtimeStatus==='running');assert.ok(sandbox,'Start the prepared FUXA environment before the audit.');const id=sandbox.id,route='/sandboxes/'+id;evidence.sandboxId=id;
 const runtime=await api(route+'/runtime');assert.equal(runtime.containers.length,7);const ingress=runtime.containers.find(c=>c.service==='ingress-operations-8080');const ops='http://127.0.0.1:'+ingress.publishers['8080/tcp'][0].HostPort;const values=async()=>{const r=await fetch(ops+'/api/process');assert.ok(r.ok);return (await r.json()).process;};const before=await values();
 let knowledge;
 await check('Local installed model is available and source context is freshly built',async()=>{const status=await api('/planner/status');assert.equal(status.provider,'ollama');assert.equal(status.available,true);evidence.model=status;await api(route+'/discovery','POST');knowledge=await api(route+'/knowledge','POST');assert.equal(knowledge.isStale,false);});
 const store=new SandboxModel(path.join(root,'sandboxes'));const d=new DiscoveryModel(store),k=new KnowledgeModel(store);const discoveryHash=digest(await d.latest(id)),knowledgeHash=digest(await k.latest(id));
 const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');const env={...process.env,CRUCIBLE_DATA_DIR:path.join(temporary,'desktop'),CRUCIBLE_BACKEND_URL:base,CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;const errors=[];let plan;
 await check('Native Electron generates an actual Ollama plan and validates it',async()=>{
  desktop=await _electron.launch({args:[path.join(root,'frontend')],env,timeout:45000});const page=await desktop.firstWindow();page.setDefaultTimeout(30000);page.on('pageerror',e=>errors.push(e.message));await page.getByText('Backend connected',{exact:true}).waitFor();await page.getByRole('button',{name:/^Sandboxes/}).click();await page.getByRole('button',{name:'View '+sandbox.name,exact:true}).click();await page.getByRole('button',{name:'AI attack planning',exact:true}).click();
  await page.locator('#generate-plan').waitFor();await page.waitForFunction(()=>!document.querySelector('#generate-plan').disabled);await page.locator('#plan-objective').selectOption('control_authorization');
  await page.getByRole('button',{name:'Generate AI plan',exact:true}).click();await page.getByText('AI plan generated and validated for review. Nothing was executed.',{exact:true}).waitFor({timeout:300000});
  plan=await api(route+'/plans/latest');assert.equal(plan.aiGenerated,true);assert.equal(plan.provider.provider,'ollama');assert.ok(plan.provider.durationMs>0);assert.equal(plan.knowledgeRunId,knowledge.runId);assert.equal(plan.validation.status,'accepted_for_review');
  await page.screenshot({path:path.join(folder,'ai-plan.png'),fullPage:true});
 });
 await check('Generated steps are grounded, scoped and have no execution approval',async()=>{
  const raw={title:plan.title,summary:plan.overview,steps:plan.steps.map(s=>({id:s.id,candidateId:s.candidateId,dependsOn:s.dependsOn,rationale:s.rationale,expectedEvidence:s.expectedEvidence})),limitations:plan.limitations};assert.deepEqual(validateGeneratedPlan(raw,plan.context).steps,plan.steps);assert.ok(plan.steps.every(s=>s.executionStatus==='not_executed'));assert.equal(plan.boundaries.attackExecution,false);assert.equal(plan.validation.executionApproved,false);assert.equal(plan.summary.executedSteps,0);assert.ok(plan.steps.every(s=>!s.knowledgeIds.some(id=>plan.context.excludedKnowledge.some(e=>e.id===id))));
 });
 await check('Native plan export preserves model provenance and recorded references',async()=>{
  const page=await desktop.firstWindow(),destination=path.join(temporary,'plan.json');await desktop.evaluate(({dialog},filename)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});},destination);await page.getByRole('button',{name:'Export plan JSON',exact:true}).click();await page.getByText('AI plan JSON exported.',{exact:true}).waitFor();const exported=JSON.parse(await readFile(destination,'utf8'));assert.equal(exported.runId,plan.runId);assert.deepEqual(exported.steps,plan.steps);assert.equal(exported.provider.modelDigest,plan.provider.modelDigest);
  await page.setViewportSize({width:800,height:850});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:path.join(folder,'ai-plan-compact.png'),fullPage:true});assert.deepEqual(errors,[]);
 });
 await check('Plans persist across fresh store instances and original discovery/knowledge are unchanged',async()=>{const saved=await new PlanningModel(new SandboxModel(path.join(root,'sandboxes'))).latest(id);assert.equal(saved.runId,plan.runId);assert.equal(digest(await d.latest(id)),discoveryHash);assert.equal(digest(await k.latest(id)),knowledgeHash);assert.ok((await api(route+'/plans/history')).runs.some(r=>r.runId===plan.runId));});
 await check('There is no attack-execution endpoint and process values/services remain unchanged',async()=>{const response=await fetch(base+'/api'+route+'/plans/execute',{method:'POST'});assert.equal(response.status,404);const after=await values();for(const key of ['pressureKpa','flowM3h','pumpDemand','valveOpen','highPressureAlarm'])assert.equal(after[key],before[key]);assert.equal((await api(route+'/runtime')).containers.length,7);evidence.processUnchanged=true;});
 evidence.plan=plan;
}catch(error){evidence.error=error.stack;process.exitCode=1;console.error(error);}
finally{if(desktop)await desktop.close();await writeFile(path.join(folder,'latest.json'),JSON.stringify(evidence,null,2));console.log('Phase 4 evidence: '+path.join(folder,'latest.json'));}
