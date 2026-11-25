import assert from 'node:assert/strict';
import path from 'node:path';
import os from 'node:os';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile,mkdtemp,rm} from 'node:fs/promises';
import {runDocker} from '../backend/services/docker-client.mjs';
const root=fileURLToPath(new URL('..',import.meta.url)),option=process.argv.indexOf('--sandbox'),id=option>=0?process.argv[option+1]:null;
if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id||''))throw Error('Specify the running FUXA sandbox: npm run test:phase3 -- --sandbox <UUID>');
const folder=path.join(root,'docs/analysis-ui-evidence/live');await mkdir(folder,{recursive:true});
const base=(process.env.CRUCIBLE_BACKEND_URL||'http://127.0.0.1:5000')+'/api/sandboxes/'+id;
async function api(suffix){const r=await fetch(base+suffix,{signal:AbortSignal.timeout(40000)});const data=await r.json();if(!r.ok)throw Error(data.error||data.message||JSON.stringify(data));return data;}
const evidence={at:new Date().toISOString(),sandboxId:id,realBackend:true,aiPlanningRun:false,attackExecution:false,checks:[]};let desktop,profile,page,analysis,knowledge,discovery,before,ids;
const check=async(name,fn)=>{console.log('STEP '+name);await fn();evidence.checks.push({name,passed:true});console.log('PASS '+name);};
try{
 const project='crucible_sb_'+id.replaceAll('-','');ids=(await runDocker(['ps','-aq','--filter','label=com.docker.compose.project='+project])).stdout.trim().split(/\s+/).filter(Boolean);assert.equal(ids.length,8);
 before=JSON.parse((await runDocker(['inspect',...ids])).stdout).map(c=>({id:c.Id,startedAt:c.State.StartedAt,restarts:c.RestartCount}));
 const {_electron}=createRequire(path.join(root,'frontend/package.json'))('playwright');profile=await mkdtemp(path.join(os.tmpdir(),'crucible-live-analysis-ui-'));const env={...process.env,CRUCIBLE_DATA_DIR:profile,CRUCIBLE_BACKEND_URL:base.split('/api/')[0],CRUCIBLE_TEST_HIDE:'1'};delete env.ELECTRON_RUN_AS_NODE;
 desktop=await _electron.launch({args:['--force-device-scale-factor=1',path.join(root,'frontend')],env,timeout:45000});page=await desktop.firstWindow();page.setDefaultTimeout(30000);const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.getByText('Backend connected',{exact:true}).waitFor();await page.getByRole('button',{name:/^Sandboxes/}).click();const record=await page.evaluate(async id=>(await window.crucible.sandboxes.list()).find(r=>r.id===id),id);await page.getByRole('button',{name:record.name,exact:true}).click();await page.getByRole('tab',{name:'Analysis',exact:true}).click();
 await check('One desktop action runs discovery, source analysis and context matching',async()=>{
 const start=performance.now();await page.locator('#run-analysis').click();await page.getByText('Analysis complete. No attacks were executed.',{exact:true}).waitFor({timeout:300000});evidence.totalAnalysisSeconds=(performance.now()-start)/1000;
 [discovery,analysis,knowledge]=await Promise.all([api('/discovery/latest'),api('/analysis/latest'),api('/knowledge/latest')]);assert.equal(discovery.status,'complete');assert.equal(analysis.status,'supported');assert.equal(analysis.summary.matchedFiles,12);assert.equal(analysis.graph.engine.name,'Joern');assert.equal(knowledge.isStale,false);assert.equal(knowledge.codeContext.available,true);assert.equal(knowledge.discovery.runId,discovery.runId);assert.equal(knowledge.codeContext.analysisRunId,analysis.runId);assert.ok(discovery.passive.observations.some(o=>o.kind==='modbus'));evidence.engine=analysis.graph.engine;evidence.resources=analysis.graph.resources;
 await writeFile(path.join(folder,'discovery.json'),JSON.stringify(discovery,null,2));await writeFile(path.join(folder,'analysis.json'),JSON.stringify(analysis,null,2));await writeFile(path.join(folder,'knowledge.json'),JSON.stringify(knowledge,null,2));
 });
 await check('Compact summary has one current-state indicator and no automatic graph/text dump',async()=>{
 assert.equal(await page.getByRole('tab',{name:'Discovery',exact:true}).count(),0);assert.equal(await page.getByText('Context ready',{exact:true}).count(),1);assert.equal(await page.locator('.analysis-banner').count(),0);assert.equal(await page.locator('.code-graph').count(),0);assert.equal(await page.locator('.security-result').count(),0);assert.equal(await page.locator('dialog[open]').count(),1);assert.ok((await page.locator('.analysis-pane').innerText()).length<700);await page.screenshot({path:path.join(folder,'summary.png'),fullPage:true});
 });
 await check('On-demand Joern graph retains real edges, code inspection and industrial topology',async()=>{
 await page.getByRole('tab',{name:'Graph',exact:true}).click();await page.locator('.code-graph').waitFor();const n=await page.locator('[data-graph-node]').count();assert.ok(n>0&&n<=32);evidence.graphNodesShown=n;const selected=await page.locator('[data-graph-node]').first().getAttribute('data-graph-node');assert.ok(analysis.graph.nodes.some(node=>node.id===selected));await page.locator('[data-graph-node]').first().click();await page.getByRole('button',{name:'View code excerpt',exact:true}).click();await page.locator('.code-excerpt').waitFor();const excerpt=await page.locator('.code-excerpt').innerText();assert.ok(excerpt.includes('runtime/'));await page.screenshot({path:path.join(folder,'graph.png'),fullPage:true});
 await page.getByRole('button',{name:'Industrial network',exact:true}).click();await page.locator('.topology-canvas').waitFor();await page.screenshot({path:path.join(folder,'network.png'),fullPage:true});
 });
 await check('Security applicability, unknown conditions and explicit JSON export remain intact',async()=>{
 assert.equal(knowledge.summary.not_applicable,28);assert.equal(knowledge.summary.insufficient_information,1);assert.equal(knowledge.summary.confirmedVulnerabilities,0);await page.getByRole('tab',{name:'Security',exact:true}).click();await page.locator('[data-filter="review"]').click();assert.equal(await page.locator('[data-result]').count(),1);await page.locator('[data-result]').first().click();await page.locator('.inspector-tabs [data-detail-tab="evidence"]').click();assert.ok((await page.locator('.condition-list').innerText()).includes('Unknown'));await page.screenshot({path:path.join(folder,'security.png'),fullPage:true});
 const destination=path.join(folder,'exported-knowledge.json');await desktop.evaluate(({dialog},filename)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:filename});},destination);await page.getByRole('button',{name:/^Export/}).click();await page.getByRole('button',{name:'Security context JSON',exact:true}).click();await page.getByText('Export saved.',{exact:true}).waitFor();const exported=JSON.parse(await readFile(destination,'utf8'));assert.equal(exported.codeContext.sourceId,analysis.source.id);assert.equal(exported.discovery.runId,discovery.runId);
 });
 await check('Sandbox lifecycle is unchanged, helpers are cleaned up and no renderer errors occurred',async()=>{
 const after=JSON.parse((await runDocker(['inspect',...ids])).stdout).map(c=>({id:c.Id,startedAt:c.State.StartedAt,restarts:c.RestartCount}));assert.deepEqual(after,before);assert.equal((await runDocker(['ps','-aq','--filter','label=io.crucible.analysis.job'])).stdout.trim(),'');assert.deepEqual(errors,[]);evidence.lifecyclePreserved=true;
 });
 evidence.passed=true;
}catch(error){evidence.error=error.stack;process.exitCode=1;console.error(error);if(page)await page.screenshot({path:path.join(folder,'failure.png'),fullPage:true}).catch(()=>{});}
finally{if(desktop)await desktop.close();if(profile&&path.dirname(profile)===path.resolve(os.tmpdir())&&path.basename(profile).startsWith('crucible-live-analysis-ui-'))await rm(profile,{recursive:true,force:true});await writeFile(path.join(folder,'workflow.json'),JSON.stringify(evidence,null,2));console.log('Evidence '+folder);}
