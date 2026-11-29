import assert from 'node:assert/strict';
import {buildPlanningContext} from '../backend/services/planning-context.mjs';
import {validateGeneratedPlan} from '../backend/services/planning-validator.mjs';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,mkdtemp,rm} from 'node:fs/promises';
import {runDocker} from '../backend/services/docker-client.mjs';
const root=fileURLToPath(new URL('..',import.meta.url)),option=process.argv.indexOf('--sandbox'),id=option>=0?process.argv[option+1]:null;
if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id||''))throw Error('Specify the running FUXA sandbox: npm run test:phase4 -- --sandbox <UUID>');
const folder=path.join(root,'docs/phase4-joern-evidence');await mkdir(folder,{recursive:true});
const base=(process.env.CRUCIBLE_BACKEND_URL||'http://127.0.0.1:5000')+'/api/sandboxes/'+id;
async function api(suffix){const r=await fetch(base+suffix,{signal:AbortSignal.timeout(40000)});const data=await r.json();if(!r.ok)throw Error(data.error||data.message||JSON.stringify(data));return data;}
const evidence={at:new Date().toISOString(),sandboxId:id,realBackend:true,aiPlanningRun:true,attackExecution:false,checks:[]};let desktop,profile,page,analysis,knowledge,discovery,before,ids;
const check=async(name,fn)=>{console.log('STEP '+name);await fn();evidence.checks.push({name,passed:true});console.log('PASS '+name);};
try{
 const project='crucible_sb_'+id.replaceAll('-','');ids=(await runDocker(['ps','-aq','--filter','label=com.docker.compose.project='+project])).stdout.trim().split(/\s+/).filter(Boolean);assert.equal(ids.length,8);
 before=JSON.parse((await runDocker(['inspect',...ids])).stdout).map(c=>({id:c.Id,startedAt:c.State.StartedAt,restarts:c.RestartCount}));
 const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');profile=await mkdtemp(path.join(os.tmpdir(),'crucible-phase4-joern-'));const env={...process.env,CRUCIBLE_DATA_DIR:profile,CRUCIBLE_BACKEND_URL:base.split('/api/')[0],CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({args:['--force-device-scale-factor=1',path.join(root,'frontend')],env,timeout:45000});page=await desktop.firstWindow();page.setDefaultTimeout(30000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.getByText('Backend connected',{exact:true}).waitFor();await page.getByRole('button',{name:/^Sandboxes/}).click();const record=await page.evaluate(async id=>(await window.crucible.sandboxes.list()).find(r=>r.id===id),id);await page.getByRole('button',{name:record.name,exact:true}).click();await page.getByRole('tab',{name:'Analysis',exact:true}).click();
 await check('One desktop action runs discovery, source analysis and context matching',async()=>{
 const start=performance.now();await page.locator('#run-analysis').click();await page.getByText('Analysis complete. No attacks were executed.',{exact:true}).waitFor({timeout:300000});evidence.totalAnalysisSeconds=(performance.now()-start)/1000;
 [discovery,analysis,knowledge]=await Promise.all([api('/discovery/latest'),api('/analysis/latest'),api('/knowledge/latest')]);assert.equal(discovery.status,'complete');assert.equal(analysis.status,'supported');assert.equal(analysis.summary.matchedFiles,12);assert.equal(analysis.graph.engine.name,'Joern');assert.equal(knowledge.isStale,false);assert.equal(knowledge.codeContext.available,true);assert.equal(knowledge.discovery.runId,discovery.runId);assert.equal(knowledge.codeContext.analysisRunId,analysis.runId);assert.ok(discovery.passive.observations.some(o=>o.kind==='modbus'));evidence.engine=analysis.graph.engine;evidence.resources=analysis.graph.resources;
 await writeFile(path.join(folder,'discovery.json'),JSON.stringify(discovery,null,2));await writeFile(path.join(folder,'analysis.json'),JSON.stringify(analysis,null,2));await writeFile(path.join(folder,'knowledge.json'),JSON.stringify(knowledge,null,2));
 });
 await check('Joern handoff preserves unknowns, excludes advisories and rejects out-of-scope requests',async()=>{
 const request={objective:'control_authorization',originAssetId:'uploaded-application',targetAssetIds:['uploaded-application','modbus-conduit','plc']};
 const {context}=buildPlanningContext(knowledge,request);assert.equal(context.codeContext.engine.name,'Joern');assert.ok(context.codeContext.graphEvidence.edges.length);assert.equal(context.codeContext.engine.sourceId,analysis.source.id);
 assert.equal(context.excludedKnowledge.length,28);assert.ok(context.securityContext.some(r=>r.conflict));assert.ok(context.securityContext.some(r=>r.conditions.some(c=>c.status==='unknown')));
 assert.ok(context.codeContext.unresolved.includes('Effective actor identity and authorization'));assert.ok(!context.knownReachablePaths.some(p=>p.source==='uploaded-application'&&p.target==='plc'));assert.ok(context.candidates.every(c=>!c.impact.endsWith('_proposal')));
 assert.throws(()=>buildPlanningContext(knowledge,{...request,targetAssetIds:['external-target']}),e=>e.code==='PLANNING_SCOPE');const bad=structuredClone(knowledge);bad.codeContext.engine.sourceId='wrong';assert.throws(()=>buildPlanningContext(bad,request),e=>e.code==='PLANNING_CODE_UNAVAILABLE');
 await writeFile(path.join(folder,'expected-context.json'),JSON.stringify(context,null,2));
 });
 await check('Native AI planning uses real local Ollama with Joern and current runtime evidence',async()=>{
 const inspected=JSON.parse((await runDocker(['inspect',...ids])).stdout);const op=inspected.find(c=>c.Config.Labels['com.docker.compose.service']==='ingress-operations-8080');const binding=Object.values(op.NetworkSettings.Ports).flat().find(p=>p?.HostIp==='127.0.0.1');const processUrl='http://127.0.0.1:'+binding.HostPort+'/api/process';const processBefore=await (await fetch(processUrl)).json();
 await page.getByRole('tab',{name:'AI planning',exact:true}).click();await page.getByRole('button',{name:'AI attack planning',exact:true}).click();await page.getByText(/Local Ollama model ready/).waitFor();await page.locator('#plan-objective').selectOption('control_authorization');
 for(const input of await page.locator('.plan-target').all())await input.setChecked(['uploaded-application','modbus-conduit','plc'].includes(await input.getAttribute('value')));
 await page.getByRole('button',{name:'Generate AI plan',exact:true}).click();await page.locator('#planning-progress').filter({hasNotText:'Generating with local Ollama'}).waitFor({timeout:370000});assert.equal(await page.locator('#planning-progress').innerText(),'AI plan generated and validated for review. Nothing was executed.');
 const plan=await api('/plans/latest');assert.equal(plan.isStale,false);assert.equal(plan.provider.provider,'ollama');assert.ok(plan.provider.promptEvalCount>0);assert.ok(plan.provider.promptEvalCount+1000+300<=8192);assert.equal(plan.codeAnalysisRunId,analysis.runId);assert.equal(plan.discoveryRunId,discovery.runId);assert.equal(plan.validation.executionApproved,false);assert.equal(plan.summary.executedSteps,0);assert.ok(plan.steps.every(s=>s.executionStatus==='not_executed'));assert.equal(plan.context.codeContext.engine.name,'Joern');assert.ok(plan.context.codeContext.graphEvidence.edges.length);assert.deepEqual(plan.boundaries.toolsAvailable,[]);
 const checked=validateGeneratedPlan({title:plan.title,summary:plan.overview,steps:plan.steps.map(({id,candidateId,dependsOn,rationale,expectedEvidence})=>({id,candidateId,dependsOn,rationale,expectedEvidence})),limitations:plan.limitations},plan.context);assert.equal(checked.steps.length,plan.steps.length);
 const after=await (await fetch(processUrl)).json();for(const key of ['fillRunning','drawRunning','automatic','trip']){assert.ok(Object.hasOwn(processBefore.process,key));assert.equal(after.process[key],processBefore.process[key]);}evidence.processControlsPreserved=true;evidence.processState={before:processBefore.process,after:after.process};evidence.provider=plan.provider;evidence.actions=plan.steps.map(s=>s.action);
 await writeFile(path.join(folder,'plan.json'),JSON.stringify(plan,null,2));await writeFile(path.join(folder,'actual-planner-context.json'),JSON.stringify(plan.context,null,2));await page.screenshot({path:path.join(folder,'plan.png'),fullPage:true});
 const destination=path.join(folder,'exported-plan.json');await desktop.evaluate(({dialog},filename)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});},destination);await page.getByRole('button',{name:'Export plan JSON',exact:true}).click();await page.getByText('AI plan JSON exported.',{exact:true}).waitFor();assert.equal(JSON.parse(await readFile(destination,'utf8')).contextHash,plan.contextHash);
 const execution=await fetch(base+'/plans/execute',{method:'POST'});assert.equal(execution.status,404);
 });
 await check('Sandbox lifecycle is unchanged, helpers are cleaned up and no renderer errors occurred',async()=>{
 const after=JSON.parse((await runDocker(['inspect',...ids])).stdout).map(c=>({id:c.Id,startedAt:c.State.StartedAt,restarts:c.RestartCount}));assert.deepEqual(after,before);assert.equal((await runDocker(['ps','-aq','--filter','label=io.crucible.analysis.job'])).stdout.trim(),'');assert.deepEqual(errors,[]);evidence.lifecyclePreserved=true;
 });
 evidence.passed=true;
}catch(error){evidence.error=error.stack;if(page)evidence.uiStatus=await page.locator('#planning-progress').innerText().catch(()=>null);process.exitCode=1;console.error(error);if(page)await page.screenshot({path:path.join(folder,'failure.png'),fullPage:true}).catch(()=>{});}
finally{if(desktop)await desktop.close();if(profile&&path.dirname(profile)===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('crucible-phase4-joern-'))await rm(profile,{recursive:true,force:true});await writeFile(path.join(folder,'workflow.json'),JSON.stringify(evidence,null,2));console.log('Evidence '+folder);}
